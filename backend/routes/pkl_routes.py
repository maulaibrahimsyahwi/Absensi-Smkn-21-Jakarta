import secrets
from utils.response_utils import api_internal_error
import threading
import time as time_module
from datetime import datetime, date, time
from flask import Blueprint, request, jsonify, current_app
from sqlalchemy.orm import joinedload
from sqlalchemy.exc import IntegrityError

from models import (
    db,
    Siswa,
    AbsensiHarian,
    TempatPKL,
    PenempatanPKL,
    LogbookPKL,
    PengaturanJadwal,
)
from face_utils import verify_face
from routes.biometrik_routes import verify_liveness_token
from utils.auth_middleware import token_required, role_required
from utils.audit_trail import record_audit_log
from utils.file_storage import save_base64_file, delete_uploaded_file
from utils.realtime_bus import notify_data_changed
from utils.helpers import (
    verify_anti_fake_gps,
    get_student_decrypted_encodings,
    get_holiday_status,
    get_cached_school_context,
    now_wib,
    today_wib,
)

pkl_bp = Blueprint('pkl', __name__)

# Batas jam aman absensi PKL Kelas XII: <= 15:00 WIB dianggap Tepat Waktu (PKL)
PKL_CUTOFF_TIME = time(15, 0, 0)
PKL_TOKEN_TTL_S = 15 * 60  # 15 menit untuk melengkapi form logbook langsung setelah scan wajah

_pkl_token_lock = threading.Lock()
_pkl_verify_tokens = {}


def _to_float(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _issue_pkl_token(siswa_id, penempatan_id, waktu_scan, status_kehadiran, lat, lon, accuracy):
    now_ts = time_module.time()
    with _pkl_token_lock:
        expired = [k for k, v in _pkl_verify_tokens.items() if v["exp"] < now_ts]
        for k in expired:
            _pkl_verify_tokens.pop(k, None)
        if len(_pkl_verify_tokens) > 1000:
            for k in sorted(_pkl_verify_tokens, key=lambda x: _pkl_verify_tokens[x]["exp"])[:200]:
                _pkl_verify_tokens.pop(k, None)
        tok = secrets.token_urlsafe(24)
        _pkl_verify_tokens[tok] = {
            "siswa_id": int(siswa_id),
            "penempatan_id": int(penempatan_id),
            "waktu_scan": waktu_scan,
            "tanggal": waktu_scan.date(),
            "status_kehadiran": status_kehadiran,
            "latitude": lat,
            "longitude": lon,
            "accuracy": accuracy,
            "exp": now_ts + PKL_TOKEN_TTL_S,
        }
    return tok


def _consume_pkl_token(token_str, siswa_id):
    now_ts = time_module.time()
    with _pkl_token_lock:
        entry = _pkl_verify_tokens.get(token_str)
        if not entry:
            return None, "Sesi verifikasi wajah PKL tidak ditemukan atau sudah digunakan. Silakan pindai wajah ulang."
        if entry["exp"] < now_ts:
            _pkl_verify_tokens.pop(token_str, None)
            return None, "Sesi verifikasi wajah PKL telah kedaluwarsa (>15 menit). Silakan pindai wajah ulang."
        if int(entry["siswa_id"]) != int(siswa_id):
            return None, "Token verifikasi wajah tidak sesuai dengan akun siswa yang sedang login."
        _pkl_verify_tokens.pop(token_str, None)
        return entry, None


def _get_active_placement_for_student(siswa_id, ref_date=None):
    """Mengambil penempatan PKL berstatus Aktif terbaru milik siswa."""
    q = PenempatanPKL.query.options(joinedload(PenempatanPKL.tempat)).filter(
        PenempatanPKL.siswa_id == siswa_id,
        PenempatanPKL.status == 'Aktif'
    ).order_by(PenempatanPKL.id.desc())
    placements = q.all()
    if not placements:
        return None
    if ref_date is not None:
        for p in placements:
            if p.tanggal_mulai <= ref_date <= p.tanggal_selesai:
                return p
    return placements[0]


# ==============================================================================
# 1. ENDPOINT SISWA KELAS XII: STATUS PKL, VERIFIKASI WAJAH+GPS, & LOGBOOK HARIAN
# ==============================================================================

@pkl_bp.route('/api/pkl/me', methods=['GET'])
@token_required
@role_required(['siswa'])
def get_my_pkl_status():
    current_u = getattr(request, 'current_user', {}) or {}
    siswa_id = current_u.get('user_id')
    today = today_wib()
    now_dt = now_wib()

    siswa = Siswa.query.get(siswa_id)
    if not siswa or getattr(siswa, 'is_deleted', False):
        return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404

    active_placement = _get_active_placement_for_student(siswa_id, ref_date=today)
    all_placements = PenempatanPKL.query.options(joinedload(PenempatanPKL.tempat))\
        .filter_by(siswa_id=siswa_id)\
        .order_by(PenempatanPKL.tanggal_mulai.desc()).all()

    today_logbook = LogbookPKL.query.options(
        joinedload(LogbookPKL.penempatan).joinedload(PenempatanPKL.tempat)
    ).filter_by(siswa_id=siswa_id, tanggal=today).first()

    recent_logbooks = LogbookPKL.query.options(
        joinedload(LogbookPKL.penempatan).joinedload(PenempatanPKL.tempat)
    ).filter_by(siswa_id=siswa_id)\
        .order_by(LogbookPKL.tanggal.desc(), LogbookPKL.id.desc())\
        .limit(60).all()

    h_status = get_holiday_status(now_dt)
    in_period = bool(
        active_placement and
        active_placement.tanggal_mulai <= today <= active_placement.tanggal_selesai
    )

    is_kelas_xii = bool(
        str(siswa.kelas or '').strip().upper().startswith('XII') and
        (siswa.status or 'Aktif') != 'Alumni'
    )
    pending_placement = next((p for p in all_placements if p.status == 'Menunggu'), None)
    rejected_placement = next((p for p in all_placements if p.status == 'Ditolak'), None) if not active_placement and not pending_placement else None
    pendaftaran_dibuka = _is_pendaftaran_pkl_dibuka()

    resp = jsonify({
        "success": True,
        "is_kelas_xii": is_kelas_xii,
        "pendaftaran_pkl_dibuka": pendaftaran_dibuka,
        "has_active_pkl": bool(active_placement),
        "in_active_period": in_period,
        "cutoff_time": "15:00",
        "is_school_day": bool(h_status.get("is_school_day", True)),
        "holiday_message": h_status.get("message") if not h_status.get("is_school_day", True) else None,
        "active_placement": active_placement.to_dict() if active_placement else None,
        "pending_placement": pending_placement.to_dict() if pending_placement else None,
        "rejected_placement": rejected_placement.to_dict() if rejected_placement else None,
        "all_placements": [p.to_dict() for p in all_placements],
        "today_logbook": today_logbook.to_dict() if today_logbook else None,
        "recent_logbooks": [lb.to_dict() for lb in recent_logbooks],
    })
    resp.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    return resp


def _is_pendaftaran_pkl_dibuka():
    cfg = PengaturanJadwal.query.order_by(PengaturanJadwal.id.asc()).first()
    return bool(getattr(cfg, 'pendaftaran_pkl_dibuka', False)) if cfg else False


@pkl_bp.route('/api/pkl/settings', methods=['GET'])
@token_required
@role_required(['admin', 'piket', 'siswa'])
def get_pkl_settings():
    resp = jsonify({
        "success": True,
        "pendaftaran_pkl_dibuka": _is_pendaftaran_pkl_dibuka(),
    })
    resp.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    return resp


@pkl_bp.route('/api/pkl/settings', methods=['PATCH'])
@token_required
@role_required(['admin'])
def update_pkl_settings():
    """
    Khusus Admin: Membuka atau menutup akses pendaftaran mandiri penempatan PKL bagi siswa Kelas XII.
    """
    data = request.json or {}
    if 'pendaftaran_pkl_dibuka' not in data:
        return jsonify({"success": False, "message": "Parameter pendaftaran_pkl_dibuka wajib dikirim."}), 400

    dibuka = bool(data.get('pendaftaran_pkl_dibuka'))
    current_u = getattr(request, 'current_user', {}) or {}
    actor = str(current_u.get('nama') or current_u.get('identifier') or 'Administrator')

    try:
        cfg = PengaturanJadwal.query.order_by(PengaturanJadwal.id.asc()).first()
        if not cfg:
            cfg = PengaturanJadwal(pendaftaran_pkl_dibuka=dibuka, updated_by=actor)
            db.session.add(cfg)
        else:
            cfg.pendaftaran_pkl_dibuka = dibuka
            cfg.updated_by = actor
        db.session.commit()
        notify_data_changed("pkl")
        record_audit_log(
            user_id=current_u.get('user_id'),
            role='admin',
            user_name=actor,
            action='TOGGLE_PENDAFTARAN_PKL',
            target_type='PengaturanJadwal',
            keterangan=f"{'Membuka' if dibuka else 'Menutup'} pendaftaran mandiri PKL Kelas XII"
        )
        return jsonify({
            "success": True,
            "pendaftaran_pkl_dibuka": dibuka,
            "message": (
                "Pendaftaran mandiri PKL Kelas XII berhasil DIBUKA. Siswa kini dapat mengajukan tempat magang."
                if dibuka
                else "Pendaftaran mandiri PKL Kelas XII berhasil DITUTUP. Siswa tidak dapat mengirim pengajuan baru."
            ),
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


def _extract_jurusan_from_kelas(kelas_str):
    parts = str(kelas_str or '').strip().upper().split()
    if len(parts) >= 2:
        return parts[1]
    return ""


def _parse_flexible_date(val):
    s = str(val or '').strip()
    if not s:
        return None
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%Y/%m/%d"):
        try:
            return datetime.strptime(s[:10], fmt).date()
        except ValueError:
            continue
    return None


@pkl_bp.route('/api/pkl/direktori-siswa', methods=['GET'])
@token_required
@role_required(['siswa'])
def list_direktori_pkl_siswa():
    """
    Menampilkan direktori referensi tempat PKL / DUDI aktif bagi siswa Kelas XII
    agar mudah memilih perusahaan yang sudah pernah dipakai kakak kelas.
    """
    if not _is_pendaftaran_pkl_dibuka():
        return jsonify({
            "success": False,
            "message": "Pendaftaran mandiri PKL saat ini sedang ditutup oleh Administrator."
        }), 403

    tempat_list = TempatPKL.query.options(
        joinedload(TempatPKL.penempatan_list)
    ).filter_by(is_active=True).order_by(TempatPKL.nama_perusahaan.asc()).all()

    items = []
    for t in tempat_list:
        riwayat_count = sum(1 for p in t.penempatan_list if p.status in ('Aktif', 'Selesai'))
        items.append({
            "id": t.id,
            "nama_perusahaan": t.nama_perusahaan,
            "bidang_usaha": t.bidang_usaha or "",
            "jurusan_terkait": t.jurusan_terkait or "",
            "alamat": t.alamat or "",
            "kota": t.kota or "",
            "total_riwayat": riwayat_count,
        })
    return jsonify({"success": True, "data": items})


@pkl_bp.route('/api/pkl/pengajuan', methods=['POST'])
@token_required
@role_required(['siswa'])
def submit_pengajuan_pkl_siswa():
    """
    Pengajuan mandiri penempatan PKL oleh siswa Kelas XII (self-service).
    Hanya dibuka jika Admin mengaktifkan pendaftaran_pkl_dibuka, dan persetujuan khusus oleh Admin.
    """
    if not _is_pendaftaran_pkl_dibuka():
        return jsonify({
            "success": False,
            "message": "Pendaftaran mandiri PKL saat ini sedang ditutup oleh Administrator."
        }), 403

    current_u = getattr(request, 'current_user', {}) or {}
    siswa_id = current_u.get('user_id')
    siswa = Siswa.query.get(siswa_id)
    if not siswa or getattr(siswa, 'is_deleted', False):
        return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404

    if (siswa.status or 'Aktif') == 'Alumni' or not str(siswa.kelas or '').strip().upper().startswith('XII'):
        return jsonify({"success": False, "message": "Pengajuan mandiri PKL hanya tersedia untuk siswa aktif Kelas XII."}), 403

    existing_active = PenempatanPKL.query.filter_by(siswa_id=siswa_id, status='Aktif').first()
    if existing_active:
        return jsonify({"success": False, "message": "Anda sudah memiliki penempatan PKL aktif."}), 400

    existing_pending = PenempatanPKL.query.filter_by(siswa_id=siswa_id, status='Menunggu').first()
    if existing_pending:
        return jsonify({"success": False, "message": "Anda masih memiliki pengajuan PKL yang sedang menunggu persetujuan."}), 400

    data = request.json or {}
    tempat_pkl_id = data.get('tempat_pkl_id')
    nama_perusahaan = " ".join(str(data.get('nama_perusahaan') or '').strip().split())
    bidang_usaha = str(data.get('bidang_usaha') or '').strip() or None
    alamat = str(data.get('alamat') or '').strip() or None
    kota = str(data.get('kota') or '').strip() or None
    kontak_pic = str(data.get('kontak_pic') or '').strip() or None

    tgl_mulai = _parse_flexible_date(data.get('tanggal_mulai'))
    tgl_selesai = _parse_flexible_date(data.get('tanggal_selesai'))
    pembimbing_sekolah = str(data.get('pembimbing_sekolah') or '').strip() or None
    pembimbing_dudi = str(data.get('pembimbing_dudi') or '').strip() or None
    catatan = str(data.get('catatan') or '').strip() or None
    raw_surat = data.get('surat_penerimaan')

    if not tgl_mulai or not tgl_selesai:
        return jsonify({"success": False, "message": "Tanggal mulai dan tanggal selesai PKL wajib diisi."}), 400
    if tgl_selesai < tgl_mulai:
        return jsonify({"success": False, "message": "Tanggal selesai PKL tidak boleh lebih awal dari tanggal mulai."}), 400

    tempat = None
    if tempat_pkl_id:
        tempat = TempatPKL.query.get(int(tempat_pkl_id))
        if not tempat:
            return jsonify({"success": False, "message": "Perusahaan / mitra DUDI yang dipilih tidak ditemukan."}), 404
    else:
        if len(nama_perusahaan) < 2:
            return jsonify({"success": False, "message": "Pilih mitra dari direktori atau tuliskan nama perusahaan tempat PKL."}), 400
        # Cek jika perusahaan dengan nama identik sudah terdaftar agar tidak duplikat
        tempat = TempatPKL.query.filter(
            db.func.lower(TempatPKL.nama_perusahaan) == nama_perusahaan.lower()
        ).first()
        if not tempat:
            jurusan_siswa = _extract_jurusan_from_kelas(siswa.kelas)
            tempat = TempatPKL(
                nama_perusahaan=nama_perusahaan,
                bidang_usaha=bidang_usaha,
                jurusan_terkait=jurusan_siswa or None,
                alamat=alamat,
                kota=kota,
                kontak_pic=kontak_pic,
                is_active=True,
                created_by=f"{siswa.nama} (Pengajuan Siswa)",
            )
            db.session.add(tempat)
            db.session.flush()
        else:
            if not tempat.is_active:
                tempat.is_active = True

    surat_path = None
    if raw_surat and isinstance(raw_surat, str) and raw_surat.startswith('data:'):
        surat_path = save_base64_file(
            raw_surat,
            subfolder='surat',
            prefix=f"pkl_surat_{siswa.nis}"
        )
        if not surat_path:
            db.session.rollback()
            return jsonify({
                "success": False,
                "message": "Berkas surat penerimaan tidak valid atau melebihi batas 3 MB (gunakan JPG/PNG/PDF)."
            }), 400

    cfg = PengaturanJadwal.query.first()
    tahun_ajaran = str(cfg.tahun_ajaran if cfg and cfg.tahun_ajaran else '2026/2027').strip()

    try:
        pengajuan = PenempatanPKL(
            siswa_id=siswa.id,
            tempat_pkl_id=tempat.id,
            tahun_ajaran=tahun_ajaran,
            kelas_saat_pkl=siswa.kelas,
            tanggal_mulai=tgl_mulai,
            tanggal_selesai=tgl_selesai,
            pembimbing_sekolah=pembimbing_sekolah,
            pembimbing_dudi=pembimbing_dudi,
            status='Menunggu',
            catatan=catatan,
            surat_penerimaan=surat_path,
            created_by=f"{siswa.nama} (Siswa)",
        )
        db.session.add(pengajuan)
        db.session.commit()
        notify_data_changed("pkl")

        record_audit_log(
            user_id=siswa.id,
            role='siswa',
            user_name=siswa.nama,
            action='AJUKAN_PENEMPATAN_PKL',
            target_type='PenempatanPKL',
            target_id=pengajuan.id,
            keterangan=f"Mengajukan penempatan PKL di {tempat.nama_perusahaan} ({tgl_mulai} s/d {tgl_selesai})"
        )

        return jsonify({
            "success": True,
            "message": f"Pengajuan PKL di {tempat.nama_perusahaan} berhasil dikirim dan menunggu persetujuan Administrator.",
            "data": pengajuan.to_dict(),
        }), 201
    except Exception as e:
        db.session.rollback()
        if surat_path:
            try:
                delete_uploaded_file(surat_path)
            except Exception:
                pass
        return api_internal_error(e, "Gagal mengirim pengajuan PKL. Silakan coba lagi.")


@pkl_bp.route('/api/pkl/pengajuan/<int:id>', methods=['DELETE'])
@token_required
@role_required(['siswa'])
def cancel_pengajuan_pkl_siswa(id):
    """Membatalkan pengajuan mandiri PKL yang masih berstatus Menunggu."""
    current_u = getattr(request, 'current_user', {}) or {}
    siswa_id = current_u.get('user_id')
    p = PenempatanPKL.query.get(id)
    if not p or p.siswa_id != siswa_id:
        return jsonify({"success": False, "message": "Data pengajuan PKL tidak ditemukan."}), 404
    if p.status != 'Menunggu':
        return jsonify({"success": False, "message": "Hanya pengajuan berstatus Menunggu yang dapat dibatalkan."}), 400

    try:
        if p.surat_penerimaan:
            try:
                delete_uploaded_file(p.surat_penerimaan)
            except Exception:
                pass
        db.session.delete(p)
        db.session.commit()
        notify_data_changed("pkl")
        return jsonify({"success": True, "message": "Pengajuan penempatan PKL berhasil dibatalkan."})
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@pkl_bp.route('/api/pkl/verify_face', methods=['POST'])
@token_required
@role_required(['siswa'])
def verify_face_pkl():
    """
    Tahap 1 Presensi PKL:
    Verifikasi wajah (1:1) + liveness + Geolocation wajib (bebas di luar area SMKN 21 Jakarta,
    tetap anti-Fake GPS). Batas aman s/d 15:00 WIB -> Tepat Waktu (PKL).
    Mengembalikan token sekali pakai `pkl_verify_token` agar siswa langsung wajib mengisi logbook harian.
    """
    current_u = getattr(request, 'current_user', {}) or {}
    siswa_id = current_u.get('user_id')
    data = request.json or {}

    image_data = data.get('image')
    latitude = data.get('latitude')
    longitude = data.get('longitude')
    accuracy = data.get('accuracy')
    is_mock = bool(data.get('is_mock', False))

    now_dt = now_wib()
    today = now_dt.date()

    siswa = Siswa.query.get(siswa_id)
    if not siswa or getattr(siswa, 'is_deleted', False) or getattr(siswa, 'status', 'Aktif') != 'Aktif':
        return jsonify({"success": False, "message": "Akun siswa tidak aktif."}), 403

    placement = _get_active_placement_for_student(siswa_id, ref_date=today)
    if not placement:
        return jsonify({
            "success": False,
            "message": "Anda belum terdaftar dalam penempatan PKL aktif. Hubungi Administrator / Koordinator PKL."
        }), 403

    if not (placement.tanggal_mulai <= today <= placement.tanggal_selesai):
        return jsonify({
            "success": False,
            "message": f"Periode PKL Anda di {placement.tempat.nama_perusahaan if placement.tempat else 'perusahaan'} berlaku {placement.tanggal_mulai.strftime('%d/%m/%Y')} s/d {placement.tanggal_selesai.strftime('%d/%m/%Y')}."
        }), 400

    h_status = get_holiday_status(now_dt)
    if not h_status.get("is_school_day", True):
        return jsonify({
            "success": False,
            "message": f"Presensi PKL tidak dibuka hari ini. {h_status.get('message', '')}".strip()
        }), 400

    existing_today = LogbookPKL.query.filter_by(siswa_id=siswa_id, tanggal=today).first()
    if existing_today:
        return jsonify({
            "success": False,
            "already_submitted": True,
            "message": f"Presensi & logbook PKL Anda hari ini sudah tercatat pada pukul {existing_today.waktu_absen.strftime('%H:%M')} WIB ({existing_today.status_kehadiran})."
        }), 400

    # Geolocation wajib aktif (di luar SMKN 21 Jakarta diizinkan, namun Anti-Fake GPS tetap ketat)
    lat_val = _to_float(latitude)
    lon_val = _to_float(longitude)
    acc_val = _to_float(accuracy)

    if lat_val is None or lon_val is None:
        return jsonify({
            "success": False,
            "message": "Lokasi GPS wajib diaktifkan untuk mencatat koordinat tempat magang PKL Anda."
        }), 400

    if is_mock or (acc_val is not None and acc_val <= 0):
        return jsonify({
            "success": False,
            "message": "Presensi PKL ditolak! Terdeteksi lokasi palsu (Fake GPS / Mock Location)."
        }), 403

    is_valid_gps, gps_msg = verify_anti_fake_gps(
        siswa_id=siswa_id,
        latitude=lat_val,
        longitude=lon_val,
        accuracy=acc_val,
        is_mock=is_mock,
        gps_samples=data.get('gps_samples'),
        now_dt=now_dt,
        is_kiosk=False,
        max_accuracy_m=None,  # PKL di gedung/kantor/Wi-Fi tidak dibatasi radius 120m gerbang sekolah
    )
    if not is_valid_gps:
        return jsonify({
            "success": False,
            "message": f"Validasi lokasi GPS gagal: {gps_msg}"
        }), 403

    # Cek pengecualian medis biometrik & ambil encoding 1:1
    encodings, is_medical_exempt = get_student_decrypted_encodings(siswa_id)
    if (encodings is None or len(encodings) == 0) and not is_medical_exempt:
        return jsonify({
            "success": False,
            "message": "Biometrik wajah Anda belum terdaftar. Hubungi Tata Usaha / Admin terlebih dahulu."
        }), 403

    # Wajib verifikasi liveness server-side (AUD-03): kecuali siswa dengan dispensasi medis aktif
    if not is_medical_exempt:
        liveness_token = data.get('liveness_token')
        is_live_ok, live_msg = verify_liveness_token(
            liveness_token, siswa_id, session_token=current_u.get('session_token', '')
        )
        if not is_live_ok:
            return jsonify({
                "success": False,
                "message": f"Presensi PKL ditolak! {live_msg} Lakukan kedipan mata langsung di depan kamera."
            }), 403

    placement_id = placement.id
    placement_dict = placement.to_dict()
    siswa_nama = siswa.nama

    # Lepaskan koneksi DB selama inferensi CPU biometrik
    db.session.remove()

    if encodings and len(encodings) > 0:
        if not image_data:
            return jsonify({"success": False, "message": "Gambar wajah wajib dikirimkan."}), 400
        result = verify_face(image_data, encodings, [siswa_id] * len(encodings), twin_groups=None)
    else:
        result = {"success": False, "message": "Biometrik wajah dibypass"}

    if not result.get('success') and is_medical_exempt:
        result = {"success": True, "siswa_id": siswa_id, "confidence": 100.0}

    if not result.get('success') or int(result.get('siswa_id', -1)) != int(siswa_id):
        return jsonify({
            "success": False,
            "message": result.get('message') or f"Wajah tidak cocok dengan akun Anda ({siswa_nama}). Pastikan pencahayaan cukup dan wajah menghadap lurus ke kamera."
        }), 400

    # Batas jam aman PKL: <= 15:00 WIB aman (Tepat Waktu (PKL))
    status_kehadiran = "Tepat Waktu (PKL)" if now_dt.time() <= PKL_CUTOFF_TIME else "Terlambat (PKL)"

    tok = _issue_pkl_token(
        siswa_id=siswa_id,
        penempatan_id=placement_id,
        waktu_scan=now_dt,
        status_kehadiran=status_kehadiran,
        lat=lat_val,
        lon=lon_val,
        accuracy=acc_val,
    )

    return jsonify({
        "success": True,
        "pkl_verify_token": tok,
        "waktu_scan": now_dt.strftime("%Y-%m-%d %H:%M:%S"),
        "jam_scan": now_dt.strftime("%H:%M:%S"),
        "status_kehadiran": status_kehadiran,
        "confidence": result.get("confidence", 95.0),
        "latitude": lat_val,
        "longitude": lon_val,
        "maps_url": f"https://www.google.com/maps?q={lat_val},{lon_val}",
        "penempatan": placement_dict,
        "message": f"Wajah terverifikasi ({status_kehadiran}). Silakan isi logbook kegiatan PKL hari ini untuk menyelesaikan presensi.",
    })


@pkl_bp.route('/api/pkl/logbook', methods=['POST'])
@token_required
@role_required(['siswa'])
def submit_pkl_logbook():
    """
    Tahap 2 Presensi PKL (Wajib langsung setelah scan wajah):
    Memvalidasi `pkl_verify_token`, menyimpan logbook kegiatan + foto opsional,
    dan otomatis menyinkronkan catatan ke `AbsensiHarian` (Tepat Waktu (PKL) / Terlambat (PKL)).
    """
    current_u = getattr(request, 'current_user', {}) or {}
    siswa_id = current_u.get('user_id')
    data = request.json or {}

    token_str = str(data.get('pkl_verify_token') or '').strip()
    kegiatan = str(data.get('kegiatan') or '').strip()
    kendala = str(data.get('kendala') or '').strip()
    raw_foto = data.get('foto_kegiatan')

    if not token_str:
        return jsonify({
            "success": False,
            "message": "Wajib melakukan scan wajah terlebih dahulu sebelum mengisi logbook PKL."
        }), 400

    if len(kegiatan) < 10:
        return jsonify({
            "success": False,
            "message": "Uraian kegiatan logbook PKL wajib diisi minimal 10 karakter."
        }), 400

    if len(kegiatan) > 2000:
        return jsonify({
            "success": False,
            "message": "Uraian kegiatan logbook maksimal 2000 karakter."
        }), 400

    if len(kendala) > 1000:
        return jsonify({
            "success": False,
            "message": "Catatan kendala maksimal 1000 karakter."
        }), 400

    siswa = Siswa.query.get(siswa_id)
    if not siswa or getattr(siswa, 'is_deleted', False):
        return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404

    # Simpan foto kegiatan opsional sebelum mengonsumsi token agar siswa tidak kehilangan sesi bila file tidak valid
    saved_foto = None
    if raw_foto:
        saved_foto = save_base64_file(raw_foto, subfolder='pkl_logbook', prefix=f"pkl_{siswa.nis}")
        if not saved_foto:
            return jsonify({
                "success": False,
                "message": "Format foto kegiatan tidak valid (wajib JPG/PNG/WEBP maksimal 2 MB)."
            }), 400

    entry, tok_err = _consume_pkl_token(token_str, siswa_id)
    if tok_err:
        if saved_foto:
            try:
                delete_uploaded_file(saved_foto)
            except Exception:
                pass
        return jsonify({"success": False, "message": tok_err}), 400

    waktu_scan = entry["waktu_scan"]
    tgl = entry["tanggal"]
    status_kehadiran = entry["status_kehadiran"]
    lat_val = entry["latitude"]
    lon_val = entry["longitude"]
    acc_val = entry["accuracy"]
    penempatan_id = entry["penempatan_id"]

    try:
        logbook = LogbookPKL(
            penempatan_id=penempatan_id,
            siswa_id=siswa_id,
            tanggal=tgl,
            waktu_absen=waktu_scan,
            status_kehadiran=status_kehadiran,
            latitude=lat_val,
            longitude=lon_val,
            accuracy=acc_val,
            kegiatan=kegiatan,
            kendala=kendala or None,
            foto_kegiatan=saved_foto,
        )
        db.session.add(logbook)

        # Sinkronkan ke AbsensiHarian hari ini agar Rekap Bulanan & Laporan Sudin akurat
        start_day = datetime.combine(tgl, time.min)
        end_day = datetime.combine(tgl, time.max)
        existing_absen = AbsensiHarian.query.filter(
            AbsensiHarian.siswa_id == siswa_id,
            AbsensiHarian.waktu >= start_day,
            AbsensiHarian.waktu <= end_day
        ).first()

        ctx = get_cached_school_context(waktu_scan)
        j_dict = ctx.get("jadwal_dict") or {}
        curr_ta = j_dict.get("tahun_ajaran") or "2026/2027"
        curr_sem = j_dict.get("semester") or "Ganjil"

        if not existing_absen:
            absen = AbsensiHarian(
                siswa_id=siswa_id,
                kelas=siswa.kelas,
                status=status_kehadiran,
                waktu=waktu_scan,
                latitude=lat_val,
                longitude=lon_val,
                sumber="pkl",
                tahun_ajaran=curr_ta,
                semester=curr_sem,
            )
            db.session.add(absen)

        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        if saved_foto:
            try:
                delete_uploaded_file(saved_foto)
            except Exception:
                pass
        return jsonify({
            "success": False,
            "message": "Presensi & logbook PKL Anda hari ini sudah tercatat sebelumnya."
        }), 409
    except Exception as e:
        db.session.rollback()
        if saved_foto:
            try:
                delete_uploaded_file(saved_foto)
            except Exception:
                pass
        current_app.logger.error(f"Error submit_pkl_logbook: {e}", exc_info=True)
        return api_internal_error(e, "Gagal menyimpan logbook PKL. Silakan coba lagi.")

    notify_data_changed(["pkl", "presensi"])

    saved_row = LogbookPKL.query.options(
        joinedload(LogbookPKL.siswa),
        joinedload(LogbookPKL.penempatan).joinedload(PenempatanPKL.tempat)
    ).get(logbook.id)

    return jsonify({
        "success": True,
        "message": f"Presensi ({status_kehadiran}) dan logbook PKL hari ini berhasil disimpan.",
        "data": saved_row.to_dict() if saved_row else logbook.to_dict(),
    }), 201


# ==============================================================================
# 2. ENDPOINT ADMIN & GURU PIKET: DIREKTORI TEMPAT PKL (REFERENSI), PENEMPATAN, & LOGBOOK
# ==============================================================================

@pkl_bp.route('/api/pkl/tempat', methods=['GET'])
@token_required
@role_required(['admin', 'piket'])
def list_tempat_pkl():
    """
    Mengembalikan daftar Master Tempat PKL / DUDI lengkap dengan riwayat siswa/alumni
    lintas angkatan sebagai referensi penempatan adik kelas.
    """
    search = str(request.args.get('search') or '').strip().lower()
    jurusan = str(request.args.get('jurusan') or '').strip().upper()
    tahun_ajaran = str(request.args.get('tahun_ajaran') or '').strip()

    tempat_list = TempatPKL.query.options(
        joinedload(TempatPKL.penempatan_list).joinedload(PenempatanPKL.siswa)
    ).order_by(TempatPKL.is_active.desc(), TempatPKL.nama_perusahaan.asc()).all()

    results = []
    for t in tempat_list:
        if jurusan and jurusan != 'ALL':
            jt = (t.jurusan_terkait or '').upper()
            matched_placement = any(
                jurusan in (p.kelas_saat_pkl or (p.siswa.kelas if p.siswa else '') or '').upper()
                for p in t.penempatan_list
            )
            if jurusan not in jt and not matched_placement:
                continue

        if search:
            hay = f"{t.nama_perusahaan} {t.bidang_usaha or ''} {t.alamat or ''} {t.kota or ''} {t.jurusan_terkait or ''}".lower()
            if search not in hay:
                continue

        placements = sorted(
            t.penempatan_list,
            key=lambda p: (p.tahun_ajaran or '', p.tanggal_mulai or date.min),
            reverse=True
        )
        if tahun_ajaran and tahun_ajaran != 'ALL':
            placements = [p for p in placements if p.tahun_ajaran == tahun_ajaran]

        riwayat_siswa = []
        ta_set = set()
        aktif_count = 0
        for p in placements:
            ta_set.add(p.tahun_ajaran)
            if p.status == 'Aktif':
                aktif_count += 1
            riwayat_siswa.append({
                "penempatan_id": p.id,
                "siswa_id": p.siswa_id,
                "nis": p.siswa.nis if p.siswa else "-",
                "nama_siswa": p.siswa.nama if p.siswa else "Siswa Dihapus",
                "kelas": p.kelas_saat_pkl or (p.siswa.kelas if p.siswa else "-"),
                "status_siswa": p.siswa.status if p.siswa else "Aktif",
                "tahun_ajaran": p.tahun_ajaran,
                "tanggal_mulai": p.tanggal_mulai.strftime("%Y-%m-%d") if p.tanggal_mulai else None,
                "tanggal_selesai": p.tanggal_selesai.strftime("%Y-%m-%d") if p.tanggal_selesai else None,
                "status": p.status,
                "pembimbing_sekolah": p.pembimbing_sekolah or "",
            })

        item = t.to_dict()
        item["total_riwayat"] = len(riwayat_siswa)
        item["aktif_count"] = aktif_count
        item["tahun_ajaran_list"] = sorted(ta_set, reverse=True)
        item["riwayat_siswa"] = riwayat_siswa
        results.append(item)

    return jsonify({"success": True, "data": results})


@pkl_bp.route('/api/pkl/tempat', methods=['POST'])
@token_required
@role_required(['admin'])
def create_tempat_pkl():
    data = request.json or {}
    nama = str(data.get('nama_perusahaan') or '').strip()
    if not nama:
        return jsonify({"success": False, "message": "Nama perusahaan / instansi DUDI wajib diisi."}), 400

    current_u = getattr(request, 'current_user', {}) or {}
    actor = current_u.get('identifier', 'Admin')

    try:
        tempat = TempatPKL(
            nama_perusahaan=nama,
            bidang_usaha=str(data.get('bidang_usaha') or '').strip() or None,
            jurusan_terkait=str(data.get('jurusan_terkait') or '').strip().upper() or None,
            alamat=str(data.get('alamat') or '').strip() or None,
            kota=str(data.get('kota') or '').strip() or None,
            kontak_pic=str(data.get('kontak_pic') or '').strip() or None,
            catatan=str(data.get('catatan') or '').strip() or None,
            is_active=True,
            created_by=actor,
        )
        db.session.add(tempat)
        db.session.commit()
        notify_data_changed("pkl")
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=actor,
            action='CREATE_TEMPAT_PKL',
            target_type='TempatPKL',
            target_id=tempat.id,
            keterangan=f"Menambahkan mitra DUDI/PKL: {nama}"
        )
        return jsonify({
            "success": True,
            "message": f"Mitra PKL '{nama}' berhasil ditambahkan.",
            "data": tempat.to_dict()
        }), 201
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@pkl_bp.route('/api/pkl/tempat/<int:id>', methods=['PUT'])
@token_required
@role_required(['admin'])
def update_tempat_pkl(id):
    tempat = TempatPKL.query.get(id)
    if not tempat:
        return jsonify({"success": False, "message": "Data tempat PKL tidak ditemukan."}), 404

    data = request.json or {}
    nama = str(data.get('nama_perusahaan') or '').strip()
    if not nama:
        return jsonify({"success": False, "message": "Nama perusahaan / instansi DUDI wajib diisi."}), 400

    try:
        tempat.nama_perusahaan = nama
        tempat.bidang_usaha = str(data.get('bidang_usaha') or '').strip() or None
        tempat.jurusan_terkait = str(data.get('jurusan_terkait') or '').strip().upper() or None
        tempat.alamat = str(data.get('alamat') or '').strip() or None
        tempat.kota = str(data.get('kota') or '').strip() or None
        tempat.kontak_pic = str(data.get('kontak_pic') or '').strip() or None
        tempat.catatan = str(data.get('catatan') or '').strip() or None
        if 'is_active' in data:
            tempat.is_active = bool(data.get('is_active'))
        db.session.commit()
        notify_data_changed("pkl")
        return jsonify({
            "success": True,
            "message": f"Data mitra PKL '{nama}' berhasil diperbarui.",
            "data": tempat.to_dict()
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@pkl_bp.route('/api/pkl/tempat/<int:id>', methods=['DELETE'])
@token_required
@role_required(['admin'])
def delete_tempat_pkl(id):
    tempat = TempatPKL.query.get(id)
    if not tempat:
        return jsonify({"success": False, "message": "Data tempat PKL tidak ditemukan."}), 404

    try:
        has_history = PenempatanPKL.query.filter_by(tempat_pkl_id=id).count() > 0
        nama = tempat.nama_perusahaan
        if has_history:
            # Pertahankan arsip referensi angkatan sebelumnya; cukup nonaktifkan
            tempat.is_active = False
            db.session.commit()
            notify_data_changed("pkl")
            return jsonify({
                "success": True,
                "message": f"Mitra '{nama}' memiliki riwayat penempatan siswa, sehingga dinonaktifkan agar arsip referensi tetap utuh."
            })
        db.session.delete(tempat)
        db.session.commit()
        notify_data_changed("pkl")
        return jsonify({"success": True, "message": f"Mitra PKL '{nama}' berhasil dihapus."})
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@pkl_bp.route('/api/pkl/penempatan', methods=['GET'])
@token_required
@role_required(['admin', 'piket'])
def list_penempatan_pkl():
    status_filter = str(request.args.get('status') or '').strip()
    tahun_ajaran = str(request.args.get('tahun_ajaran') or '').strip()
    tempat_id = request.args.get('tempat_pkl_id')
    search = str(request.args.get('search') or '').strip().lower()

    q = PenempatanPKL.query.options(
        joinedload(PenempatanPKL.siswa),
        joinedload(PenempatanPKL.tempat)
    )
    if status_filter and status_filter != 'ALL':
        q = q.filter(PenempatanPKL.status == status_filter)
    if tahun_ajaran and tahun_ajaran != 'ALL':
        q = q.filter(PenempatanPKL.tahun_ajaran == tahun_ajaran)
    if tempat_id and str(tempat_id).isdigit():
        q = q.filter(PenempatanPKL.tempat_pkl_id == int(tempat_id))

    rows = q.order_by(PenempatanPKL.status.asc(), PenempatanPKL.id.desc()).all()
    items = []
    for p in rows:
        d = p.to_dict()
        if search:
            hay = f"{d['nama_siswa']} {d['nis']} {d['kelas']} {d['nama_perusahaan']} {d['kota_perusahaan']}".lower()
            if search not in hay:
                continue
        items.append(d)

    return jsonify({"success": True, "data": items})


@pkl_bp.route('/api/pkl/penempatan', methods=['POST'])
@token_required
@role_required(['admin'])
def create_penempatan_pkl():
    """Menetapkan 1 atau beberapa siswa Kelas XII sekaligus ke satu Tempat PKL."""
    data = request.json or {}
    tempat_pkl_id = data.get('tempat_pkl_id')
    siswa_ids = data.get('siswa_ids')
    if not siswa_ids and data.get('siswa_id'):
        siswa_ids = [data.get('siswa_id')]

    tanggal_mulai_str = str(data.get('tanggal_mulai') or '').strip()
    tanggal_selesai_str = str(data.get('tanggal_selesai') or '').strip()
    pembimbing_sekolah = str(data.get('pembimbing_sekolah') or '').strip() or None
    pembimbing_dudi = str(data.get('pembimbing_dudi') or '').strip() or None
    catatan = str(data.get('catatan') or '').strip() or None

    if not tempat_pkl_id:
        return jsonify({"success": False, "message": "Tempat PKL / perusahaan wajib dipilih."}), 400
    if not isinstance(siswa_ids, list) or len(siswa_ids) == 0:
        return jsonify({"success": False, "message": "Pilih minimal satu siswa Kelas XII."}), 400
    if not tanggal_mulai_str or not tanggal_selesai_str:
        return jsonify({"success": False, "message": "Tanggal mulai dan tanggal selesai PKL wajib diisi."}), 400

    try:
        tgl_mulai = datetime.strptime(tanggal_mulai_str, "%Y-%m-%d").date()
        tgl_selesai = datetime.strptime(tanggal_selesai_str, "%Y-%m-%d").date()
    except ValueError:
        return jsonify({"success": False, "message": "Format tanggal tidak valid (YYYY-MM-DD)."}), 400

    if tgl_selesai < tgl_mulai:
        return jsonify({"success": False, "message": "Tanggal selesai PKL tidak boleh lebih awal dari tanggal mulai."}), 400

    tempat = TempatPKL.query.get(tempat_pkl_id)
    if not tempat:
        return jsonify({"success": False, "message": "Data tempat PKL tidak ditemukan."}), 404

    cfg = PengaturanJadwal.query.first()
    tahun_ajaran = str(data.get('tahun_ajaran') or (cfg.tahun_ajaran if cfg and cfg.tahun_ajaran else '2026/2027')).strip()
    current_u = getattr(request, 'current_user', {}) or {}
    actor = current_u.get('identifier', 'Admin')

    try:
        students = Siswa.query.filter(
            Siswa.id.in_(siswa_ids),
            (Siswa.is_deleted == False) | (Siswa.is_deleted == None)
        ).all()
        if not students:
            return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404

        created = 0
        skipped = []
        for s in students:
            if not str(s.kelas or '').strip().upper().startswith('XII'):
                skipped.append(f"{s.nama} ({s.kelas} bukan tingkat XII)")
                continue
            # Tutup penempatan Aktif sebelumnya jika ada agar tidak ganda
            prev_active = PenempatanPKL.query.filter_by(siswa_id=s.id, status='Aktif').all()
            for pa in prev_active:
                pa.status = 'Pindah'

            p = PenempatanPKL(
                siswa_id=s.id,
                tempat_pkl_id=tempat.id,
                tahun_ajaran=tahun_ajaran,
                kelas_saat_pkl=s.kelas,
                tanggal_mulai=tgl_mulai,
                tanggal_selesai=tgl_selesai,
                pembimbing_sekolah=pembimbing_sekolah,
                pembimbing_dudi=pembimbing_dudi,
                status='Aktif',
                catatan=catatan,
                created_by=actor,
            )
            db.session.add(p)
            created += 1

        if created == 0:
            db.session.rollback()
            return jsonify({
                "success": False,
                "message": "Tidak ada siswa Kelas XII yang valid untuk ditempatkan. " + ("; ".join(skipped) if skipped else "")
            }), 400

        db.session.commit()
        notify_data_changed("pkl")
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=actor,
            action='ASSIGN_PENEMPATAN_PKL',
            target_type='TempatPKL',
            target_id=tempat.id,
            keterangan=f"Menempatkan {created} siswa Kelas XII ke {tempat.nama_perusahaan} ({tahun_ajaran})"
        )

        msg = f"Berhasil menempatkan {created} siswa ke {tempat.nama_perusahaan}."
        if skipped:
            msg += f" Dilewati: {', '.join(skipped[:3])}."
        return jsonify({"success": True, "message": msg, "created": created}), 201
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@pkl_bp.route('/api/pkl/penempatan/<int:id>', methods=['PUT'])
@token_required
@role_required(['admin'])
def update_penempatan_pkl(id):
    p = PenempatanPKL.query.get(id)
    if not p:
        return jsonify({"success": False, "message": "Data penempatan PKL tidak ditemukan."}), 404

    data = request.json or {}
    try:
        if 'status' in data:
            st = str(data.get('status') or '').strip()
            if st not in ('Aktif', 'Menunggu', 'Ditolak', 'Selesai', 'Pindah', 'Dibatalkan'):
                return jsonify({"success": False, "message": "Status penempatan tidak valid."}), 400
            p.status = st
        if data.get('tempat_pkl_id'):
            p.tempat_pkl_id = int(data.get('tempat_pkl_id'))
        if data.get('tanggal_mulai'):
            p.tanggal_mulai = datetime.strptime(str(data.get('tanggal_mulai')), "%Y-%m-%d").date()
        if data.get('tanggal_selesai'):
            p.tanggal_selesai = datetime.strptime(str(data.get('tanggal_selesai')), "%Y-%m-%d").date()
        if 'pembimbing_sekolah' in data:
            p.pembimbing_sekolah = str(data.get('pembimbing_sekolah') or '').strip() or None
        if 'pembimbing_dudi' in data:
            p.pembimbing_dudi = str(data.get('pembimbing_dudi') or '').strip() or None
        if 'catatan' in data:
            p.catatan = str(data.get('catatan') or '').strip() or None

        db.session.commit()
        notify_data_changed("pkl")
        return jsonify({
            "success": True,
            "message": "Data penempatan PKL berhasil diperbarui.",
            "data": p.to_dict()
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@pkl_bp.route('/api/pkl/penempatan/<int:id>', methods=['DELETE'])
@token_required
@role_required(['admin'])
def delete_penempatan_pkl(id):
    p = PenempatanPKL.query.get(id)
    if not p:
        return jsonify({"success": False, "message": "Data penempatan PKL tidak ditemukan."}), 404
    try:
        # Bersihkan logbook terkait beserta file foto opsionalnya
        logs = LogbookPKL.query.filter_by(penempatan_id=id).all()
        for lg in logs:
            if lg.foto_kegiatan:
                try:
                    delete_uploaded_file(lg.foto_kegiatan)
                except Exception:
                    pass
            db.session.delete(lg)
        if p.surat_penerimaan:
            try:
                delete_uploaded_file(p.surat_penerimaan)
            except Exception:
                pass
        db.session.delete(p)
        db.session.commit()
        notify_data_changed("pkl")
        return jsonify({"success": True, "message": "Data penempatan PKL berhasil dihapus."})
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@pkl_bp.route('/api/pkl/penempatan/approve', methods=['POST'])
@token_required
@role_required(['admin'])
def approve_pengajuan_pkl():
    """
    Persetujuan / penolakan pengajuan mandiri PKL siswa Kelas XII (satuan maupun massal).
    Khusus Administrator.
    """
    data = request.json or {}
    ids = data.get('ids')
    if not ids and data.get('id'):
        ids = [data.get('id')]
    action = str(data.get('action') or 'approve').strip().lower()
    alasan = str(data.get('alasan_penolakan') or '').strip()

    if not isinstance(ids, list) or len(ids) == 0:
        return jsonify({"success": False, "message": "Pilih minimal satu pengajuan PKL."}), 400
    if action not in ('approve', 'reject'):
        return jsonify({"success": False, "message": "Aksi persetujuan tidak valid."}), 400
    if action == 'reject' and len(alasan) < 3:
        return jsonify({"success": False, "message": "Tuliskan alasan penolakan minimal 3 karakter agar siswa dapat memperbaiki pengajuannya."}), 400

    current_u = getattr(request, 'current_user', {}) or {}
    role = str(current_u.get('role') or 'admin')
    actor = str(current_u.get('nama') or current_u.get('identifier') or ('Guru Piket' if role == 'piket' else 'Administrator'))

    try:
        clean_ids = [int(x) for x in ids if str(x).isdigit()]
        targets = PenempatanPKL.query.options(
            joinedload(PenempatanPKL.siswa),
            joinedload(PenempatanPKL.tempat)
        ).filter(
            PenempatanPKL.id.in_(clean_ids),
            PenempatanPKL.status == 'Menunggu'
        ).all()

        if not targets:
            return jsonify({"success": False, "message": "Tidak ada pengajuan berstatus Menunggu yang ditemukan."}), 404

        processed = 0
        for p in targets:
            if action == 'approve':
                # Tutup penempatan aktif lama siswa bila ada agar tidak ganda
                prev_active = PenempatanPKL.query.filter(
                    PenempatanPKL.siswa_id == p.siswa_id,
                    PenempatanPKL.status == 'Aktif',
                    PenempatanPKL.id != p.id
                ).all()
                for pa in prev_active:
                    pa.status = 'Pindah'
                p.status = 'Aktif'
                p.alasan_penolakan = None
                p.disetujui_oleh = actor
            else:
                p.status = 'Ditolak'
                p.alasan_penolakan = alasan
                p.disetujui_oleh = actor
            processed += 1

        db.session.commit()
        notify_data_changed("pkl")

        # Kirim Web Push Notification ke siswa terkait hasil persetujuan penempatan PKL
        try:
            from utils.push_service import send_push_to_user
            for p in targets:
                comp_name = p.tempat.nama_perusahaan if p.tempat else "tempat PKL"
                if action == 'approve':
                    send_push_to_user(
                        user_id=p.siswa_id,
                        role='siswa',
                        title="Penempatan PKL Disetujui",
                        body=f"Pengajuan PKL Anda di {comp_name} telah disetujui Administrator. Anda kini dapat mengisi presensi & logbook PKL.",
                        url="/pkl",
                        tag="pkl-approval",
                    )
                else:
                    send_push_to_user(
                        user_id=p.siswa_id,
                        role='siswa',
                        title="Pengajuan PKL Ditolak",
                        body=f"Pengajuan PKL di {comp_name} ditolak: {alasan}",
                        url="/pkl",
                        tag="pkl-approval",
                    )
        except Exception as push_err:
            current_app.logger.warning(f"Push notification skipped for PKL approval: {push_err}")

        record_audit_log(
            user_id=current_u.get('user_id'),
            role=role,
            user_name=actor,
            action='APPROVE_PENGAJUAN_PKL' if action == 'approve' else 'REJECT_PENGAJUAN_PKL',
            target_type='PenempatanPKL',
            keterangan=f"{'Menyetujui' if action == 'approve' else 'Menolak'} {processed} pengajuan PKL siswa Kelas XII"
        )

        msg = (
            f"{processed} pengajuan penempatan PKL berhasil disetujui dan diaktifkan."
            if action == 'approve'
            else f"{processed} pengajuan penempatan PKL telah ditolak."
        )
        return jsonify({"success": True, "message": msg, "processed": processed})
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@pkl_bp.route('/api/pkl/penempatan/bulk-update', methods=['POST'])
@token_required
@role_required(['admin'])
def bulk_update_penempatan_pkl():
    """
    Aksi massal untuk mengelola banyak penempatan PKL sekaligus:
    - finish: menandai seluruh penempatan terpilih menjadi 'Selesai'
    - extend: mengubah tanggal_selesai secara serentak
    - activate: mengaktifkan kembali penempatan terpilih
    - cancel: membatalkan penempatan terpilih
    """
    data = request.json or {}
    ids = data.get('ids') or []
    action = str(data.get('action') or '').strip().lower()
    tgl_selesai_new = _parse_flexible_date(data.get('tanggal_selesai'))

    if not isinstance(ids, list) or len(ids) == 0:
        return jsonify({"success": False, "message": "Pilih minimal satu data penempatan PKL."}), 400
    if action not in ('finish', 'extend', 'activate', 'cancel'):
        return jsonify({"success": False, "message": "Aksi massal tidak valid."}), 400
    if action == 'extend' and not tgl_selesai_new:
        return jsonify({"success": False, "message": "Tanggal selesai baru wajib diisi (YYYY-MM-DD)."}), 400

    current_u = getattr(request, 'current_user', {}) or {}
    actor = str(current_u.get('nama') or current_u.get('identifier') or 'Administrator')

    try:
        clean_ids = [int(x) for x in ids if str(x).isdigit()]
        rows = PenempatanPKL.query.filter(PenempatanPKL.id.in_(clean_ids)).all()
        if not rows:
            return jsonify({"success": False, "message": "Data penempatan PKL tidak ditemukan."}), 404

        updated = 0
        for p in rows:
            if action == 'finish':
                p.status = 'Selesai'
                updated += 1
            elif action == 'cancel':
                p.status = 'Dibatalkan'
                updated += 1
            elif action == 'activate':
                p.status = 'Aktif'
                updated += 1
            elif action == 'extend':
                if p.tanggal_mulai and tgl_selesai_new < p.tanggal_mulai:
                    continue
                p.tanggal_selesai = tgl_selesai_new
                updated += 1

        db.session.commit()
        notify_data_changed("pkl")
        record_audit_log(
            user_id=current_u.get('user_id'),
            role='admin',
            user_name=actor,
            action='BULK_UPDATE_PENEMPATAN_PKL',
            target_type='PenempatanPKL',
            keterangan=f"Aksi massal '{action}' pada {updated} penempatan PKL"
        )

        label_map = {
            'finish': f"{updated} penempatan PKL ditandai Selesai.",
            'extend': f"Tanggal selesai {updated} penempatan PKL diperbarui menjadi {tgl_selesai_new.strftime('%Y-%m-%d')}.",
            'activate': f"{updated} penempatan PKL diaktifkan kembali.",
            'cancel': f"{updated} penempatan PKL dibatalkan.",
        }
        return jsonify({"success": True, "message": label_map[action], "updated": updated})
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@pkl_bp.route('/api/pkl/penempatan/import', methods=['POST'])
@token_required
@role_required(['admin'])
def import_penempatan_pkl_bulk():
    """
    Impor massal penempatan PKL Kelas XII dari hasil parsing Excel/CSV.
    Mendukung dry_run=True untuk validasi pratinjau sebelum disimpan ke database,
    serta otomatis membuat mitra TempatPKL baru jika perusahaan belum ada di direktori.
    """
    data = request.json or {}
    rows = data.get('rows')
    dry_run = bool(data.get('dry_run', False))
    if not isinstance(rows, list) or len(rows) == 0:
        return jsonify({"success": False, "message": "Daftar baris impor kosong."}), 400
    if len(rows) > 1000:
        return jsonify({"success": False, "message": "Maksimal 1.000 baris per sekali impor."}), 400

    cfg = PengaturanJadwal.query.first()
    default_ta = str(data.get('tahun_ajaran') or (cfg.tahun_ajaran if cfg and cfg.tahun_ajaran else '2026/2027')).strip()
    current_u = getattr(request, 'current_user', {}) or {}
    actor = str(current_u.get('nama') or current_u.get('identifier') or 'Administrator')

    # Muat lookup siswa aktif & tempat PKL sekali saja (hemat query DB)
    all_students = Siswa.query.filter(
        (Siswa.is_deleted == False) | (Siswa.is_deleted == None)
    ).all()
    siswa_by_nis = {str(s.nis or '').strip(): s for s in all_students if s.nis}

    all_tempat = TempatPKL.query.all()
    tempat_by_name = {
        " ".join(str(t.nama_perusahaan or '').strip().split()).lower(): t
        for t in all_tempat
    }

    preview_rows = []
    valid_entries = []
    new_company_keys = {}  # lower_name -> metadata dict
    seen_nis_in_file = set()

    for idx, raw in enumerate(rows, start=1):
        if not isinstance(raw, dict):
            continue
        nis = str(raw.get('nis') or '').strip()
        # Bersihkan akhiran ".0" jika NIS terbaca sebagai angka float dari Excel
        if nis.endswith('.0') and nis[:-2].isdigit():
            nis = nis[:-2]
        nama_perusahaan = " ".join(str(raw.get('nama_perusahaan') or '').strip().split())
        bidang_usaha = str(raw.get('bidang_usaha') or '').strip() or None
        kota = str(raw.get('kota') or '').strip() or None
        alamat = str(raw.get('alamat') or '').strip() or None
        kontak_pic = str(raw.get('kontak_pic') or '').strip() or None
        tgl_mulai = _parse_flexible_date(raw.get('tanggal_mulai'))
        tgl_selesai = _parse_flexible_date(raw.get('tanggal_selesai'))
        pembimbing_sekolah = str(raw.get('pembimbing_sekolah') or '').strip() or None
        pembimbing_dudi = str(raw.get('pembimbing_dudi') or '').strip() or None
        catatan = str(raw.get('catatan') or '').strip() or None
        ta = str(raw.get('tahun_ajaran') or default_ta).strip() or default_ta

        errs = []
        siswa = siswa_by_nis.get(nis)
        if not nis:
            errs.append("NIS kosong")
        elif not siswa:
            errs.append(f"NIS '{nis}' tidak ditemukan")
        else:
            if (siswa.status or 'Aktif') == 'Alumni':
                errs.append("Siswa berstatus Alumni")
            elif not str(siswa.kelas or '').strip().upper().startswith('XII'):
                errs.append(f"Kelas {siswa.kelas} bukan tingkat XII")
            if nis in seen_nis_in_file:
                errs.append("NIS duplikat di dalam file")

        if len(nama_perusahaan) < 2:
            errs.append("Nama perusahaan kosong")
        if not tgl_mulai or not tgl_selesai:
            errs.append("Tanggal mulai/selesai tidak valid")
        elif tgl_selesai < tgl_mulai:
            errs.append("Tanggal selesai < tanggal mulai")

        comp_key = nama_perusahaan.lower()
        is_new_company = bool(comp_key and comp_key not in tempat_by_name)

        if errs:
            preview_rows.append({
                "row_number": idx,
                "valid": False,
                "nis": nis,
                "nama_siswa": siswa.nama if siswa else "-",
                "kelas": siswa.kelas if siswa else "-",
                "nama_perusahaan": nama_perusahaan or "-",
                "kota": kota or "",
                "tanggal_mulai": tgl_mulai.strftime("%Y-%m-%d") if tgl_mulai else str(raw.get('tanggal_mulai') or ''),
                "tanggal_selesai": tgl_selesai.strftime("%Y-%m-%d") if tgl_selesai else str(raw.get('tanggal_selesai') or ''),
                "is_new_company": False,
                "error": "; ".join(errs),
            })
            continue

        seen_nis_in_file.add(nis)
        jurusan_siswa = _extract_jurusan_from_kelas(siswa.kelas)
        if is_new_company:
            if comp_key not in new_company_keys:
                new_company_keys[comp_key] = {
                    "nama_perusahaan": nama_perusahaan,
                    "bidang_usaha": bidang_usaha,
                    "alamat": alamat,
                    "kota": kota,
                    "kontak_pic": kontak_pic,
                    "jurusan_set": {jurusan_siswa} if jurusan_siswa else set(),
                }
            else:
                meta = new_company_keys[comp_key]
                if jurusan_siswa:
                    meta["jurusan_set"].add(jurusan_siswa)
                if not meta["alamat"] and alamat:
                    meta["alamat"] = alamat
                if not meta["kota"] and kota:
                    meta["kota"] = kota
                if not meta["bidang_usaha"] and bidang_usaha:
                    meta["bidang_usaha"] = bidang_usaha

        preview_rows.append({
            "row_number": idx,
            "valid": True,
            "nis": nis,
            "nama_siswa": siswa.nama,
            "kelas": siswa.kelas,
            "nama_perusahaan": nama_perusahaan,
            "kota": kota or (tempat_by_name[comp_key].kota if comp_key in tempat_by_name else ""),
            "tanggal_mulai": tgl_mulai.strftime("%Y-%m-%d"),
            "tanggal_selesai": tgl_selesai.strftime("%Y-%m-%d"),
            "is_new_company": is_new_company,
            "error": "",
        })
        valid_entries.append({
            "siswa": siswa,
            "comp_key": comp_key,
            "tahun_ajaran": ta,
            "tanggal_mulai": tgl_mulai,
            "tanggal_selesai": tgl_selesai,
            "pembimbing_sekolah": pembimbing_sekolah,
            "pembimbing_dudi": pembimbing_dudi,
            "catatan": catatan,
        })

    valid_count = len(valid_entries)
    error_count = len(preview_rows) - valid_count

    if dry_run:
        return jsonify({
            "success": True,
            "dry_run": True,
            "total_rows": len(preview_rows),
            "valid_count": valid_count,
            "error_count": error_count,
            "new_companies_count": len(new_company_keys),
            "new_companies": [v["nama_perusahaan"] for v in new_company_keys.values()],
            "preview_rows": preview_rows,
        })

    if valid_count == 0:
        return jsonify({
            "success": False,
            "message": "Tidak ada baris valid untuk diimpor. Periksa kembali NIS dan format tanggal pada file Excel Anda.",
            "preview_rows": preview_rows,
        }), 400

    try:
        # 1. Buat seluruh mitra perusahaan baru terlebih dahulu
        created_companies = 0
        for comp_key, meta in new_company_keys.items():
            jurusan_str = ", ".join(sorted(meta["jurusan_set"])) if meta["jurusan_set"] else None
            t_new = TempatPKL(
                nama_perusahaan=meta["nama_perusahaan"],
                bidang_usaha=meta["bidang_usaha"],
                jurusan_terkait=jurusan_str,
                alamat=meta["alamat"],
                kota=meta["kota"],
                kontak_pic=meta["kontak_pic"],
                is_active=True,
                created_by=f"{actor} (Impor Excel)",
            )
            db.session.add(t_new)
            db.session.flush()
            tempat_by_name[comp_key] = t_new
            created_companies += 1

        # 2. Tutup penempatan aktif/menunggu sebelumnya & simpan penempatan baru
        target_siswa_ids = [e["siswa"].id for e in valid_entries]
        existing_open = PenempatanPKL.query.filter(
            PenempatanPKL.siswa_id.in_(target_siswa_ids),
            PenempatanPKL.status.in_(['Aktif', 'Menunggu'])
        ).all()
        for prev in existing_open:
            prev.status = 'Pindah' if prev.status == 'Aktif' else 'Dibatalkan'

        for e in valid_entries:
            siswa = e["siswa"]
            tempat = tempat_by_name[e["comp_key"]]
            if not tempat.is_active:
                tempat.is_active = True
            p = PenempatanPKL(
                siswa_id=siswa.id,
                tempat_pkl_id=tempat.id,
                tahun_ajaran=e["tahun_ajaran"],
                kelas_saat_pkl=siswa.kelas,
                tanggal_mulai=e["tanggal_mulai"],
                tanggal_selesai=e["tanggal_selesai"],
                pembimbing_sekolah=e["pembimbing_sekolah"],
                pembimbing_dudi=e["pembimbing_dudi"],
                status='Aktif',
                catatan=e["catatan"],
                disetujui_oleh=actor,
                created_by=f"{actor} (Impor Excel)",
            )
            db.session.add(p)

        db.session.commit()
        notify_data_changed("pkl")
        record_audit_log(
            user_id=current_u.get('user_id'),
            role='admin',
            user_name=actor,
            action='IMPORT_PENEMPATAN_PKL_EXCEL',
            target_type='PenempatanPKL',
            keterangan=f"Impor Excel PKL: {valid_count} siswa ditempatkan, {created_companies} mitra DUDI baru dibuat"
        )

        msg = f"Berhasil mengimpor {valid_count} penempatan PKL"
        if created_companies > 0:
            msg += f" & menambahkan {created_companies} mitra DUDI baru"
        if error_count > 0:
            msg += f" ({error_count} baris bermasalah dilewati)"
        msg += "."

        return jsonify({
            "success": True,
            "message": msg,
            "created_placements": valid_count,
            "created_companies": created_companies,
            "skipped_count": error_count,
        }), 201
    except Exception as e:
        db.session.rollback()
        current_app.logger.error(f"Error importing PKL bulk: {e}", exc_info=True)
        return api_internal_error(e, "Gagal mengimpor data PKL. Silakan coba lagi.")


@pkl_bp.route('/api/pkl/logbook', methods=['GET'])
@token_required
@role_required(['admin', 'piket'])
def list_logbook_pkl():
    """
    Pantauan Presensi & Logbook Harian PKL (dapat diakses Admin maupun Guru Piket).
    """
    tanggal_param = str(request.args.get('tanggal') or '').strip()
    kelas_filter = str(request.args.get('kelas') or '').strip()
    tempat_id = request.args.get('tempat_pkl_id')
    search = str(request.args.get('search') or '').strip().lower()

    target_date = None
    if tanggal_param and tanggal_param.upper() != 'ALL':
        try:
            target_date = datetime.strptime(tanggal_param, "%Y-%m-%d").date()
        except ValueError:
            target_date = today_wib()
    elif not tanggal_param:
        target_date = today_wib()

    q = LogbookPKL.query.options(
        joinedload(LogbookPKL.siswa),
        joinedload(LogbookPKL.penempatan).joinedload(PenempatanPKL.tempat)
    )
    if target_date is not None:
        q = q.filter(LogbookPKL.tanggal == target_date)

    rows = q.order_by(LogbookPKL.tanggal.desc(), LogbookPKL.waktu_absen.desc()).limit(300).all()

    items = []
    submitted_siswa_ids = set()
    for lg in rows:
        d = lg.to_dict()
        if kelas_filter and kelas_filter != 'ALL' and d['kelas'] != kelas_filter:
            continue
        if tempat_id and str(tempat_id).isdigit() and (not lg.penempatan or lg.penempatan.tempat_pkl_id != int(tempat_id)):
            continue
        if search:
            hay = f"{d['nama_siswa']} {d['nis']} {d['kelas']} {d['nama_perusahaan']} {d['kegiatan']}".lower()
            if search not in hay:
                continue
        submitted_siswa_ids.add(lg.siswa_id)
        items.append(d)

    # Ringkasan siswa PKL aktif yang belum absen/isi logbook pada tanggal terpilih
    belum_list = []
    total_aktif_pkl = 0
    if target_date is not None:
        active_placements = PenempatanPKL.query.options(
            joinedload(PenempatanPKL.siswa),
            joinedload(PenempatanPKL.tempat)
        ).filter(
            PenempatanPKL.status == 'Aktif',
            PenempatanPKL.tanggal_mulai <= target_date,
            PenempatanPKL.tanggal_selesai >= target_date
        ).all()

        all_submitted_on_date = {
            r[0] for r in db.session.query(LogbookPKL.siswa_id).filter(LogbookPKL.tanggal == target_date).all()
        }
        for p in active_placements:
            if not p.siswa or getattr(p.siswa, 'is_deleted', False):
                continue
            kls = p.kelas_saat_pkl or p.siswa.kelas
            if kelas_filter and kelas_filter != 'ALL' and kls != kelas_filter:
                continue
            if tempat_id and str(tempat_id).isdigit() and p.tempat_pkl_id != int(tempat_id):
                continue
            total_aktif_pkl += 1
            if p.siswa_id not in all_submitted_on_date:
                belum_list.append({
                    "siswa_id": p.siswa_id,
                    "nis": p.siswa.nis,
                    "nama_siswa": p.siswa.nama,
                    "kelas": kls,
                    "nama_perusahaan": p.tempat.nama_perusahaan if p.tempat else "-",
                    "kota_perusahaan": p.tempat.kota if p.tempat else "",
                })

    tepat_count = sum(1 for x in items if 'Tepat Waktu' in (x.get('status_kehadiran') or ''))
    telat_count = sum(1 for x in items if 'Terlambat' in (x.get('status_kehadiran') or ''))

    return jsonify({
        "success": True,
        "tanggal": target_date.strftime("%Y-%m-%d") if target_date else "ALL",
        "summary": {
            "total_aktif_pkl": total_aktif_pkl,
            "sudah_isi": len(items),
            "belum_isi": len(belum_list),
            "tepat_waktu": tepat_count,
            "terlambat": telat_count,
        },
        "data": items,
        "belum_absen": belum_list,
    })


@pkl_bp.route('/api/pkl/logbook/<int:id>/catatan', methods=['PATCH'])
@token_required
@role_required(['admin', 'piket'])
def update_catatan_logbook_pkl(id):
    lg = LogbookPKL.query.get(id)
    if not lg:
        return jsonify({"success": False, "message": "Logbook PKL tidak ditemukan."}), 404

    data = request.json or {}
    catatan = str(data.get('catatan_pembimbing') or '').strip()
    if len(catatan) > 500:
        return jsonify({"success": False, "message": "Catatan pembimbing maksimal 500 karakter."}), 400

    try:
        lg.catatan_pembimbing = catatan or None
        db.session.commit()
        notify_data_changed("pkl")
        return jsonify({
            "success": True,
            "message": "Catatan pembimbing berhasil disimpan.",
            "data": lg.to_dict()
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)
