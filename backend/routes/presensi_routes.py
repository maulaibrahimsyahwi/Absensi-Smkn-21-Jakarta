import json
from utils.response_utils import api_internal_error
import os
import logging
import secrets
import threading
import time as time_module
from datetime import datetime, time, date, timedelta, timezone
from flask import Blueprint, request, jsonify, current_app
from sqlalchemy.exc import IntegrityError
from config import SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE, MAX_RADIUS_SEKOLAH, SEKOLAH_POLYGON, SEKOLAH_INFO, WAKTU_MULAI_MASUK, WAKTU_BATAS_MASUK
from models import db, Siswa, AbsensiHarian, AbsensiPerpustakaan, PengaturanJadwal
import face_utils as _face_utils
from face_utils import verify_face
from utils.helpers import (
    calculate_distance_meters,
    is_point_in_polygon,
    verify_anti_fake_gps,
    check_status_kehadiran,
    is_presensi_open,
    is_school_day,
    is_kelas_pjj,
    get_flattened_known_faces,
    get_student_decrypted_encodings,
    get_holiday_status,
    get_active_schedule,
    get_cached_school_context,
    now_wib,
    today_wib,
)
try:
    from utils.helpers import get_twin_groups, get_twin_peer_ids
except ImportError:  # patch cache wajah (Tahap 2) belum dipasang: fitur kembar nonaktif
    def get_twin_groups():
        return {}

    def get_twin_peer_ids(siswa_id):
        return []
from routes.pelanggaran_routes import catat_pelanggaran_terlambat
from routes.biometrik_routes import verify_liveness_token
from utils.auth_middleware import token_required, role_required
from utils.audit_trail import record_audit_log
from utils.realtime_bus import notify_data_changed
from utils.crypto_utils import encrypt_field, decrypt_field
from utils.file_storage import generate_signed_file_url

presensi_bp = Blueprint('presensi', __name__)

# ================= GERBANG KEAMANAN BERTAHAP (enforce | warn | off) =================
# warn = catat ke log "presensi gate=..." tetapi tetap meloloskan; dipakai untuk memantau klien sebelum ditegakkan.
_gate_log = logging.getLogger("presensi")


def _mode(name, default):
    v = str(os.environ.get(name, default)).strip().lower()
    return v if v in ("enforce", "warn", "off") else default


def _gate(name, mode, ok, msg, user_id=None, status=403):
    """Mengembalikan (response, status) bila harus memblokir, selain itu None."""
    if ok or mode == "off":
        return None
    _gate_log.info("presensi gate=%s mode=%s user=%s blocked=%s", name, mode, user_id, int(mode == "enforce"))
    if mode == "enforce":
        return jsonify({"success": False, "message": msg}), status
    return None


def _to_float(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


# ================= TIKET DISAMBIGUASI (kembar / wajah sangat mirip) =================
# Saat 1:N di kiosk tidak bisa memastikan siapa (kembar identik), server TIDAK menolak mentah-mentah: server
# menerbitkan tiket sekali pakai berisi kandidat, lalu operator/siswa memasukkan faktor kedua (digit terakhir NIS).
# Tiket terikat ke akun operator, kedaluwarsa 90 dtk, maksimal 3 percobaan. Nama kandidat TIDAK dibocorkan.
DISAMBIG_TTL_S = 90
DISAMBIG_MAX_ATTEMPTS = 3
DISAMBIG_DIGITS = 3
_disambig_lock = threading.Lock()
_disambig = {}


def _create_disambig_ticket(user_id, candidates, scores):
    now = time_module.time()
    with _disambig_lock:
        for k in [k for k, v in _disambig.items() if v["exp"] < now]:
            _disambig.pop(k, None)
        if len(_disambig) > 500:
            for k in sorted(_disambig, key=lambda x: _disambig[x]["exp"])[:100]:
                _disambig.pop(k, None)
        t = secrets.token_urlsafe(16)
        _disambig[t] = {"user_id": user_id, "cands": list(candidates), "scores": dict(scores),
                        "exp": now + DISAMBIG_TTL_S, "attempts": 0}
    return t


def _resolve_disambig(ticket, user_id, second_factor):
    """Mengembalikan ({"siswa_id","confidence"}, None) bila berhasil, atau (None, (payload, http_status))."""
    now = time_module.time()
    with _disambig_lock:
        tk = _disambig.get(ticket)
        if tk and tk["exp"] < now:
            _disambig.pop(ticket, None)
            tk = None
        if not tk or str(tk["user_id"]) != str(user_id):   # tiket milik akun lain tidak dihapus oleh permintaan ini
            return None, ({"success": False, "message": "Sesi pemilihan identitas kedaluwarsa. Pindai wajah ulang."}, 400)
        sf = "".join(ch for ch in str(second_factor or "") if ch.isdigit())
        match_ids = []
        if len(sf) >= DISAMBIG_DIGITS:
            for cid in tk["cands"]:
                sw = Siswa.query.get(cid)
                if sw and str(sw.nis or "").strip().endswith(sf):
                    match_ids.append(cid)
        thr = getattr(_face_utils, "COSINE_THRESHOLD", 0.363)
        if len(match_ids) == 1 and tk["scores"].get(match_ids[0], 0.0) >= thr:
            sid = match_ids[0]
            score = tk["scores"][sid]
            _disambig.pop(ticket, None)
            conf = round(min(99.5, max(80.0, 80.0 + (score - thr) / (1.0 - thr) * 19.5)), 1)
            return {"siswa_id": sid, "confidence": conf}, None
        tk["attempts"] += 1
        left = DISAMBIG_MAX_ATTEMPTS - tk["attempts"]
        if left <= 0:
            _disambig.pop(ticket, None)
            return None, ({"success": False, "message": "Terlalu banyak percobaan. Pindai wajah ulang."}, 400)
        return None, ({
            "success": False, "needs_disambiguation": True, "retry": True, "ticket": ticket, "digits": DISAMBIG_DIGITS,
            "message": f"Digit NIS tidak cocok. Coba lagi (sisa {left} percobaan)."
        }, 400)


# ================= TIKET KONFIRMASI PERPUSTAKAAN (2 Tahap: Scan Wajah -> Pilih Keperluan) =================
# Tahap 1 (identify_only=True) mengenali wajah tanpa langsung menyimpan kunjungan, lalu menerbitkan tiket
# sekali pakai (berlaku 90 detik, terikat sesi kiosk) agar Tahap 2 cukup mengirim confirm_ticket + keperluan.
PERPUS_CONFIRM_TTL_S = 90
_perpus_confirm_lock = threading.Lock()
_perpus_confirm = {}


def _create_perpus_confirm_ticket(user_id, siswa_id, confidence):
    now = time_module.time()
    with _perpus_confirm_lock:
        for k in [k for k, v in _perpus_confirm.items() if v["exp"] < now]:
            _perpus_confirm.pop(k, None)
        if len(_perpus_confirm) > 500:
            for k in sorted(_perpus_confirm, key=lambda x: _perpus_confirm[x]["exp"])[:100]:
                _perpus_confirm.pop(k, None)
        t = secrets.token_urlsafe(16)
        _perpus_confirm[t] = {
            "user_id": user_id,
            "siswa_id": siswa_id,
            "confidence": confidence,
            "exp": now + PERPUS_CONFIRM_TTL_S,
        }
    return t


def _consume_perpus_confirm_ticket(ticket, user_id):
    """Mengembalikan ({"siswa_id","confidence"}, None) bila valid, atau (None, (payload, http_status))."""
    now = time_module.time()
    with _perpus_confirm_lock:
        tk = _perpus_confirm.get(ticket)
        if tk and tk["exp"] < now:
            _perpus_confirm.pop(ticket, None)
            tk = None
        if not tk or str(tk["user_id"]) != str(user_id):
            return None, ({"success": False, "message": "Sesi konfirmasi kunjungan kedaluwarsa. Silakan pindai wajah ulang."}, 400)
        _perpus_confirm.pop(ticket, None)
        return {"siswa_id": tk["siswa_id"], "confidence": tk["confidence"]}, None


def _resolve_siswa_signature_url(siswa):
    """Mengembalikan URL/Data URI tanda tangan digital terdaftar siswa (aman untuk <img>)."""
    if not siswa or not siswa.tanda_tangan:
        return None
    val = decrypt_field(siswa.tanda_tangan)
    if val and str(val).startswith('/static/uploads/'):
        return generate_signed_file_url(val)
    return val


def _build_perpus_siswa_payload(siswa):
    sig_url = _resolve_siswa_signature_url(siswa)
    return {
        "id": siswa.id,
        "nama": siswa.nama,
        "kelas": siswa.kelas,
        "nis": siswa.nis,
        "has_signature": bool(siswa.tanda_tangan),
        "tanda_tangan": sig_url,
    }


def _ambiguity_response(result, expected_siswa_id, user_id):
    """Respons untuk hasil verify_face ambigu: tiket faktor kedua (kiosk) atau rujukan ke Guru Piket (mandiri)."""
    if expected_siswa_id:
        return jsonify({
            "success": False,
            "needs_piket": True,
            "message": "Wajah Anda terlalu mirip dengan saudara kembar yang terdaftar sehingga sistem tidak dapat memastikan identitas. Hubungi Guru Piket untuk verifikasi manual."
        }), 400
    ticket = _create_disambig_ticket(user_id, result.get("candidates", []), result.get("candidate_scores", {}))
    return jsonify({
        "success": False,
        "needs_disambiguation": True,
        "ticket": ticket,
        "digits": DISAMBIG_DIGITS,
        "message": f"Wajah mirip lebih dari satu siswa. Masukkan {DISAMBIG_DIGITS} digit terakhir NIS untuk memastikan."
    }), 409


def _twin_pool(siswa_id, own_encs):
    """(encodings, ids) milik siswa + saudara kembarnya, agar 1:1 mandiri tidak bisa dimenangkan saudara kembar."""
    own = own_encs if own_encs is not None else []
    peers = get_twin_peer_ids(siswa_id)
    if not peers:
        return own, [siswa_id] * len(own)
    encs = [list(e) for e in own]
    ids = [siswa_id] * len(encs)
    for pid in peers:
        pe, _ = get_student_decrypted_encodings(pid)
        for e in (pe or []):
            encs.append(list(e))
            ids.append(pid)
    return encs, ids

# ================= VERIFIKASI PRESENSI & LOKASI SEKOLAH =================

@presensi_bp.route('/api/presensi/status_today', methods=['GET'])
@token_required
def get_status_today():
    """
    Memeriksa apakah siswa sudah melakukan presensi harian pada hari ini.
    Menyertakan server_timestamp untuk sinkronisasi Anti-NTP serta info Tahun Ajaran dan Semester aktif.
    """
    current_user = getattr(request, 'current_user', {})
    user_role = str(current_user.get('role', '')).lower()
    user_id = current_user.get('user_id')
    if user_role == 'siswa':
        siswa_id = user_id
    else:
        siswa_id = request.args.get('siswa_id')

    now_dt = now_wib()
    now_epoch_ms = int(time_module.time() * 1000)
    ctx = get_cached_school_context(now_dt)
    h_status = ctx.get("holiday_status") or get_holiday_status(now_dt)
    nama_hari = h_status["nama_hari"]
    is_school_day_today = h_status["is_school_day"]

    active_sched = get_active_schedule(now_dt)
    jam_buka_str = f"{active_sched['jam_buka'].strftime('%H:%M')} WIB"
    jam_batas_str = f"{active_sched['jam_batas'].strftime('%H:%M')} WIB"
    is_darurat = active_sched.get("mode_darurat", False)

    j_dict = ctx.get("jadwal_dict") or {}
    curr_ta = j_dict.get("tahun_ajaran") or "2026/2027"
    curr_sem = j_dict.get("semester") or "Ganjil"

    if not is_school_day_today:
        h_event = h_status["holiday_event"]
        return jsonify({
            "success": True,
            "already_attended": False,
            "is_weekend": h_status["is_weekend"],
            "is_holiday": h_status["is_holiday"],
            "holiday_name": h_event["nama"] if h_event else "",
            "holiday_info": h_event,
            "is_special_school_day": False,
            "is_pjj": False,
            "pjj_info": "",
            "is_presensi_open": False,
            "hari": nama_hari,
            "jam_buka": jam_buka_str,
            "jam_batas": jam_batas_str,
            "mode_darurat": is_darurat,
            "server_timestamp": now_dt.isoformat(),
            "server_epoch_ms": now_epoch_ms,
            "tahun_ajaran": curr_ta,
            "semester": curr_sem,
            "message": h_status["message"],
            "data": None
        })

    # Jika hari sekolah tapi siswa_id tidak diberikan (misal kiosk mode umum)
    if not siswa_id:
        is_special = h_status.get("is_special_school_day", False)
        holiday_evt = h_status.get("holiday_event")
        return jsonify({
            "success": True,
            "already_attended": False,
            "is_weekend": False,
            "is_holiday": False,
            "is_special_school_day": is_special,
            "holiday_name": holiday_evt["nama"] if (is_special and holiday_evt) else "",
            "holiday_info": holiday_evt,
            "is_pjj": False,
            "pjj_info": "",
            "is_presensi_open": is_presensi_open(now_dt),
            "hari": nama_hari,
            "jam_buka": jam_buka_str,
            "jam_batas": jam_batas_str,
            "mode_darurat": is_darurat,
            "server_timestamp": now_dt.isoformat(),
            "server_epoch_ms": now_epoch_ms,
            "tahun_ajaran": curr_ta,
            "semester": curr_sem,
            "message": h_status["message"],
            "data": None
        })

    siswa = Siswa.query.get(siswa_id)
    if not siswa:
        return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404

    pjj_active, pjj_info = is_kelas_pjj(siswa.kelas, now_dt)

    today_start = datetime.combine(now_dt.date(), time.min)
    today_end = datetime.combine(now_dt.date(), time.max)
    absen_today = AbsensiHarian.query.filter(
        AbsensiHarian.siswa_id == siswa_id,
        AbsensiHarian.waktu >= today_start,
        AbsensiHarian.waktu <= today_end
    ).first()

    is_special = h_status.get("is_special_school_day", False)
    holiday_evt = h_status.get("holiday_event")

    if absen_today:
        return jsonify({
            "success": True,
            "already_attended": True,
            "is_weekend": False,
            "is_holiday": False,
            "is_special_school_day": is_special,
            "holiday_name": holiday_evt["nama"] if (is_special and holiday_evt) else "",
            "holiday_info": holiday_evt,
            "is_pjj": pjj_active,
            "pjj_info": pjj_info,
            "is_presensi_open": is_presensi_open(now_dt),
            "hari": nama_hari,
            "jam_buka": jam_buka_str,
            "jam_batas": jam_batas_str,
            "mode_darurat": is_darurat,
            "server_timestamp": now_dt.isoformat(),
            "server_epoch_ms": now_epoch_ms,
            "tahun_ajaran": curr_ta,
            "semester": curr_sem,
            "message": h_status["message"],
            "data": {
                "id": absen_today.id,
                "nama": siswa.nama,
                "kelas": siswa.kelas,
                "waktu": absen_today.waktu.strftime('%H:%M:%S'),
                "status": absen_today.status
            }
        })
    else:
        return jsonify({
            "success": True,
            "already_attended": False,
            "is_weekend": False,
            "is_holiday": False,
            "is_special_school_day": is_special,
            "holiday_name": holiday_evt["nama"] if (is_special and holiday_evt) else "",
            "holiday_info": holiday_evt,
            "is_pjj": pjj_active,
            "pjj_info": pjj_info,
            "is_presensi_open": is_presensi_open(now_dt),
            "hari": nama_hari,
            "jam_buka": jam_buka_str,
            "jam_batas": jam_batas_str,
            "mode_darurat": is_darurat,
            "server_timestamp": now_dt.isoformat(),
            "server_epoch_ms": now_epoch_ms,
            "tahun_ajaran": curr_ta,
            "semester": curr_sem,
            "message": h_status["message"],
            "data": None
        })


@presensi_bp.route('/api/verify_harian', methods=['POST'])
@token_required
def verify_harian():
    import json
    data = request.json or {}
    image_data = data.get('image')
    latitude = data.get('latitude')
    longitude = data.get('longitude')
    accuracy = data.get('accuracy')
    is_mock = data.get('is_mock', False)
    simulated = data.get('simulated', False)
    expected_siswa_id = data.get('expected_siswa_id')
    device_id = str(data.get('device_id', '')).strip()
    client_timestamp = data.get('client_timestamp')

    now_dt = now_wib()
    server_epoch = time_module.time()

    # Validasi Anti-NTP Time Tampering (Mendeteksi manipulasi jam HP)
    if client_timestamp is not None:
        try:
            client_epoch = None
            if isinstance(client_timestamp, (int, float)):
                client_epoch = float(client_timestamp) / 1000.0 if client_timestamp > 1e11 else float(client_timestamp)
            elif isinstance(client_timestamp, str):
                client_epoch = datetime.fromisoformat(client_timestamp.replace('Z', '+00:00')).timestamp()

            if client_epoch is not None:
                drift_sec = abs(server_epoch - client_epoch)
                if drift_sec > 120:  # Selisih jam lebih dari 2 menit
                    return jsonify({
                        "success": False,
                        "time_tampered": True,
                        "drift_seconds": int(drift_sec),
                        "message": f"Jam di perangkat Anda selisih {int(drift_sec)} detik dari waktu server. Aktifkan pengaturan waktu otomatis di HP lalu coba lagi."
                    }), 403
        except Exception:
            pass

    current_user = getattr(request, 'current_user', {})
    user_role = current_user.get('role')
    user_id = current_user.get('user_id')

    # Lanjutan disambiguasi kembar (kiosk): tiket + faktor kedua menggantikan gambar & token kedipan
    ticket_ctx = None
    if data.get('disambiguation_ticket'):
        if user_role == 'siswa':
            return jsonify({"success": False, "message": "Tiket identitas tidak berlaku untuk akun siswa."}), 400
        ticket_ctx, _terr = _resolve_disambig(data.get('disambiguation_ticket'), user_id, data.get('second_factor'))
        if _terr:
            return jsonify(_terr[0]), _terr[1]

    target_siswa = None
    is_pjj_user = False
    pjj_label_user = ""

    # Jika pemanggil adalah siswa, kunci expected_siswa_id ke ID miliknya sendiri (mencegah impersonasi)
    if user_role == 'siswa':
        expected_siswa_id = user_id
        target_siswa = Siswa.query.get(expected_siswa_id)
        if not target_siswa:
            return jsonify({"success": False, "message": "Akun siswa tidak ditemukan."}), 404
        if getattr(target_siswa, 'status', 'Aktif') == 'Alumni':
            return jsonify({"success": False, "message": f"Siswa {target_siswa.nama} sudah berstatus Alumni/Lulus."}), 403

        # Jika belum punya encoding wajah, periksa apakah ada dispensasi medis aktif
        is_med_pass = bool(target_siswa.medical_exemption_until and target_siswa.medical_exemption_until >= now_dt.date())
        if not target_siswa.face_encoding and not is_med_pass:
            return jsonify({
                "success": False,
                "message": f"Presensi ditolak: Akun Anda ({target_siswa.nama}) belum terdaftar biometrik wajah resmi. Perekaman biometrik wajah wajib dilakukan melalui Administrator / Tata Usaha Sekolah terlebih dahulu."
            }), 403
    elif expected_siswa_id:
        try:
            expected_siswa_id = int(expected_siswa_id)
            target_siswa = Siswa.query.get(expected_siswa_id)
        except (ValueError, TypeError):
            expected_siswa_id = None

    # Validasi Hari Operasional: Presensi hanya aktif pada hari sekolah
    h_status = get_holiday_status(now_dt)
    if not h_status["is_school_day"]:
        return jsonify({
            "success": False,
            "is_weekend": h_status["is_weekend"],
            "is_holiday": h_status["is_holiday"],
            "message": f"Presensi harian ditolak! {h_status['message']}"
        }), 400

    # Validasi Jam Operasional: Presensi baru dibuka sesuai jadwal aktif
    if not is_presensi_open(now_dt):
        active_sched = get_active_schedule(now_dt)
        jam_buka_s = active_sched['jam_buka'].strftime('%H:%M')
        jam_batas_s = active_sched['jam_batas'].strftime('%H:%M')
        return jsonify({
            "success": False,
            "message": f"Presensi harian belum dibuka! Presensi kehadiran SMKN 21 dibuka mulai pukul {jam_buka_s} WIB ({jam_buka_s} - {jam_batas_s} WIB Tepat Waktu, lewat {jam_batas_s} WIB Terlambat). Jam saat ini: {now_dt.strftime('%H:%M:%S')} WIB."
        }), 400

    # Validasi Anti-Fake GPS: Tolak jika terindikasi mock location
    if is_mock:
        return jsonify({
            "success": False,
            "message": "Presensi ditolak! Terdeteksi lokasi palsu. Gunakan Lokasi asli Anda"
        }), 403
    # Catatan: ambang akurasi minimum (emulator) dinilai oleh verify_anti_fake_gps agar konsisten dengan kebijakan
    # jaringan/Wi-Fi (akurasi jaringan yang rendah bukan bukti Fake GPS). Di sini hanya nilai mustahil yang ditolak.
    _acc = _to_float(accuracy)
    if _acc is not None and _acc <= 0:
        return jsonify({
            "success": False,
            "message": f"Presensi ditolak! Akurasi GPS ({accuracy}m) terindikasi emulator/Fake GPS."
        }), 403

    # Periksa target siswa dan status PJJ jika presensi mandiri
    if target_siswa:
        is_pjj_user, pjj_label_user = is_kelas_pjj(target_siswa.kelas, now_dt)
        is_med_exempt_early = bool(
            target_siswa.medical_exemption_until and
            target_siswa.medical_exemption_until >= now_dt.date()
        )

        # Validasi Liveness Token (Anti-Tembak API / Celah Foto Statis)
        # Khusus presensi mandiri siswa, wajib menyertakan token verifikasi kedipan aktif yang sah dari server
        # Pengecualian: Siswa dengan dispensasi khusus medis biometrik (cedera/perban wajah)
        if user_role == 'siswa' and not is_med_exempt_early:
            liveness_token = data.get('liveness_token')
            session_tok = current_user.get('session_token', '')
            is_token_valid, token_msg = verify_liveness_token(liveness_token, expected_siswa_id, session_token=session_tok)
            if not is_token_valid:
                return jsonify({
                    "success": False,
                    "message": f"Presensi ditolak! {token_msg} Lakukan pemindaian wajah dan kedipan mata langsung di kamera aplikasi"
                }), 403

    # Kiosk (admin/piket): token kedipan juga wajib (terikat ke akun operator, sekali pakai). Mode default "enforce";
    # set KIOSK_LIVENESS_MODE=warn untuk memantau dulu, atau off untuk mematikan.
    if user_role != 'siswa' and ticket_ctx is None:
        _lm = _mode("KIOSK_LIVENESS_MODE", "enforce")
        if _lm != "off":
            _ok, _msg = verify_liveness_token(data.get('liveness_token'), user_id, session_token=current_user.get('session_token', ''))
            _blocked = _gate(
                "kiosk_liveness", _lm, _ok,
                f"Presensi ditolak! {_msg} Lakukan pemindaian wajah dan kedipan mata langsung di kamera aplikasi",
                user_id,
            )
            if _blocked:
                return _blocked

    # Validasi Geofence:
    # Untuk presensi mandiri siswa atau perangkat non-admin/piket, koordinat GPS WAJIB disertakan
    is_admin_or_piket = user_role in ['admin', 'piket']
    if expected_siswa_id or not is_admin_or_piket:
        if latitude is None or longitude is None:
            return jsonify({
                "success": False,
                "message": "Presensi ditolak! Akses lokasi wajib diaktifkan untuk mencatat titik lokasi presensi Anda"
            }), 403

    # Validasi Geofence (Poligon Lahan Pagar SMKN 21 + Toleransi Radius Cadangan 50m)
    # Bypass batasan jika siswa berstatus PJJ (Belajar dari Rumah / PKL)
    if not is_pjj_user:
        if latitude is not None and longitude is not None:
            # Validasi Anti-Fake GPS & Mock Location (Server-Side)
            gps_samples = data.get('gps_samples')
            is_valid_gps, gps_msg = verify_anti_fake_gps(
                siswa_id=expected_siswa_id,
                latitude=latitude,
                longitude=longitude,
                accuracy=accuracy,
                is_mock=is_mock,
                gps_samples=gps_samples,
                now_dt=now_dt,
                is_kiosk=is_admin_or_piket
            )
            if not is_valid_gps:
                return jsonify({
                    "success": False,
                    "message": f"Presensi ditolak! {gps_msg}"
                }), 403

            in_polygon = is_point_in_polygon(latitude, longitude, SEKOLAH_POLYGON)
            dist = calculate_distance_meters(latitude, longitude, SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE)
            is_valid_loc = in_polygon or (dist is not None and dist <= MAX_RADIUS_SEKOLAH)
            if not is_valid_loc:
                return jsonify({
                    "success": False,
                    "message": f"Presensi ditolak! Posisi Anda terdeteksi di luar area lingkungan resmi SMKN 21 Jakarta (jarak ~{dist}m dari titik pusat sekolah). Pastikan Anda berada di dalam lingkungan sekolah"
                }), 403

    today_start = datetime.combine(now_dt.date(), time.min)
    today_end = datetime.combine(now_dt.date(), time.max)

    # 1. Jika Presensi Mandiri Siswa (expected_siswa_id ditentukan)
    is_medical_exempt = bool(
        target_siswa and 
        target_siswa.medical_exemption_until and 
        target_siswa.medical_exemption_until >= now_dt.date()
    )

    if expected_siswa_id:
        # Cek apakah siswa sudah presensi hari ini
        sudah_absen = AbsensiHarian.query.filter(
            AbsensiHarian.siswa_id == expected_siswa_id,
            AbsensiHarian.waktu >= today_start,
            AbsensiHarian.waktu <= today_end
        ).first()

        if sudah_absen:
            return jsonify({
                "success": False,
                "already_attended": True,
                "waktu": sudah_absen.waktu.strftime('%H:%M:%S'),
                "status": sudah_absen.status,
                "message": f"Presensi ditolak! Anda ({target_siswa.nama}) sudah melakukan presensi hari ini pada pukul {sudah_absen.waktu.strftime('%H:%M:%S')} WIB ({sudah_absen.status})"
            }), 400

        # Ambil sampel biometrik wajah khusus siswa ini dari cache RAM terdekripsi (<0.01ms)
        encodings, is_medical_exempt = get_student_decrypted_encodings(expected_siswa_id)
        if (encodings is None or len(encodings) == 0) and not is_medical_exempt:
            return jsonify({
                "success": False,
                "message": f"Presensi ditolak: Akun Anda ({target_siswa.nama}) belum terdaftar biometrik wajah resmi. Perekaman biometrik wajah wajib dilakukan melalui Administrator / Tata Usaha Sekolah terlebih dahulu."
            }), 403
        # Saudara kembar ikut masuk pool: wajah kembar tidak boleh "menang" atas pemilik akun hanya karena mirip
        encodings, siswa_ids = _twin_pool(expected_siswa_id, encodings)
    else:
        # 2. Mode Kiosk / Guru Piket (Pemindaian seluruh siswa aktif)
        encodings, siswa_ids = get_flattened_known_faces()
        if encodings is None or len(encodings) == 0:
            return jsonify({"success": False, "message": "Belum ada data wajah siswa yang terdaftar di sistem."}), 400

    target_siswa_info = {
        "id": target_siswa.id,
        "nama": target_siswa.nama,
        "nis": target_siswa.nis,
        "kelas": target_siswa.kelas,
        "medical_exemption_alasan": target_siswa.medical_exemption_alasan
    } if target_siswa else None

    # DE-HOLDING KONEKSI DATABASE:
    # Kembalikan koneksi PostgreSQL ke pool Supabase selama inferensi CPU verify_face berjalan!
    # Mencegah connection pool exhaustion (pool_size=20) saat 80-100 siswa presensi bersamaan
    db.session.remove()

    try:
        has_encodings = encodings is not None and len(encodings) > 0
        if ticket_ctx:
            result = {"success": True, "siswa_id": ticket_ctx["siswa_id"], "confidence": ticket_ctx["confidence"]}
        elif has_encodings:
            result = verify_face(
                image_data, encodings, siswa_ids,
                twin_groups=(None if expected_siswa_id else get_twin_groups()),
            )
        else:
            result = {"success": False, "message": "Biometrik wajah dibypass"}
        medical_bypass_applied = False

        # Pengecualian Medis Khusus Biometrik (Medical Exemption Pass)
        if not result.get('success') and is_medical_exempt and expected_siswa_id:
            result['success'] = True
            result['siswa_id'] = expected_siswa_id
            medical_bypass_applied = True

        if not result.get('success') and result.get('ambiguous'):
            return _ambiguity_response(result, expected_siswa_id, user_id)

        if result['success']:
            siswa_id = result['siswa_id']
            siswa = Siswa.query.get(siswa_id)
            if not siswa:
                return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404

            # Jika presensi mandiri, pastikan ID hasil deteksi sama dengan akun siswa yang login
            if expected_siswa_id and siswa_id != expected_siswa_id:
                nama_target = target_siswa_info["nama"] if target_siswa_info else "Siswa"
                return jsonify({
                    "success": False,
                    "message": f"Wajah yang terdeteksi tidak cocok dengan akun Anda ({nama_target})! Presensi harian wajib dilakukan oleh pemilik akun sendiri."
                }), 400

            # Mode Kiosk: Disambiguasi Siswa Kembar (Twin Disambiguation)
            if not expected_siswa_id and not ticket_ctx and (getattr(siswa, 'is_twin', False) or getattr(siswa, 'twin_group_id', None)):
                nis_pin = "".join(ch for ch in str(data.get('nis_pin') or data.get('nis_suffix') or '').strip() if ch.isdigit())
                if len(nis_pin) < DISAMBIG_DIGITS:
                    return jsonify({
                        "success": False,
                        "needs_disambiguation": True,
                        "digits": DISAMBIG_DIGITS,
                        "message": f"Terdeteksi profil siswa kembar. Masukkan minimal {DISAMBIG_DIGITS} digit terakhir NIS untuk konfirmasi identitas."
                    }), 409

                # Cocokkan PIN (>= 3 digit) ke siswa saat ini atau saudara kembarnya di grup yang sama
                if not (siswa.nis.endswith(nis_pin) or siswa.nis == nis_pin):
                    co_twins = Siswa.query.filter(
                        Siswa.twin_group_id == siswa.twin_group_id,
                        Siswa.id != siswa.id,
                        (Siswa.is_deleted == False) | (Siswa.is_deleted == None)
                    ).all() if getattr(siswa, 'twin_group_id', None) else []
                    found_twin = None
                    for ct in co_twins:
                        if ct.nis.endswith(nis_pin) or ct.nis == nis_pin:
                            found_twin = ct
                            break
                    if found_twin:
                        siswa = found_twin
                        siswa_id = found_twin.id
                    else:
                        return jsonify({
                            "success": False,
                            "needs_disambiguation": True,
                            "message": "Digit NIS tidak cocok dengan profil siswa kembar yang terdaftar. Silakan periksa kembali NIS Anda."
                        }), 400

            # Cek apakah siswa sudah presensi hari ini (Hanya untuk Kiosk mode; Mandiri sudah diverifikasi di awal)
            if not expected_siswa_id:
                sudah_absen = AbsensiHarian.query.filter(
                    AbsensiHarian.siswa_id == siswa_id,
                    AbsensiHarian.waktu >= today_start,
                    AbsensiHarian.waktu <= today_end
                ).first()

                if sudah_absen:
                    return jsonify({
                        "success": False,
                        "already_attended": True,
                        "siswa": {
                            "id": siswa.id,
                            "nama": siswa.nama,
                            "nis": siswa.nis,
                            "kelas": siswa.kelas
                        },
                        "waktu": sudah_absen.waktu.strftime('%H:%M:%S'),
                        "status": sudah_absen.status,
                        "message": f"{siswa.nama} ({siswa.kelas}) sudah tercatat presensi hari ini pada pukul {sudah_absen.waktu.strftime('%H:%M:%S')} WIB ({sudah_absen.status}). Presensi harian hanya diizinkan 1 kali per hari."
                    }), 400

            # Deteksi Titip Absen / 1 HP Bergantian (Proxy Detection & Hardware Binding)
            is_flagged_proxy = False
            proxy_note = None
            if device_id:
                ten_mins_ago = now_dt - timedelta(minutes=10)
                prev_proxy = AbsensiHarian.query.filter(
                    AbsensiHarian.device_id == device_id,
                    AbsensiHarian.siswa_id != siswa_id,
                    AbsensiHarian.waktu >= ten_mins_ago
                ).order_by(AbsensiHarian.waktu.desc()).first()

                if prev_proxy:
                    is_flagged_proxy = True
                    delta_sec = int((now_dt - prev_proxy.waktu).total_seconds())
                    proxy_note = f"Peringatan: 1 HP terdeteksi bergantian dengan {prev_proxy.nis} ({prev_proxy.nama}) selang {delta_sec} detik lalu."
                    record_audit_log(
                        user_id=siswa_id,
                        role='siswa',
                        user_name=f"{siswa.nama} ({siswa.nis})",
                        action='FLAG_PROXY_DEVICE',
                        target_type='AbsensiHarian',
                        target_id=str(device_id),
                        keterangan=f"Terdeteksi titip absen / 1 HP bergantian: {proxy_note}",
                        auto_commit=False
                    )

            ctx = get_cached_school_context(now_dt)
            j_dict = ctx.get("jadwal_dict") or {}
            curr_ta = j_dict.get("tahun_ajaran") or "2026/2027"
            curr_sem = j_dict.get("semester") or "Ganjil"

            pjj_active, pjj_info = is_kelas_pjj(siswa.kelas, now_dt)
            base_status = check_status_kehadiran(now_dt)
            is_pkl = pjj_active and "PKL" in (pjj_info or "").upper()

            if medical_bypass_applied:
                status = f"{base_status} (Dispensasi Medis)"
            elif is_pkl:
                status = f"{base_status} (PKL)"
            elif pjj_active:
                status = f"{base_status} (PJJ)"
            else:
                status = base_status

            lat_val = None
            lon_val = None
            try:
                if latitude is not None and str(latitude).strip() != '':
                    lat_val = float(latitude)
                if longitude is not None and str(longitude).strip() != '':
                    lon_val = float(longitude)
            except (ValueError, TypeError):
                pass

            absen = AbsensiHarian(
                siswa_id=siswa_id,
                kelas=siswa.kelas,
                status=status,
                waktu=now_dt,
                latitude=lat_val,
                longitude=lon_val,
                sumber="kiosk" if is_admin_or_piket else "online",
                device_id=device_id or None,
                is_flagged_proxy=is_flagged_proxy,
                proxy_note=proxy_note,
                tahun_ajaran=curr_ta,
                semester=curr_sem
            )
            db.session.add(absen)

            # Jika siswa terlambat, otomatis catat ke Buku Saku Pelanggaran Siswa (+5 poin)
            if "Terlambat" in status:
                active_sched = get_active_schedule(now_dt)
                jam_batas_s = active_sched['jam_batas'].strftime('%H:%M')
                sumber_label = (
                    "Dispensasi Medis"
                    if medical_bypass_applied
                    else "Presensi PKL"
                    if is_pkl
                    else "Presensi PJJ"
                    if pjj_active
                    else "Presensi Harian"
                )
                catat_pelanggaran_terlambat(
                    siswa=siswa,
                    waktu=now_dt,
                    sumber=sumber_label,
                    petugas="Sistem Presensi SMKN 21",
                    alasan=f"Masuk pukul {now_dt.strftime('%H:%M')} WIB (batas {jam_batas_s} WIB)"
                )

            try:
                db.session.commit()
            except IntegrityError:
                db.session.rollback()
                return jsonify({
                    "success": False,
                    "already_attended": True,
                    "already_present": True,
                    "siswa": {
                        "id": siswa.id,
                        "nama": siswa.nama,
                        "kelas": siswa.kelas,
                    },
                    "nama": siswa.nama,
                    "status": status,
                    "waktu": now_dt.strftime("%H:%M:%S"),
                    "message": f"{siswa.nama} ({siswa.kelas}) sudah tercatat presensi hari ini.",
                    "status_harian": "Sudah Absen"
                }), 409

            notify_data_changed("presensi")

            # Kirim Web Push Notification ke Siswa (PWA background notification)
            try:
                from utils.push_service import send_push_to_user
                jam_str = now_dt.strftime('%H:%M WIB')
                is_ontime = ("Tepat Waktu" in status) or ("Hadir" in status)
                title = "Presensi Tepat Waktu" if is_ontime else "Presensi Terlambat"
                body = f"{siswa.nama}, presensi hari ini ({status}) tercatat pukul {jam_str}."
                send_push_to_user(
                    user_id=siswa.id,
                    role='siswa',
                    title=title,
                    body=body,
                    url="/portal-siswa",
                    tag="presensi-harian"
                )
            except Exception as push_err:
                current_app.logger.warning(f"Push notification skipped: {push_err}")

            confidence_text = f" kecocokan {result.get('confidence', 95)}%" if ('confidence' in result and not medical_bypass_applied) else ""
            if medical_bypass_applied:
                pesan_sukses = f"Berhasil Absen: {siswa.nama} ({siswa.kelas}) - {status} [Pengecualian Medis Biometrik Aktif: {siswa.medical_exemption_alasan or 'Kondisi Medis'}]"
            else:
                pesan_sukses = f"Berhasil Absen: {siswa.nama} ({siswa.kelas}) - {status}{confidence_text}"

            return jsonify({
                "success": True,
                "is_pjj": pjj_active,
                "pjj_info": pjj_info,
                "is_medical_exempt": medical_bypass_applied,
                "is_flagged_proxy": is_flagged_proxy,
                "proxy_note": proxy_note,
                "siswa": {
                    "id": siswa.id,
                    "nama": siswa.nama,
                    "nis": siswa.nis,
                    "kelas": siswa.kelas
                },
                "status": status,
                "waktu": now_dt.strftime("%H:%M:%S"),
                "message": pesan_sukses
            })
        else:
            if expected_siswa_id:
                return jsonify({
                    "success": False,
                    "message": f"Wajah tidak cocok dengan akun Anda ({target_siswa.nama}). Pastikan wajah menghadap lurus ke kamera dengan pencahayaan yang cukup."
                }), 400
            return jsonify(result), 400
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@presensi_bp.route('/api/verify_perpus', methods=['POST'])
@presensi_bp.route('/api/perpustakaan/verify', methods=['POST'])
@token_required
def verify_perpus():
    data = request.json or {}
    image_data = data.get('image')
    keperluan = (data.get('keperluan') or '').strip()
    identify_only = bool(data.get('identify_only', False))
    confirm_ticket = data.get('confirm_ticket')
    latitude = data.get('latitude')
    longitude = data.get('longitude')
    accuracy = data.get('accuracy')
    is_mock = data.get('is_mock', False)

    current_u = getattr(request, 'current_user', {}) or {}
    role = current_u.get('role')
    user_id = current_u.get('user_id')
    if role == 'siswa':
        return jsonify({
            "success": False,
            "message": "Akun siswa tidak dapat melakukan presensi perpustakaan mandiri. Silakan lakukan scan wajah pada perangkat Kiosk Perpustakaan."
        }), 403
    is_staff = role in ('admin', 'piket', 'perpus')

    # Validasi Hari Operasional: Perpustakaan hanya melayani presensi pada hari sekolah aktif
    now_dt = now_wib()
    h_status = get_holiday_status(now_dt)
    if not h_status["is_school_day"]:
        return jsonify({
            "success": False,
            "is_weekend": h_status["is_weekend"],
            "is_holiday": h_status["is_holiday"],
            "message": f"Presensi perpustakaan ditolak! {h_status['message']}"
        }), 400

    if not identify_only and not keperluan:
        return jsonify({"success": False, "message": "Keperluan kunjungan belum diisi."}), 400

    # Cooldown anti-duplikat kunjungan perpustakaan per siswa (default 5 menit)
    cooldown_minutes = max(1, int(os.environ.get("PERPUS_COOLDOWN_MINUTES", "5") or 5))
    cooldown_cutoff = now_dt - timedelta(minutes=cooldown_minutes)

    # Tahap 2 (Konfirmasi & Simpan): menggunakan tiket sekali pakai dari Tahap 1 tanpa ulang pengenalan wajah
    if confirm_ticket:
        if not is_staff:
            return jsonify({"success": False, "message": "Tiket konfirmasi tidak berlaku untuk akun siswa."}), 400
        if not keperluan:
            return jsonify({"success": False, "message": "Keperluan kunjungan belum diisi."}), 400
        confirm_ctx, _cerr = _consume_perpus_confirm_ticket(confirm_ticket, user_id)
        if _cerr:
            return jsonify(_cerr[0]), _cerr[1]
        try:
            siswa = Siswa.query.get(confirm_ctx["siswa_id"])
            if not siswa:
                return jsonify({"success": False, "message": "Siswa tidak ditemukan."}), 404

            siswa_payload = _build_perpus_siswa_payload(siswa)
            duplicate_visit = AbsensiPerpustakaan.query.filter(
                AbsensiPerpustakaan.siswa_id == siswa.id,
                AbsensiPerpustakaan.waktu >= cooldown_cutoff
            ).first()
            if duplicate_visit:
                return jsonify({
                    "success": True,
                    "already_recorded": True,
                    "siswa": siswa_payload,
                    "keperluan": duplicate_visit.keperluan,
                    "waktu": duplicate_visit.waktu.strftime('%H:%M WIB'),
                    "message": f"Kunjungan {siswa.nama} ({siswa.kelas}) sudah tercatat baru saja ({duplicate_visit.waktu.strftime('%H:%M WIB')})."
                })

            kunjungan = AbsensiPerpustakaan(
                siswa_id=siswa.id,
                tipe_pengunjung='anggota',
                kelas=siswa.kelas,
                tanda_tangan_tamu=siswa.tanda_tangan if siswa.tanda_tangan else None,
                keperluan=keperluan
            )
            db.session.add(kunjungan)
            db.session.commit()
            notify_data_changed("presensi")

            return jsonify({
                "success": True,
                "siswa": siswa_payload,
                "keperluan": keperluan,
                "waktu": now_dt.strftime('%H:%M:%S WIB'),
                "message": f"Kunjungan Tercatat: {siswa.nama} ({siswa.kelas}) - {keperluan}"
            })
        except Exception as e:
            current_app.logger.error(f"Error confirming verify_perpus: {e}", exc_info=True)
            db.session.rollback()
            return api_internal_error(e, "Gagal menyimpan kunjungan perpustakaan. Silakan coba lagi.")

    # Lanjutan disambiguasi kembar (kiosk)
    ticket_ctx = None
    if data.get('disambiguation_ticket'):
        if not is_staff:
            return jsonify({"success": False, "message": "Tiket identitas tidak berlaku untuk akun siswa."}), 400
        ticket_ctx, _terr = _resolve_disambig(data.get('disambiguation_ticket'), user_id, data.get('second_factor'))
        if _terr:
            return jsonify(_terr[0]), _terr[1]

    # Validasi Anti-Fake GPS: Tolak jika terindikasi mock location
    if is_mock:
        return jsonify({
            "success": False,
            "message": "Presensi perpustakaan ditolak! Terdeteksi aplikasi lokasi palsu (Fake GPS / Mock Location). Gunakan GPS asli perangkat Anda."
        }), 403
    _acc = _to_float(accuracy)
    if _acc is not None and _acc <= 0:
        return jsonify({
            "success": False,
            "message": f"Presensi perpustakaan ditolak! Akurasi GPS ({accuracy}m) terindikasi emulator/Fake GPS."
        }), 403

    # Lokasi: siswa (HP sendiri) wajib mengirim koordinat; sebelumnya geofence dilewati bila koordinat dikosongkan.
    # PERPUS_GPS_MODE: enforce | warn (default; pantau klien dulu) | off
    gps_mode = _mode("PERPUS_GPS_MODE", "warn")
    has_gps = latitude is not None and longitude is not None
    if not is_staff:
        _blocked = _gate("perpus_gps_missing", gps_mode, has_gps,
                         "Presensi perpustakaan ditolak! Akses lokasi wajib diaktifkan.", user_id)
        if _blocked:
            return _blocked

    if has_gps:
        is_valid_gps, gps_msg = verify_anti_fake_gps(
            siswa_id=None if is_staff else user_id,
            latitude=latitude, longitude=longitude, accuracy=accuracy, is_mock=is_mock,
            gps_samples=data.get('gps_samples'), now_dt=now_dt, is_kiosk=is_staff
        )
        _blocked = _gate("perpus_anti_fake_gps", gps_mode, is_valid_gps,
                         f"Presensi perpustakaan ditolak! {gps_msg}", user_id)
        if _blocked:
            return _blocked

        # Validasi Geofence: Pastikan berada dalam area resmi sekolah (Poligon / Radius 50m)
        in_polygon = is_point_in_polygon(latitude, longitude, SEKOLAH_POLYGON)
        dist = calculate_distance_meters(latitude, longitude, SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE)
        is_valid_loc = in_polygon or (dist is not None and dist <= MAX_RADIUS_SEKOLAH)
        if not is_valid_loc:
            return jsonify({
                "success": False,
                "message": f"Presensi perpustakaan ditolak! Posisi Anda terdeteksi di luar area resmi lingkungan SMKN 21 (jarak ~{dist}m dari pusat sekolah)."
            }), 403

    # Token kedipan: wajib ditegakkan di jalur perpustakaan (AUD-03)
    # PERPUS_LIVENESS_MODE: enforce (default) | warn | off
    if ticket_ctx is None:
        _lm = _mode("PERPUS_LIVENESS_MODE", "enforce")
        if _lm != "off":
            _ok, _msg = verify_liveness_token(data.get('liveness_token'), user_id, session_token=current_u.get('session_token', ''))
            _blocked = _gate("perpus_liveness", _lm, _ok,
                             f"Presensi perpustakaan ditolak! {_msg} Lakukan kedipan mata langsung di kamera.", user_id)
            if _blocked:
                return _blocked

    # Pengenalan: akun siswa = 1:1 terhadap wajahnya sendiri (+ saudara kembar di pool); kiosk = 1:N
    if role == 'siswa':
        own, _med = get_student_decrypted_encodings(user_id)
        if own is None or len(own) == 0:
            return jsonify({"success": False, "message": "Biometrik wajah Anda belum terdaftar. Hubungi Tata Usaha."}), 403
        encodings, siswa_ids = _twin_pool(user_id, own)
        twin_groups = None
    else:
        encodings, siswa_ids = get_flattened_known_faces()
        twin_groups = get_twin_groups()
        if encodings is None or len(encodings) == 0:
            return jsonify({"success": False, "message": "Belum ada data wajah siswa yang terdaftar di sistem."}), 400

    try:
        if ticket_ctx:
            result = {"success": True, "siswa_id": ticket_ctx["siswa_id"], "confidence": ticket_ctx["confidence"]}
        else:
            result = verify_face(image_data, encodings, siswa_ids, twin_groups=twin_groups)

        if not result.get('success') and result.get('ambiguous'):
            return _ambiguity_response(result, user_id if role == 'siswa' else None, user_id)

        if result['success']:
            siswa_id = result['siswa_id']
            siswa = Siswa.query.get(siswa_id)
            if not siswa:
                return jsonify({"success": False, "message": "Siswa tidak ditemukan."}), 404

            # Jika request dari sesi login siswa, pastikan wajah sesuai akun yang login
            if role == 'siswa' and user_id != siswa_id:
                return jsonify({
                    "success": False,
                    "message": "Presensi perpustakaan ditolak: Wajah yang terdeteksi tidak sesuai dengan akun siswa yang sedang login."
                }), 403

            siswa_payload = _build_perpus_siswa_payload(siswa)

            # Cegah spam pencatatan ganda dalam jendela cooldown terakhir
            duplicate_visit = AbsensiPerpustakaan.query.filter(
                AbsensiPerpustakaan.siswa_id == siswa_id,
                AbsensiPerpustakaan.waktu >= cooldown_cutoff
            ).first()
            if duplicate_visit:
                return jsonify({
                    "success": True,
                    "already_recorded": True,
                    "siswa": siswa_payload,
                    "keperluan": duplicate_visit.keperluan,
                    "waktu": duplicate_visit.waktu.strftime('%H:%M WIB'),
                    "message": f"Kunjungan {siswa.nama} ({siswa.kelas}) sudah tercatat baru saja ({duplicate_visit.waktu.strftime('%H:%M WIB')})."
                })

            # Tahap 1 (identify_only): kembalikan identitas & tiket konfirmasi tanpa menyimpan dulu
            if identify_only:
                c_ticket = _create_perpus_confirm_ticket(user_id, siswa.id, result.get("confidence"))
                return jsonify({
                    "success": True,
                    "identified": True,
                    "confirm_ticket": c_ticket,
                    "expires_in": PERPUS_CONFIRM_TTL_S,
                    "siswa": siswa_payload,
                    "message": f"Identitas dikenali: {siswa.nama} ({siswa.kelas}). Silakan pilih keperluan kunjungan."
                })

            kunjungan = AbsensiPerpustakaan(
                siswa_id=siswa_id,
                tipe_pengunjung='anggota',
                kelas=siswa.kelas if siswa else None,
                tanda_tangan_tamu=siswa.tanda_tangan if siswa and siswa.tanda_tangan else None,
                keperluan=keperluan
            )
            db.session.add(kunjungan)
            db.session.commit()
            notify_data_changed("presensi")

            return jsonify({
                "success": True,
                "siswa": siswa_payload,
                "keperluan": keperluan,
                "waktu": now_dt.strftime('%H:%M:%S WIB'),
                "message": f"Kunjungan Tercatat: {siswa.nama} ({siswa.kelas}) - {keperluan}"
            })
        else:
            return jsonify(result), 400
    except Exception as e:
        current_app.logger.error(f"Error in verify_perpus: {e}", exc_info=True)
        db.session.rollback()
        return api_internal_error(e, "Gagal memproses presensi perpustakaan. Silakan coba lagi.")


@presensi_bp.route('/api/absensi_perpus/tamu', methods=['POST'])
@token_required
@role_required(['admin', 'piket', 'perpus'])
def submit_perpus_tamu():
    """
    Mencatat kunjungan Tamu Sekolah (non-anggota SMKN 21) di Perpustakaan tanpa scan wajah.
    Menyimpan identitas dasar, status/asal instansi, tujuan kedatangan, waktu otomatis (WIB saat mengisi),
    serta tanda tangan digital terenkripsi.
    """
    import base64

    data = request.json or {}
    now_dt = now_wib()

    # Validasi Hari Operasional: konsisten dengan presensi anggota perpustakaan
    h_status = get_holiday_status(now_dt)
    if not h_status["is_school_day"]:
        return jsonify({
            "success": False,
            "is_weekend": h_status["is_weekend"],
            "is_holiday": h_status["is_holiday"],
            "message": f"Buku tamu perpustakaan ditutup! {h_status['message']}"
        }), 400

    nama_tamu = " ".join(str(data.get('nama_tamu') or data.get('nama') or '').strip().split())
    status_instansi = " ".join(str(data.get('status_instansi') or '').strip().split())
    kontak_tamu = " ".join(str(data.get('kontak_tamu') or '').strip().split())
    keperluan = " ".join(str(data.get('keperluan') or data.get('tujuan_kedatangan') or '').strip().split())
    tanda_tangan = str(data.get('tanda_tangan_tamu') or data.get('tanda_tangan') or '').strip()

    if len(nama_tamu) < 2 or len(nama_tamu) > 120:
        return jsonify({
            "success": False,
            "message": "Nama lengkap tamu wajib diisi (minimal 2 karakter, maksimal 120 karakter)."
        }), 400

    if len(status_instansi) < 2 or len(status_instansi) > 150:
        return jsonify({
            "success": False,
            "message": "Status atau asal instansi wajib diisi (minimal 2 karakter, maksimal 150 karakter)."
        }), 400

    if len(kontak_tamu) > 60:
        return jsonify({
            "success": False,
            "message": "Nomor kontak terlalu panjang (maksimal 60 karakter)."
        }), 400

    if len(keperluan) < 3 or len(keperluan) > 200:
        return jsonify({
            "success": False,
            "message": "Tujuan kedatangan wajib diisi (minimal 3 karakter, maksimal 200 karakter)."
        }), 400

    if not tanda_tangan or not (
        tanda_tangan.startswith('data:image/png;base64,')
        or tanda_tangan.startswith('data:image/jpeg;base64,')
    ):
        return jsonify({
            "success": False,
            "message": "Tanda tangan digital tamu wajib diisi terlebih dahulu."
        }), 400

    try:
        import cv2
        import numpy as np
        b64_part = tanda_tangan.split(',', 1)[1]
        raw_sig = base64.b64decode(b64_part, validate=True)
        if len(raw_sig) < 50 or len(raw_sig) > 512 * 1024:
            return jsonify({
                "success": False,
                "message": "Format tanda tangan tidak valid atau ukuran gambar terlalu besar (maks. 512KB)."
            }), 400
        # Validasi magic bytes & re-encode via OpenCV untuk membuang payload poliglot/EXIF (AUD-09)
        is_png_sig = raw_sig.startswith(b'\x89PNG\r\n\x1a\n')
        is_jpg_sig = raw_sig.startswith(b'\xff\xd8\xff')
        if not (is_png_sig or is_jpg_sig):
            return jsonify({
                "success": False,
                "message": "Header biner gambar tanda tangan tidak sah (wajib PNG atau JPEG asli)."
            }), 400
        np_sig = np.frombuffer(raw_sig, np.uint8)
        img_sig = cv2.imdecode(np_sig, cv2.IMREAD_UNCHANGED if is_png_sig else cv2.IMREAD_COLOR)
        if img_sig is None or img_sig.size == 0:
            return jsonify({"success": False, "message": "Gambar tanda tangan rusak atau tidak dapat didekode."}), 400
        sh, sw = img_sig.shape[:2]
        if sh > 4096 or sw > 4096 or (sh * sw) > 12_000_000:
            return jsonify({"success": False, "message": "Dimensi gambar tanda tangan melebihi batas aman."}), 400
        enc_ext = '.png' if is_png_sig else '.jpg'
        ok_enc, enc_buf = cv2.imencode(enc_ext, img_sig)
        if not ok_enc:
            return jsonify({"success": False, "message": "Gagal memproses ulang gambar tanda tangan."}), 400
        mime_type = 'image/png' if is_png_sig else 'image/jpeg'
        tanda_tangan = f"data:{mime_type};base64,{base64.b64encode(enc_buf.tobytes()).decode('ascii')}"
    except Exception:
        return jsonify({
            "success": False,
            "message": "Data gambar tanda tangan tidak valid."
        }), 400

    # Cegah pengiriman ganda akibat double-tap dalam 2 menit terakhir untuk tamu & tujuan yang identik
    two_mins_ago = now_dt - timedelta(minutes=2)
    dup_tamu = AbsensiPerpustakaan.query.filter(
        AbsensiPerpustakaan.tipe_pengunjung == 'tamu',
        db.func.lower(AbsensiPerpustakaan.nama_tamu) == nama_tamu.lower(),
        db.func.lower(AbsensiPerpustakaan.status_instansi) == status_instansi.lower(),
        AbsensiPerpustakaan.waktu >= two_mins_ago
    ).first()
    if dup_tamu:
        return jsonify({
            "success": True,
            "already_recorded": True,
            "message": f"Kunjungan tamu {dup_tamu.nama_tamu} ({dup_tamu.status_instansi}) sudah tercatat baru saja ({dup_tamu.waktu.strftime('%H:%M WIB')}).",
            "data": dup_tamu.to_dict(include_signature=False)
        }), 200

    try:
        current_u = getattr(request, 'current_user', {}) or {}
        encrypted_sig = encrypt_field(tanda_tangan)

        kunjungan = AbsensiPerpustakaan(
            siswa_id=None,
            tipe_pengunjung='tamu',
            kelas=None,
            nama_tamu=nama_tamu,
            status_instansi=status_instansi,
            kontak_tamu=kontak_tamu or None,
            tanda_tangan_tamu=encrypted_sig,
            waktu=now_dt,
            keperluan=keperluan
        )
        db.session.add(kunjungan)
        db.session.flush()

        record_audit_log(
            user_id=current_u.get('user_id'),
            role=str(current_u.get('role') or 'perpus'),
            user_name=str(current_u.get('nama') or current_u.get('username') or 'Kiosk Perpustakaan'),
            action='TAMU_PERPUSTAKAAN',
            target_type='AbsensiPerpustakaan',
            target_id=str(kunjungan.id),
            keterangan=f"Kunjungan tamu perpustakaan: {nama_tamu} ({status_instansi}) - {keperluan}",
            auto_commit=False
        )

        db.session.commit()
        notify_data_changed("presensi")

        return jsonify({
            "success": True,
            "message": f"Selamat datang, {nama_tamu}! Kunjungan tamu tercatat pada {now_dt.strftime('%H:%M WIB')}.",
            "data": kunjungan.to_dict(include_signature=False)
        }), 201
    except Exception as e:
        current_app.logger.error(f"Error in submit_perpus_tamu: {e}", exc_info=True)
        db.session.rollback()
        return api_internal_error(e, "Gagal mencatat kunjungan tamu. Silakan coba lagi.")


@presensi_bp.route('/api/absensi_perpus/<int:visit_id>/signature', methods=['GET'])
@token_required
@role_required(['admin', 'piket', 'perpus'])
def get_perpus_signature(visit_id):
    """Mengambil tanda tangan digital pengunjung perpustakaan (anggota terdaftar maupun tamu) secara aman."""
    visit = AbsensiPerpustakaan.query.get(visit_id)
    if not visit:
        return jsonify({"success": False, "message": "Data kunjungan perpustakaan tidak ditemukan."}), 404
    has_sig = bool(
        visit.tanda_tangan_tamu or (not visit.is_tamu and visit.siswa and visit.siswa.tanda_tangan)
    )
    if not has_sig:
        return jsonify({"success": False, "message": "Kunjungan ini tidak memiliki tanda tangan digital."}), 404
    return jsonify({
        "success": True,
        "data": visit.to_dict(include_signature=True)
    }), 200


@presensi_bp.route('/api/sekolah/lokasi', methods=['GET'])
def get_sekolah_lokasi():
    return jsonify(SEKOLAH_INFO)


@presensi_bp.route('/api/presensi/sync_offline', methods=['POST'])
@token_required
def sync_offline():
    """
    Endpoint Buffer Darurat Pemadaman Internet & Listrik Total (Offline Emergency Kiosk/Client Sync).
    Menerima batch bukti transaksi presensi lokal yang tersimpan di browser kiosk/klien saat offline.
    Server memverifikasi biometrik wajah, menghitung waktu WIB, memvalidasi geofence & jadwal,
    menentukan status kehadiran, dan mengembalikan hasil per-item.
    """
    data = request.json or {}
    records = data.get('records', [])
    if not isinstance(records, list) or len(records) == 0:
        return jsonify({"success": False, "message": "Tidak ada data antrean presensi offline yang dikirim."}), 400
    if len(records) > 10:
        return jsonify({
            "success": False,
            "message": "Batas antrean offline maksimal 10 rekaman per batch untuk menjaga kestabilan server."
        }), 400

    current_u = getattr(request, 'current_user', {})
    user_role = str(getattr(request, 'user_role', current_u.get('role', ''))).lower()
    user_id = getattr(request, 'user_id', current_u.get('user_id'))

    now_wib_val = now_wib()
    ctx = get_cached_school_context(now_wib_val)
    j_dict = ctx.get("jadwal_dict") or {}
    curr_ta = j_dict.get("tahun_ajaran") or "2026/2027"
    curr_sem = j_dict.get("semester") or "Ganjil"

    wib_tz = timezone(timedelta(hours=7))
    synced_count = 0
    updated_earlier_count = 0
    duplicate_count = 0
    failed_count = 0
    results = []

    # Cache known faces untuk efisiensi jika ada banyak record kiosk dalam batch
    cached_encodings = None
    cached_siswa_ids = None
    cached_twin_groups = {}

    for item in records:
        item_id = item.get('id')
        try:
            with db.session.begin_nested():
                mode = item.get('mode', 'kiosk')
                tipe = item.get('tipe', 'harian')
                keperluan = item.get('keperluan', 'Kunjungan Perpustakaan')
                image_data = item.get('image')
                expected_siswa_id = item.get('expected_siswa_id') or item.get('siswa_id')
                device_id = item.get('device_id')
                latitude = item.get('latitude')
                longitude = item.get('longitude')
                raw_waktu = item.get('captured_at') or item.get('waktu')

                # Otorisasi peran: Siswa hanya boleh menyinkronkan presensi harian mandiri akun sendiri (bukan perpustakaan)
                if user_role == 'siswa':
                    if tipe == 'perpustakaan':
                        failed_count += 1
                        results.append({
                            "id": item_id,
                            "status": "rejected",
                            "reason": "Akun siswa tidak diizinkan menyinkronkan presensi perpustakaan mandiri."
                        })
                        continue
                    if mode != 'mandiri' or str(expected_siswa_id) != str(user_id):
                        failed_count += 1
                        results.append({
                            "id": item_id,
                            "status": "rejected",
                            "reason": "Siswa hanya diizinkan menyinkronkan presensi mandiri akun sendiri."
                        })
                        continue



                # Konversi waktu captured_at (UTC ISO / String) ke WIB
                record_dt = None
                if raw_waktu:
                    try:
                        if isinstance(raw_waktu, str) and (raw_waktu.endswith('Z') or '+' in raw_waktu or 'T' in raw_waktu):
                            parsed_utc = datetime.fromisoformat(raw_waktu.replace('Z', '+00:00'))
                            if parsed_utc.tzinfo is not None:
                                record_dt = parsed_utc.astimezone(wib_tz).replace(tzinfo=None)
                            else:
                                record_dt = parsed_utc
                        elif isinstance(raw_waktu, str):
                            record_dt = datetime.strptime(raw_waktu, "%Y-%m-%d %H:%M:%S")
                    except Exception:
                        pass

                if not record_dt:
                    record_dt = now_wib_val

                # Batas umur rekaman: maksimal 48 jam dan tidak boleh di masa depan (> 5 menit toleransi drift)
                if record_dt > now_wib_val + timedelta(minutes=5):
                    failed_count += 1
                    results.append({
                        "id": item_id,
                        "status": "rejected",
                        "reason": "Waktu rekaman berada di masa depan (indikasi manipulasi jam perangkat)."
                    })
                    continue

                if now_wib_val - record_dt > timedelta(hours=48):
                    failed_count += 1
                    results.append({
                        "id": item_id,
                        "status": "rejected",
                        "reason": "Catatan presensi offline telah kedaluwarsa (> 48 jam). Harap laporkan ke Guru Piket."
                    })
                    continue

                # AUTH-02 & AUD-08: Cegah pengiriman foto statis di luar jendela Mode Darurat Jaringan yang sah.
                if user_role == 'siswa':
                    cfg_j = PengaturanJadwal.query.first()
                    darurat_aktif = bool(cfg_j and cfg_j.mode_darurat_jaringan)
                    act_at = getattr(cfg_j, 'mode_darurat_activated_at', None) if cfg_j else None
                    deact_at = getattr(cfg_j, 'mode_darurat_deactivated_at', None) if cfg_j else None
                    in_emergency_window = False
                    if act_at is not None:
                        window_end = now_wib_val if darurat_aktif else deact_at
                        if window_end is not None and (act_at - timedelta(minutes=2)) <= record_dt <= (window_end + timedelta(minutes=2)):
                            in_emergency_window = True
                    elif darurat_aktif and record_dt.date() == now_wib_val.date():
                        # Kompatibilitas baris lama sebelum kolom timestamp migrasi terisi: batasi pada hari yang sama
                        in_emergency_window = True

                    if not in_emergency_window:
                        failed_count += 1
                        results.append({
                            "id": item_id,
                            "status": "rejected",
                            "reason": "Presensi offline mandiri siswa hanya diizinkan pada rentang waktu Mode Darurat Jaringan aktif."
                        })
                        continue

                # Validasi hari sekolah resmi
                h_status = get_holiday_status(record_dt)
                if not h_status.get("is_school_day", True):
                    failed_count += 1
                    results.append({
                        "id": item_id,
                        "status": "rejected",
                        "reason": f"Hari tersebut bukan hari sekolah resmi ({h_status.get('message', 'Hari Libur')})."
                    })
                    continue

                # Validasi jam operasional sekolah dibuka
                active_sched = get_active_schedule(record_dt)
                if record_dt.time() < active_sched['jam_buka']:
                    failed_count += 1
                    results.append({
                        "id": item_id,
                        "status": "rejected",
                        "reason": f"Presensi offline tercatat sebelum jam operasional sekolah dibuka ({active_sched['jam_buka'].strftime('%H:%M')} WIB)."
                    })
                    continue

                rec_date = record_dt.date()
                t_start = datetime.combine(rec_date, time.min)
                t_end = datetime.combine(rec_date, time.max)

                siswa = None
                # 1. Verifikasi Biometrik Wajah Server-Side (WAJIB ADA FOTO)
                if not image_data:
                    failed_count += 1
                    results.append({
                        "id": item_id,
                        "status": "rejected",
                        "reason": "Bukti foto biometrik wajah wajib disertakan pada sinkronisasi offline."
                    })
                    continue

                if mode == 'mandiri' and expected_siswa_id:
                    target = Siswa.query.get(expected_siswa_id)
                    if target and target.face_encoding:
                        try:
                            stored = target.get_encoding()
                            encs = stored if isinstance(stored, list) else []
                            encs, ids = _twin_pool(target.id, encs)
                            match = verify_face(image_data, encs, ids)
                            if match.get('success') and match.get('siswa_id') == target.id:
                                siswa = target
                            elif match.get('ambiguous'):
                                failed_count += 1
                                results.append({
                                    "id": item_id,
                                    "status": "rejected",
                                    "reason": "Wajah mirip saudara kembar terdaftar sehingga identitas tidak dapat dipastikan. Catat manual lewat Guru Piket."
                                })
                                continue
                        except Exception:
                            pass
                    # Dispensasi medis
                    if not siswa and target and target.medical_exemption_until and target.medical_exemption_until >= rec_date:
                        siswa = target
                else:
                    # Kiosk mode: cari kecocokan wajah terhadap seluruh siswa SMKN 21
                    if cached_encodings is None:
                        cached_encodings, cached_siswa_ids = get_flattened_known_faces()
                        cached_twin_groups = get_twin_groups()
                    if cached_encodings is not None and len(cached_encodings) > 0:
                        match = verify_face(image_data, cached_encodings, cached_siswa_ids, twin_groups=cached_twin_groups)
                        if match.get('success'):
                            siswa = Siswa.query.get(match.get('siswa_id'))
                        elif match.get('ambiguous'):
                            failed_count += 1
                            results.append({
                                "id": item_id,
                                "status": "rejected",
                                "reason": "Wajah mirip saudara kembar terdaftar sehingga identitas tidak dapat dipastikan. Catat manual lewat Guru Piket."
                            })
                            continue

                    if not siswa and expected_siswa_id:
                        target = Siswa.query.get(expected_siswa_id)
                        if target and target.medical_exemption_until and target.medical_exemption_until >= rec_date:
                            siswa = target

                if not siswa:
                    failed_count += 1
                    results.append({
                        "id": item_id,
                        "status": "rejected",
                        "reason": "Siswa tidak ditemukan atau biometrik wajah tidak cocok."
                    })
                    continue

                if getattr(siswa, 'status', 'Aktif') != 'Aktif':
                    failed_count += 1
                    results.append({
                        "id": item_id,
                        "status": "rejected",
                        "reason": f"Siswa {siswa.nama} berstatus {siswa.status} dan tidak dapat melakukan presensi."
                    })
                    continue

                # 2. Validasi Geofencing & Anti-Fake GPS untuk Presensi Mandiri (Bypass jika PJJ / PKL)
                pjj_active, pjj_info = is_kelas_pjj(siswa.kelas, record_dt)
                if mode == 'mandiri' and not pjj_active:
                    if latitude is None or longitude is None:
                        failed_count += 1
                        results.append({
                            "id": item_id,
                            "status": "rejected",
                            "reason": "Koordinat GPS lokasi wajib disertakan untuk presensi mandiri."
                        })
                        continue

                    is_valid_gps, gps_msg = verify_anti_fake_gps(
                        siswa_id=siswa.id,
                        latitude=latitude,
                        longitude=longitude,
                        accuracy=item.get('accuracy'),
                        is_mock=bool(item.get('is_mock', False)),
                        gps_samples=item.get('gps_samples'),
                        now_dt=record_dt,
                        is_kiosk=False
                    )
                    if not is_valid_gps:
                        failed_count += 1
                        results.append({
                            "id": item_id,
                            "status": "rejected",
                            "reason": f"Validasi Anti-Fake GPS gagal: {gps_msg}"
                        })
                        continue

                    in_polygon = is_point_in_polygon(latitude, longitude, SEKOLAH_POLYGON)
                    dist = calculate_distance_meters(latitude, longitude, SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE)
                    is_valid_loc = in_polygon or (dist is not None and dist <= MAX_RADIUS_SEKOLAH)
                    if not is_valid_loc:
                        failed_count += 1
                        results.append({
                            "id": item_id,
                            "status": "rejected",
                            "reason": f"Lokasi presensi berada di luar kawasan sekolah ({int(dist) if dist else '?'}m dari pusat SMKN 21)."
                        })
                        continue

                # 3. Jalur Khusus Sinkronisasi Kunjungan Perpustakaan
                if tipe == 'perpustakaan':
                    window_start = record_dt - timedelta(minutes=5)
                    window_end = record_dt + timedelta(minutes=5)
                    existing_perpus = AbsensiPerpustakaan.query.filter(
                        AbsensiPerpustakaan.siswa_id == siswa.id,
                        AbsensiPerpustakaan.waktu >= window_start,
                        AbsensiPerpustakaan.waktu <= window_end
                    ).first()

                    if existing_perpus:
                        duplicate_count += 1
                        results.append({
                            "id": item_id,
                            "status": "duplicate",
                            "siswa_id": siswa.id,
                            "nama": siswa.nama,
                            "message": f"Kunjungan perpustakaan {siswa.nama} sudah tercatat pada {existing_perpus.waktu.strftime('%H:%M:%S')} WIB."
                        })
                        continue

                    kunjungan = AbsensiPerpustakaan(
                        siswa_id=siswa.id,
                        tipe_pengunjung='anggota',
                        kelas=siswa.kelas,
                        waktu=record_dt,
                        keperluan=keperluan
                    )
                    db.session.add(kunjungan)
                    synced_count += 1
                    results.append({
                        "id": item_id,
                        "status": "synced",
                        "siswa_id": siswa.id,
                        "nama": siswa.nama,
                        "status_kehadiran": "Perpustakaan",
                        "message": f"Kunjungan perpustakaan {siswa.nama} berhasil disinkronkan ({keperluan})."
                    })
                    continue

                # 4. Hitung status kehadiran resmi (Tepat Waktu / Terlambat) oleh server berbasis waktu kejadian WIB
                base_status = check_status_kehadiran(record_dt)
                if pjj_active and "PKL" in (pjj_info or "").upper():
                    clean_status = f"{base_status} (PKL)"
                elif pjj_active:
                    clean_status = f"{base_status} (PJJ)"
                else:
                    clean_status = base_status

                # 5. Cek Duplikasi Presensi Harian pada Tanggal Kejadian (Resolusi Konflik Earliest-Verified-Timestamp-Wins)
                existing = AbsensiHarian.query.filter(
                    AbsensiHarian.siswa_id == siswa.id,
                    AbsensiHarian.waktu >= t_start,
                    AbsensiHarian.waktu <= t_end
                ).first()

                if existing:
                    # Resolusi Konflik Timestamp (AUD-08): HANYA bukti resmi Kiosk staf (mode == "kiosk")
                    # yang boleh memperbarui waktu presensi yang sudah tercatat ke waktu lebih awal.
                    # Presensi mandiri siswa tidak boleh menimpa catatan presensi sah dengan jam perangkat klien.
                    if mode == "kiosk" and user_role != 'siswa' and record_dt < existing.waktu and "Alpa" not in (existing.status or ""):
                        was_late = "Terlambat" in (existing.status or "")
                        is_now_ontime = "Tepat Waktu" in clean_status
                        existing.waktu = record_dt
                        existing.status = clean_status
                        existing.sumber = "offline_kiosk"
                        existing.is_flagged_proxy = False
                        existing.proxy_note = "(Sync Offline Kiosk Terverifikasi - Update Lebih Pagi)"

                        # Jika sebelumnya sempat kena penalti Terlambat padahal bukti offline-nya Tepat Waktu, hapus penalti!
                        if was_late and is_now_ontime:
                            from models import PelanggaranSiswa
                            PelanggaranSiswa.query.filter(
                                PelanggaranSiswa.siswa_id == siswa.id,
                                PelanggaranSiswa.jenis_pelanggaran.ilike("%Terlambat%"),
                                PelanggaranSiswa.tanggal_waktu >= t_start,
                                PelanggaranSiswa.tanggal_waktu <= t_end
                            ).delete(synchronize_session=False)

                        synced_count += 1
                        updated_earlier_count += 1
                        results.append({
                            "id": item_id,
                            "status": "synced",
                            "updated_earlier": True,
                            "siswa_id": siswa.id,
                            "nama": siswa.nama,
                            "status_kehadiran": existing.status,
                            "message": f"Waktu presensi {siswa.nama} diperbarui ke rekaman lebih awal ({record_dt.strftime('%H:%M:%S')} WIB)."
                        })
                        continue

                    duplicate_count += 1
                    results.append({
                        "id": item_id,
                        "status": "duplicate",
                        "siswa_id": siswa.id,
                        "nama": siswa.nama,
                        "message": f"{siswa.nama} sudah tercatat presensi lebih awal pada {existing.waktu.strftime('%H:%M:%S')} WIB."
                    })
                    continue

                sumber_label = "offline_kiosk" if mode == "kiosk" else "offline_mandiri"
                is_student_mandiri = (user_role == 'siswa' or mode != "kiosk")

                if is_student_mandiri:
                    clean_status_final = f"{clean_status} (Perlu Verifikasi Piket)"
                    is_flagged = True
                    proxy_label = "(Sync Offline Mandiri - Menunggu Verifikasi Guru Piket)"
                else:
                    clean_status_final = clean_status
                    is_flagged = False
                    proxy_label = "(Sync Offline Kiosk Terverifikasi)"

                absen = AbsensiHarian(
                    siswa_id=siswa.id,
                    kelas=siswa.kelas,
                    status=clean_status_final,
                    waktu=record_dt,
                    latitude=latitude,
                    longitude=longitude,
                    sumber=sumber_label,
                    device_id=device_id or None,
                    is_flagged_proxy=is_flagged,
                    proxy_note=proxy_label,
                    tahun_ajaran=curr_ta,
                    semester=curr_sem
                )
                db.session.add(absen)

                if "Terlambat" in clean_status:
                    catat_pelanggaran_terlambat(
                        siswa=siswa,
                        waktu=record_dt,
                        sumber="Sync Offline",
                        petugas=f"Sistem {'Kiosk' if mode == 'kiosk' else 'Mandiri'} Offline SMKN 21",
                        alasan=f"Presensi offline tersinkronisasi ({record_dt.strftime('%H:%M:%S')} WIB)"
                    )

                synced_count += 1
                results.append({
                    "id": item_id,
                    "status": "synced",
                    "siswa_id": siswa.id,
                    "nama": siswa.nama,
                    "status_kehadiran": clean_status
                })
        except Exception as e:
            failed_count += 1
            results.append({
                "id": item_id,
                "status": "error",
                "message": "Terjadi kendala saat memproses entri presensi ini."
            })

    try:
        db.session.commit()
        if synced_count > 0:
            notify_data_changed("presensi")
        return jsonify({
            "success": True,
            "synced": synced_count,
            "updated_earlier": updated_earlier_count,
            "duplicates": duplicate_count,
            "failed": failed_count,
            "results": results,
            "message": f"Sinkronisasi Buffer Selesai: {synced_count} berhasil disimpan ({updated_earlier_count} diperbarui lebih awal), {duplicate_count} sudah ada (duplikat), {failed_count} gagal."
        })
    except Exception:
        db.session.rollback()
        return jsonify({"success": False, "message": "Gagal menyimpan transaksi sinkronisasi offline ke basis data."}), 500

