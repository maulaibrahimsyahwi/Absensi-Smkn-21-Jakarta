"""Business logic for library attendance verification, guestbook, and digital signatures."""

import base64
import os
from datetime import timedelta
from flask import request, jsonify, current_app

from config import SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE, MAX_RADIUS_SEKOLAH, SEKOLAH_POLYGON
from models import db, Siswa, AbsensiPerpustakaan
from face_utils import verify_face
from utils.helpers import (
    calculate_distance_meters,
    is_point_in_polygon,
    verify_anti_fake_gps,
    get_flattened_known_faces,
    get_student_decrypted_encodings,
    get_holiday_status,
    now_wib,
)
from routes.biometrik_routes import verify_liveness_token
from utils.audit_trail import record_audit_log
from utils.crypto_utils import encrypt_field
from utils.realtime_bus import notify_data_changed
from utils.response_utils import api_internal_error

from services.presensi.tickets import (
    PERPUS_CONFIRM_TTL_S,
    _mode,
    _gate,
    _to_float,
    _check_definitely_outside_school,
    _resolve_disambig,
    _create_perpus_confirm_ticket,
    _consume_perpus_confirm_ticket,
    _build_perpus_siswa_payload,
    _ambiguity_response,
    _twin_pool,
    get_twin_groups,
)


def handle_verify_perpus():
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
            "message": "Akun siswa tidak dapat melakukan presensi perpustakaan mandiri. Silakan lakukan scan wajah pada perangkat Kiosk Perpustakaan.",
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
            "message": f"Presensi perpustakaan ditolak! {h_status['message']}",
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
                AbsensiPerpustakaan.waktu >= cooldown_cutoff,
            ).first()
            if duplicate_visit:
                return jsonify({
                    "success": True,
                    "already_recorded": True,
                    "siswa": siswa_payload,
                    "keperluan": duplicate_visit.keperluan,
                    "waktu": duplicate_visit.waktu.strftime('%H:%M WIB'),
                    "message": f"Kunjungan {siswa.nama} ({siswa.kelas}) sudah tercatat baru saja ({duplicate_visit.waktu.strftime('%H:%M WIB')}).",
                })

            kunjungan = AbsensiPerpustakaan(
                siswa_id=siswa.id,
                tipe_pengunjung='anggota',
                kelas=siswa.kelas,
                tanda_tangan_tamu=siswa.tanda_tangan if siswa.tanda_tangan else None,
                keperluan=keperluan,
            )
            db.session.add(kunjungan)
            db.session.commit()
            notify_data_changed("presensi")

            return jsonify({
                "success": True,
                "siswa": siswa_payload,
                "keperluan": keperluan,
                "waktu": now_dt.strftime('%H:%M:%S WIB'),
                "message": f"Kunjungan Tercatat: {siswa.nama} ({siswa.kelas}) - {keperluan}",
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
            "message": "Presensi perpustakaan ditolak! Terdeteksi aplikasi lokasi palsu (Fake GPS / Mock Location). Gunakan GPS asli perangkat Anda.",
        }), 403
    _acc = _to_float(accuracy)
    if _acc is not None and _acc <= 0:
        return jsonify({
            "success": False,
            "message": f"Presensi perpustakaan ditolak! Akurasi GPS ({accuracy}m) terindikasi emulator/Fake GPS.",
        }), 403

    # Lokasi: siswa (HP sendiri) wajib mengirim koordinat; sebelumnya geofence dilewati bila koordinat dikosongkan.
    # PERPUS_GPS_MODE: enforce | warn (default; pantau klien dulu) | off
    gps_mode = _mode("PERPUS_GPS_MODE", "warn")
    has_gps = latitude is not None and longitude is not None
    if not is_staff:
        _blocked = _gate(
            "perpus_gps_missing", gps_mode, has_gps,
            "Presensi perpustakaan ditolak! Akses lokasi wajib diaktifkan.", user_id,
        )
        if _blocked:
            return _blocked

    if has_gps:
        far_outside_dist = _check_definitely_outside_school(latitude, longitude, accuracy, is_mock=is_mock)
        if far_outside_dist is not None:
            return jsonify({
                "success": False,
                "message": f"Presensi perpustakaan ditolak! Posisi Anda terdeteksi di luar area resmi lingkungan SMKN 21 (jarak ~{far_outside_dist}m dari pusat sekolah).",
            }), 403

        is_valid_gps, gps_msg = verify_anti_fake_gps(
            siswa_id=None if is_staff else user_id,
            latitude=latitude,
            longitude=longitude,
            accuracy=accuracy,
            is_mock=is_mock,
            gps_samples=data.get('gps_samples'),
            now_dt=now_dt,
            is_kiosk=is_staff,
        )
        _blocked = _gate(
            "perpus_anti_fake_gps", gps_mode, is_valid_gps,
            f"Presensi perpustakaan ditolak! {gps_msg}", user_id,
        )
        if _blocked:
            return _blocked

        # Validasi Geofence: Pastikan berada dalam area resmi sekolah (Poligon / Radius 50m)
        in_polygon = is_point_in_polygon(latitude, longitude, SEKOLAH_POLYGON)
        dist = calculate_distance_meters(latitude, longitude, SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE)
        is_valid_loc = in_polygon or (dist is not None and dist <= MAX_RADIUS_SEKOLAH)
        if not is_valid_loc:
            return jsonify({
                "success": False,
                "message": f"Presensi perpustakaan ditolak! Posisi Anda terdeteksi di luar area resmi lingkungan SMKN 21 (jarak ~{dist}m dari pusat sekolah).",
            }), 403

    # Token kedipan: wajib ditegakkan di jalur perpustakaan (AUD-03)
    # PERPUS_LIVENESS_MODE: enforce (default) | warn | off
    if ticket_ctx is None:
        _lm = _mode("PERPUS_LIVENESS_MODE", "enforce")
        if _lm != "off":
            _ok, _msg = verify_liveness_token(
                data.get('liveness_token'), user_id, session_token=current_u.get('session_token', '')
            )
            _blocked = _gate(
                "perpus_liveness", _lm, _ok,
                f"Presensi perpustakaan ditolak! {_msg} Lakukan kedipan mata langsung di kamera.", user_id,
            )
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
                    "message": "Presensi perpustakaan ditolak: Wajah yang terdeteksi tidak sesuai dengan akun siswa yang sedang login.",
                }), 403

            siswa_payload = _build_perpus_siswa_payload(siswa)

            # Cegah spam pencatatan ganda dalam jendela cooldown terakhir
            duplicate_visit = AbsensiPerpustakaan.query.filter(
                AbsensiPerpustakaan.siswa_id == siswa_id,
                AbsensiPerpustakaan.waktu >= cooldown_cutoff,
            ).first()
            if duplicate_visit:
                return jsonify({
                    "success": True,
                    "already_recorded": True,
                    "siswa": siswa_payload,
                    "keperluan": duplicate_visit.keperluan,
                    "waktu": duplicate_visit.waktu.strftime('%H:%M WIB'),
                    "message": f"Kunjungan {siswa.nama} ({siswa.kelas}) sudah tercatat baru saja ({duplicate_visit.waktu.strftime('%H:%M WIB')}).",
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
                    "message": f"Identitas dikenali: {siswa.nama} ({siswa.kelas}). Silakan pilih keperluan kunjungan.",
                })

            kunjungan = AbsensiPerpustakaan(
                siswa_id=siswa_id,
                tipe_pengunjung='anggota',
                kelas=siswa.kelas if siswa else None,
                tanda_tangan_tamu=siswa.tanda_tangan if siswa and siswa.tanda_tangan else None,
                keperluan=keperluan,
            )
            db.session.add(kunjungan)
            db.session.commit()
            notify_data_changed("presensi")

            return jsonify({
                "success": True,
                "siswa": siswa_payload,
                "keperluan": keperluan,
                "waktu": now_dt.strftime('%H:%M:%S WIB'),
                "message": f"Kunjungan Tercatat: {siswa.nama} ({siswa.kelas}) - {keperluan}",
            })
        return jsonify(result), 400
    except Exception as e:
        current_app.logger.error(f"Error in verify_perpus: {e}", exc_info=True)
        db.session.rollback()
        return api_internal_error(e, "Gagal memproses presensi perpustakaan. Silakan coba lagi.")


def _validate_and_sanitize_tamu_signature(tanda_tangan):
    """Validasi header, magic bytes PNG/JPEG, ukuran/dimensi, dan re-encode OpenCV (AUD-09)."""
    if not tanda_tangan or not (
        tanda_tangan.startswith('data:image/png;base64,')
        or tanda_tangan.startswith('data:image/jpeg;base64,')
    ):
        return None, (jsonify({
            "success": False,
            "message": "Tanda tangan digital tamu wajib diisi terlebih dahulu.",
        }), 400)

    try:
        import cv2
        import numpy as np

        b64_part = tanda_tangan.split(',', 1)[1]
        raw_sig = base64.b64decode(b64_part, validate=True)
        if len(raw_sig) < 50 or len(raw_sig) > 512 * 1024:
            return None, (jsonify({
                "success": False,
                "message": "Format tanda tangan tidak valid atau ukuran gambar terlalu besar (maks. 512KB).",
            }), 400)

        # Validasi magic bytes & re-encode via OpenCV untuk membuang payload poliglot/EXIF (AUD-09)
        is_png_sig = raw_sig.startswith(b'\x89PNG\r\n\x1a\n')
        is_jpg_sig = raw_sig.startswith(b'\xff\xd8\xff')
        if not (is_png_sig or is_jpg_sig):
            return None, (jsonify({
                "success": False,
                "message": "Header biner gambar tanda tangan tidak sah (wajib PNG atau JPEG asli).",
            }), 400)

        np_sig = np.frombuffer(raw_sig, np.uint8)
        img_sig = cv2.imdecode(np_sig, cv2.IMREAD_UNCHANGED if is_png_sig else cv2.IMREAD_COLOR)
        if img_sig is None or img_sig.size == 0:
            return None, (jsonify({"success": False, "message": "Gambar tanda tangan rusak atau tidak dapat didekode."}), 400)

        sh, sw = img_sig.shape[:2]
        if sh > 4096 or sw > 4096 or (sh * sw) > 12_000_000:
            return None, (jsonify({"success": False, "message": "Dimensi gambar tanda tangan melebihi batas aman."}), 400)

        enc_ext = '.png' if is_png_sig else '.jpg'
        ok_enc, enc_buf = cv2.imencode(enc_ext, img_sig)
        if not ok_enc:
            return None, (jsonify({"success": False, "message": "Gagal memproses ulang gambar tanda tangan."}), 400)

        mime_type = 'image/png' if is_png_sig else 'image/jpeg'
        sanitized = f"data:{mime_type};base64,{base64.b64encode(enc_buf.tobytes()).decode('ascii')}"
        return sanitized, None
    except Exception:
        return None, (jsonify({
            "success": False,
            "message": "Data gambar tanda tangan tidak valid.",
        }), 400)


def handle_submit_perpus_tamu():
    """
    Mencatat kunjungan Tamu Sekolah (non-anggota SMKN 21) di Perpustakaan tanpa scan wajah.
    Menyimpan identitas dasar, status/asal instansi, tujuan kedatangan, waktu otomatis (WIB saat mengisi),
    serta tanda tangan digital terenkripsi.
    """
    data = request.json or {}
    now_dt = now_wib()

    # Validasi Hari Operasional: konsisten dengan presensi anggota perpustakaan
    h_status = get_holiday_status(now_dt)
    if not h_status["is_school_day"]:
        return jsonify({
            "success": False,
            "is_weekend": h_status["is_weekend"],
            "is_holiday": h_status["is_holiday"],
            "message": f"Buku tamu perpustakaan ditutup! {h_status['message']}",
        }), 400

    nama_tamu = " ".join(str(data.get('nama_tamu') or data.get('nama') or '').strip().split())
    status_instansi = " ".join(str(data.get('status_instansi') or '').strip().split())
    kontak_tamu = " ".join(str(data.get('kontak_tamu') or '').strip().split())
    keperluan = " ".join(str(data.get('keperluan') or data.get('tujuan_kedatangan') or '').strip().split())
    raw_tanda_tangan = str(data.get('tanda_tangan_tamu') or data.get('tanda_tangan') or '').strip()

    if len(nama_tamu) < 2 or len(nama_tamu) > 120:
        return jsonify({
            "success": False,
            "message": "Nama lengkap tamu wajib diisi (minimal 2 karakter, maksimal 120 karakter).",
        }), 400

    if len(status_instansi) < 2 or len(status_instansi) > 150:
        return jsonify({
            "success": False,
            "message": "Status atau asal instansi wajib diisi (minimal 2 karakter, maksimal 150 karakter).",
        }), 400

    if len(kontak_tamu) > 60:
        return jsonify({
            "success": False,
            "message": "Nomor kontak terlalu panjang (maksimal 60 karakter).",
        }), 400

    if len(keperluan) < 3 or len(keperluan) > 200:
        return jsonify({
            "success": False,
            "message": "Tujuan kedatangan wajib diisi (minimal 3 karakter, maksimal 200 karakter).",
        }), 400

    tanda_tangan, sig_err = _validate_and_sanitize_tamu_signature(raw_tanda_tangan)
    if sig_err:
        return sig_err

    # Cegah pengiriman ganda akibat double-tap dalam 2 menit terakhir untuk tamu & tujuan yang identik
    two_mins_ago = now_dt - timedelta(minutes=2)
    dup_tamu = AbsensiPerpustakaan.query.filter(
        AbsensiPerpustakaan.tipe_pengunjung == 'tamu',
        db.func.lower(AbsensiPerpustakaan.nama_tamu) == nama_tamu.lower(),
        db.func.lower(AbsensiPerpustakaan.status_instansi) == status_instansi.lower(),
        AbsensiPerpustakaan.waktu >= two_mins_ago,
    ).first()
    if dup_tamu:
        return jsonify({
            "success": True,
            "already_recorded": True,
            "message": f"Kunjungan tamu {dup_tamu.nama_tamu} ({dup_tamu.status_instansi}) sudah tercatat baru saja ({dup_tamu.waktu.strftime('%H:%M WIB')}).",
            "data": dup_tamu.to_dict(include_signature=False),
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
            keperluan=keperluan,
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
            auto_commit=False,
        )

        db.session.commit()
        notify_data_changed("presensi")

        return jsonify({
            "success": True,
            "message": f"Selamat datang, {nama_tamu}! Kunjungan tamu tercatat pada {now_dt.strftime('%H:%M WIB')}.",
            "data": kunjungan.to_dict(include_signature=False),
        }), 201
    except Exception as e:
        current_app.logger.error(f"Error in submit_perpus_tamu: {e}", exc_info=True)
        db.session.rollback()
        return api_internal_error(e, "Gagal mencatat kunjungan tamu. Silakan coba lagi.")


def handle_get_perpus_signature(visit_id):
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
        "data": visit.to_dict(include_signature=True),
    }), 200
