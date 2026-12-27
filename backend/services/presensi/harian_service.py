"""Business logic for daily attendance status and biometric verification."""

import time as time_module
from datetime import datetime, time, timedelta
from flask import request, jsonify, current_app
from sqlalchemy.exc import IntegrityError

from config import SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE, MAX_RADIUS_SEKOLAH, SEKOLAH_POLYGON
from models import db, Siswa, AbsensiHarian
from face_utils import verify_face
from utils.helpers import (
    calculate_distance_meters,
    is_point_in_polygon,
    verify_anti_fake_gps,
    check_status_kehadiran,
    is_presensi_open,
    is_kelas_pjj,
    get_flattened_known_faces,
    get_student_decrypted_encodings,
    get_holiday_status,
    get_active_schedule,
    get_cached_school_context,
    now_wib,
)
from routes.pelanggaran_routes import catat_pelanggaran_terlambat
from routes.biometrik_routes import verify_liveness_token
from utils.audit_trail import record_audit_log
from utils.realtime_bus import notify_data_changed
from utils.response_utils import api_internal_error

from services.presensi.tickets import (
    DISAMBIG_DIGITS,
    _mode,
    _gate,
    _to_float,
    _check_definitely_outside_school,
    _resolve_disambig,
    _ambiguity_response,
    _twin_pool,
    get_twin_groups,
)


def handle_get_status_today():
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
            "data": None,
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
            "data": None,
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
        AbsensiHarian.waktu <= today_end,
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
                "status": absen_today.status,
            },
        })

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
        "data": None,
    })


def _check_harian_geofence(
    *,
    data,
    expected_siswa_id,
    is_admin_or_piket,
    is_pjj_user,
    latitude,
    longitude,
    accuracy,
    is_mock,
    now_dt,
):
    """Validasi kewajiban koordinat, Anti-Fake GPS, dan poligon/radius SMKN 21. Mengembalikan error response atau None."""
    if expected_siswa_id or not is_admin_or_piket:
        if latitude is None or longitude is None:
            return jsonify({
                "success": False,
                "message": "Presensi ditolak! Akses lokasi wajib diaktifkan untuk mencatat titik lokasi presensi Anda",
            }), 403

    # Validasi Geofence (Poligon Lahan Pagar SMKN 21 + Toleransi Radius Cadangan 50m)
    # Bypass batasan jika siswa berstatus PJJ (Belajar dari Rumah / PKL)
    if not is_pjj_user and latitude is not None and longitude is not None:
        # Jika posisi jelas jauh di luar sekolah bahkan setelah memperhitungkan margin akurasi GPS,
        # langsung laporkan status luar wilayah sekolah (bukan "sinyal lemah dekat gerbang").
        far_outside_dist = _check_definitely_outside_school(latitude, longitude, accuracy, is_mock=is_mock)
        if far_outside_dist is not None:
            return jsonify({
                "success": False,
                "message": f"Presensi ditolak! Posisi Anda terdeteksi di luar area lingkungan resmi SMKN 21 Jakarta (jarak ~{far_outside_dist}m dari titik pusat sekolah). Pastikan Anda berada di dalam lingkungan sekolah",
            }), 403

        gps_samples = data.get('gps_samples')
        is_valid_gps, gps_msg = verify_anti_fake_gps(
            siswa_id=expected_siswa_id,
            latitude=latitude,
            longitude=longitude,
            accuracy=accuracy,
            is_mock=is_mock,
            gps_samples=gps_samples,
            now_dt=now_dt,
            is_kiosk=is_admin_or_piket,
        )
        if not is_valid_gps:
            return jsonify({
                "success": False,
                "message": f"Presensi ditolak! {gps_msg}",
            }), 403

        in_polygon = is_point_in_polygon(latitude, longitude, SEKOLAH_POLYGON)
        dist = calculate_distance_meters(latitude, longitude, SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE)
        is_valid_loc = in_polygon or (dist is not None and dist <= MAX_RADIUS_SEKOLAH)
        if not is_valid_loc:
            return jsonify({
                "success": False,
                "message": f"Presensi ditolak! Posisi Anda terdeteksi di luar area lingkungan resmi SMKN 21 Jakarta (jarak ~{dist}m dari titik pusat sekolah). Pastikan Anda berada di dalam lingkungan sekolah",
            }), 403

    return None


def _detect_proxy_device(device_id, siswa, now_dt):
    """Deteksi titip absen / 1 HP bergantian dalam jendela 10 menit terakhir."""
    if not device_id:
        return False, None

    ten_mins_ago = now_dt - timedelta(minutes=10)
    prev_proxy = AbsensiHarian.query.filter(
        AbsensiHarian.device_id == device_id,
        AbsensiHarian.siswa_id != siswa.id,
        AbsensiHarian.waktu >= ten_mins_ago,
    ).order_by(AbsensiHarian.waktu.desc()).first()

    if not prev_proxy:
        return False, None

    delta_sec = int((now_dt - prev_proxy.waktu).total_seconds())
    proxy_note = f"Peringatan: 1 HP terdeteksi bergantian dengan {prev_proxy.nis} ({prev_proxy.nama}) selang {delta_sec} detik lalu."
    record_audit_log(
        user_id=siswa.id,
        role='siswa',
        user_name=f"{siswa.nama} ({siswa.nis})",
        action='FLAG_PROXY_DEVICE',
        target_type='AbsensiHarian',
        target_id=str(device_id),
        keterangan=f"Terdeteksi titip absen / 1 HP bergantian: {proxy_note}",
        auto_commit=False,
    )
    return True, proxy_note


def _send_harian_push_nonblocking(siswa, status, now_dt):
    """Kirim Web Push Notification ke siswa secara non-blocking setelah commit."""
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
            tag="presensi-harian",
        )
    except Exception as push_err:
        current_app.logger.warning(f"Push notification skipped: {push_err}")


def handle_verify_harian():
    data = request.json or {}
    image_data = data.get('image')
    latitude = data.get('latitude')
    longitude = data.get('longitude')
    accuracy = data.get('accuracy')
    is_mock = data.get('is_mock', False)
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
                        "message": f"Jam di perangkat Anda selisih {int(drift_sec)} detik dari waktu server. Aktifkan pengaturan waktu otomatis di HP lalu coba lagi.",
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
                "message": f"Presensi ditolak: Akun Anda ({target_siswa.nama}) belum terdaftar biometrik wajah resmi. Perekaman biometrik wajah wajib dilakukan melalui Administrator / Tata Usaha Sekolah terlebih dahulu.",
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
            "message": f"Presensi harian ditolak! {h_status['message']}",
        }), 400

    # Validasi Jam Operasional: Presensi baru dibuka sesuai jadwal aktif
    if not is_presensi_open(now_dt):
        active_sched = get_active_schedule(now_dt)
        jam_buka_s = active_sched['jam_buka'].strftime('%H:%M')
        jam_batas_s = active_sched['jam_batas'].strftime('%H:%M')
        return jsonify({
            "success": False,
            "message": f"Presensi harian belum dibuka! Presensi kehadiran SMKN 21 dibuka mulai pukul {jam_buka_s} WIB ({jam_buka_s} - {jam_batas_s} WIB Tepat Waktu, lewat {jam_batas_s} WIB Terlambat). Jam saat ini: {now_dt.strftime('%H:%M:%S')} WIB.",
        }), 400

    # Validasi Anti-Fake GPS: Tolak jika terindikasi mock location
    if is_mock:
        return jsonify({
            "success": False,
            "message": "Presensi ditolak! Terdeteksi lokasi palsu. Gunakan Lokasi asli Anda",
        }), 403
    # Catatan: ambang akurasi minimum (emulator) dinilai oleh verify_anti_fake_gps agar konsisten dengan kebijakan
    # jaringan/Wi-Fi (akurasi jaringan yang rendah bukan bukti Fake GPS). Di sini hanya nilai mustahil yang ditolak.
    _acc = _to_float(accuracy)
    if _acc is not None and _acc <= 0:
        return jsonify({
            "success": False,
            "message": f"Presensi ditolak! Akurasi GPS ({accuracy}m) terindikasi emulator/Fake GPS.",
        }), 403

    # Periksa target siswa dan status PJJ jika presensi mandiri
    if target_siswa:
        is_pjj_user, _ = is_kelas_pjj(target_siswa.kelas, now_dt)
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
                    "message": f"Presensi ditolak! {token_msg} Lakukan pemindaian wajah dan kedipan mata langsung di kamera aplikasi",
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

    # Validasi Geofence & Anti-Fake GPS
    is_admin_or_piket = user_role in ['admin', 'piket']
    geo_err = _check_harian_geofence(
        data=data,
        expected_siswa_id=expected_siswa_id,
        is_admin_or_piket=is_admin_or_piket,
        is_pjj_user=is_pjj_user,
        latitude=latitude,
        longitude=longitude,
        accuracy=accuracy,
        is_mock=is_mock,
        now_dt=now_dt,
    )
    if geo_err:
        return geo_err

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
            AbsensiHarian.waktu <= today_end,
        ).first()

        if sudah_absen:
            return jsonify({
                "success": False,
                "already_attended": True,
                "waktu": sudah_absen.waktu.strftime('%H:%M:%S'),
                "status": sudah_absen.status,
                "message": f"Presensi ditolak! Anda ({target_siswa.nama}) sudah melakukan presensi hari ini pada pukul {sudah_absen.waktu.strftime('%H:%M:%S')} WIB ({sudah_absen.status})",
            }), 400

        # Ambil sampel biometrik wajah khusus siswa ini dari cache RAM terdekripsi (<0.01ms)
        encodings, is_medical_exempt = get_student_decrypted_encodings(expected_siswa_id)
        if (encodings is None or len(encodings) == 0) and not is_medical_exempt:
            return jsonify({
                "success": False,
                "message": f"Presensi ditolak: Akun Anda ({target_siswa.nama}) belum terdaftar biometrik wajah resmi. Perekaman biometrik wajah wajib dilakukan melalui Administrator / Tata Usaha Sekolah terlebih dahulu.",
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
        "medical_exemption_alasan": target_siswa.medical_exemption_alasan,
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
                image_data,
                encodings,
                siswa_ids,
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
                    "message": f"Wajah yang terdeteksi tidak cocok dengan akun Anda ({nama_target})! Presensi harian wajib dilakukan oleh pemilik akun sendiri.",
                }), 400

            # Mode Kiosk: Disambiguasi Siswa Kembar (Twin Disambiguation)
            if not expected_siswa_id and not ticket_ctx and (getattr(siswa, 'is_twin', False) or getattr(siswa, 'twin_group_id', None)):
                nis_pin = "".join(ch for ch in str(data.get('nis_pin') or data.get('nis_suffix') or '').strip() if ch.isdigit())
                if len(nis_pin) < DISAMBIG_DIGITS:
                    return jsonify({
                        "success": False,
                        "needs_disambiguation": True,
                        "digits": DISAMBIG_DIGITS,
                        "message": f"Terdeteksi profil siswa kembar. Masukkan minimal {DISAMBIG_DIGITS} digit terakhir NIS untuk konfirmasi identitas.",
                    }), 409

                # Cocokkan PIN (>= 3 digit) ke siswa saat ini atau saudara kembarnya di grup yang sama
                if not (siswa.nis.endswith(nis_pin) or siswa.nis == nis_pin):
                    co_twins = Siswa.query.filter(
                        Siswa.twin_group_id == siswa.twin_group_id,
                        Siswa.id != siswa.id,
                        (Siswa.is_deleted == False) | (Siswa.is_deleted == None),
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
                            "message": "Digit NIS tidak cocok dengan profil siswa kembar yang terdaftar. Silakan periksa kembali NIS Anda.",
                        }), 400

            # Cek apakah siswa sudah presensi hari ini (Hanya untuk Kiosk mode; Mandiri sudah diverifikasi di awal)
            if not expected_siswa_id:
                sudah_absen = AbsensiHarian.query.filter(
                    AbsensiHarian.siswa_id == siswa_id,
                    AbsensiHarian.waktu >= today_start,
                    AbsensiHarian.waktu <= today_end,
                ).first()

                if sudah_absen:
                    return jsonify({
                        "success": False,
                        "already_attended": True,
                        "siswa": {
                            "id": siswa.id,
                            "nama": siswa.nama,
                            "nis": siswa.nis,
                            "kelas": siswa.kelas,
                        },
                        "waktu": sudah_absen.waktu.strftime('%H:%M:%S'),
                        "status": sudah_absen.status,
                        "message": f"{siswa.nama} ({siswa.kelas}) sudah tercatat presensi hari ini pada pukul {sudah_absen.waktu.strftime('%H:%M:%S')} WIB ({sudah_absen.status}). Presensi harian hanya diizinkan 1 kali per hari.",
                    }), 400

            # Deteksi Titip Absen / 1 HP Bergantian (Proxy Detection & Hardware Binding)
            is_flagged_proxy, proxy_note = _detect_proxy_device(device_id, siswa, now_dt)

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
                semester=curr_sem,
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
                    alasan=f"Masuk pukul {now_dt.strftime('%H:%M')} WIB (batas {jam_batas_s} WIB)",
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
                    "status_harian": "Sudah Absen",
                }), 409

            notify_data_changed("presensi")

            # Kirim Web Push Notification ke Siswa (PWA background notification)
            _send_harian_push_nonblocking(siswa, status, now_dt)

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
                    "kelas": siswa.kelas,
                },
                "status": status,
                "waktu": now_dt.strftime("%H:%M:%S"),
                "message": pesan_sukses,
            })

        if expected_siswa_id:
            nama_target = target_siswa_info["nama"] if target_siswa_info else "Siswa"
            return jsonify({
                "success": False,
                "message": f"Wajah tidak cocok dengan akun Anda ({nama_target}). Pastikan wajah menghadap lurus ke kamera dengan pencahayaan yang cukup.",
            }), 400
        return jsonify(result), 400
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)
