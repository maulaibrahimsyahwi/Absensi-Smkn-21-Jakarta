from flask import Blueprint, request, jsonify, current_app
from utils.response_utils import api_internal_error
import secrets
from werkzeug.security import generate_password_hash, check_password_hash
from models import db, User, Siswa, AbsensiHarian, AbsensiPerpustakaan, PengajuanIzin, IzinPiket, PengaturanJadwal, AuditLog
from utils.totp_utils import generate_totp_secret, verify_totp, get_totp_uri, get_qr_url
from utils.auth_middleware import generate_token, token_required, role_required, decode_token, invalidate_account_cache
from collections import defaultdict
from datetime import datetime, timedelta, date
import time as time_module
import ipaddress
import json
import math
import urllib.parse
import urllib.request
from config import SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE
from utils.helpers import get_holiday_status, now_wib, calculate_distance_meters
from utils.realtime_bus import notify_data_changed

auth_bp = Blueprint('auth', __name__)

_REVERSE_GEO_CACHE = {}
_IP_GEO_CACHE = {}
_ALLOWED_IP_CHARS = frozenset("0123456789abcdefABCDEF:.")


def _fetch_nominatim_reverse(lat_val: float, lon_val: float, timeout: float = 1.6) -> dict:
    """Reverse-geocode koordinat numerik tervalidasi ke Nominatim HTTPS."""
    if not (math.isfinite(lat_val) and math.isfinite(lon_val)):
        raise ValueError("Koordinat tidak valid.")
    if not (-90.0 <= lat_val <= 90.0 and -180.0 <= lon_val <= 180.0):
        raise ValueError("Koordinat di luar rentang geografis.")
    query = urllib.parse.urlencode({
        "format": "jsonv2",
        "lat": f"{lat_val:.6f}",
        "lon": f"{lon_val:.6f}",
        "zoom": "14",
        "accept-language": "id",
    })
    url = f"https://nominatim.openstreetmap.org/reverse?{query}"
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "SistemPresensiSMKN21Jakarta/1.0"},
    )
    # Host dan skema HTTPS konstan; parameter koordinat sudah divalidasi numerik
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # nosec B310
        return json.loads(resp.read().decode("utf-8", errors="ignore"))


def _fetch_ipwho_geo(ip_obj, timeout: float = 1.4) -> dict:
    """Ambil estimasi lokasi IP publik tervalidasi dari ipwho.is HTTPS."""
    canonical_ip = str(ip_obj)
    if not canonical_ip or len(canonical_ip) > 45 or not all(c in _ALLOWED_IP_CHARS for c in canonical_ip):
        raise ValueError("Alamat IP tidak valid.")
    safe_path = urllib.parse.quote(canonical_ip, safe=".:")
    url = f"https://ipwho.is/{safe_path}"
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "SistemPresensiSMKN21Jakarta/1.0"},
    )
    # Host dan skema HTTPS konstan; IP telah diparse lewat ipaddress.ip_address
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # nosec B310
        return json.loads(resp.read().decode("utf-8", errors="ignore"))


def _resolve_login_location(raw_lat, raw_lon, client_ip: str):
    """
    Menentukan koordinat (latitude, longitude) dan nama lokasi ringkas untuk Riwayat Login.
    Prioritas:
    1. Koordinat GPS / Wi-Fi langsung dari browser perangkat (presisi tinggi + tautan Google Maps akurat).
    2. Fallback GeoIP publik bila IP bukan localhost/LAN dan browser belum mengirim koordinat.
    """
    lat_val = None
    lon_val = None
    if raw_lat is not None and raw_lon is not None and raw_lat != "" and raw_lon != "":
        try:
            _lat = float(raw_lat)
            _lon = float(raw_lon)
            if -90.0 <= _lat <= 90.0 and -180.0 <= _lon <= 180.0:
                lat_val = _lat
                lon_val = _lon
        except (ValueError, TypeError):
            lat_val = None
            lon_val = None

    is_testing = False
    try:
        is_testing = bool(current_app and current_app.config.get("TESTING"))
    except Exception:
        is_testing = False

    # 1. Jalur Koordinat Presisi Perangkat
    if lat_val is not None and lon_val is not None:
        try:
            dist = calculate_distance_meters(lat_val, lon_val, SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE)
            if dist is not None and dist <= 350:
                return lat_val, lon_val, "Area SMKN 21 Jakarta, Kemayoran"
        except Exception:
            pass

        cache_key = (round(lat_val, 3), round(lon_val, 3))
        if cache_key in _REVERSE_GEO_CACHE:
            return lat_val, lon_val, _REVERSE_GEO_CACHE[cache_key]

        fallback_label = f"Titik Koordinat ({lat_val:.4f}, {lon_val:.4f})"
        if is_testing:
            return lat_val, lon_val, fallback_label

        try:
            payload = _fetch_nominatim_reverse(lat_val, lon_val, timeout=1.6)
            addr = payload.get("address") or {}
            area = (
                addr.get("suburb")
                or addr.get("city_district")
                or addr.get("village")
                or addr.get("town")
                or addr.get("municipality")
            )
            city = (
                addr.get("city")
                or addr.get("county")
                or addr.get("state_district")
                or addr.get("state")
            )
            parts = [p for p in (area, city) if p]
            if parts:
                label = ", ".join(dict.fromkeys(parts))[:160]
            elif payload.get("name"):
                label = str(payload["name"])[:160]
            else:
                label = fallback_label
            if len(_REVERSE_GEO_CACHE) > 300:
                _REVERSE_GEO_CACHE.clear()
            _REVERSE_GEO_CACHE[cache_key] = label
            return lat_val, lon_val, label
        except Exception:
            return lat_val, lon_val, fallback_label

    # 2. Fallback Estimasi IP Publik (bila bukan IP lokal / LAN)
    if client_ip and not is_testing:
        try:
            ip_obj = ipaddress.ip_address(client_ip.strip())
            is_public = not (
                ip_obj.is_private
                or ip_obj.is_loopback
                or ip_obj.is_reserved
                or ip_obj.is_unspecified
                or ip_obj.is_link_local
            )
            if is_public:
                canonical_ip = str(ip_obj)
                if canonical_ip in _IP_GEO_CACHE:
                    return _IP_GEO_CACHE[canonical_ip]
                info = _fetch_ipwho_geo(ip_obj, timeout=1.4)
                if info.get("success") and info.get("latitude") is not None and info.get("longitude") is not None:
                    ip_lat = float(info["latitude"])
                    ip_lon = float(info["longitude"])
                    loc_parts = [p for p in (info.get("city"), info.get("region")) if p]
                    loc_str = (", ".join(loc_parts) + " (Estimasi IP)") if loc_parts else "Lokasi IP Publik"
                    res_tuple = (ip_lat, ip_lon, loc_str[:160])
                    if len(_IP_GEO_CACHE) > 300:
                        _IP_GEO_CACHE.clear()
                    _IP_GEO_CACHE[canonical_ip] = res_tuple
                    return res_tuple
        except Exception:
            pass

    return None, None, None


def _parse_user_agent_summary(ua_raw: str) -> str:
    """Ringkas header User-Agent menjadi label browser & sistem operasi yang mudah dibaca."""
    ua = str(ua_raw or "").strip()
    if not ua:
        return "Perangkat Tidak Dikenal"
    ua_l = ua.lower()

    if "edg/" in ua_l or "edge/" in ua_l:
        browser = "Microsoft Edge"
    elif "opr/" in ua_l or "opera" in ua_l:
        browser = "Opera"
    elif "firefox/" in ua_l:
        browser = "Firefox"
    elif "chrome/" in ua_l or "crios/" in ua_l:
        browser = "Chrome"
    elif "safari/" in ua_l:
        browser = "Safari"
    else:
        browser = "Browser"

    if "iphone" in ua_l:
        os_name = "iPhone"
    elif "ipad" in ua_l:
        os_name = "iPad"
    elif "android" in ua_l:
        os_name = "Android"
    elif "windows" in ua_l:
        os_name = "Windows"
    elif "mac os" in ua_l or "macintosh" in ua_l:
        os_name = "macOS"
    elif "linux" in ua_l:
        os_name = "Linux"
    else:
        os_name = "Perangkat"

    return f"{browser} · {os_name}"

from utils.auth_security import (
    check_account_locked as _check_account_locked,
    record_failed_attempt as _record_failed_attempt,
    clear_login_attempts as _clear_attempts,
    verify_and_upgrade_password
)
from utils.passwords import (
    validate_new_password,
    validate_signature_png,
    generate_initial_password,
    needs_password_change
)
from utils.audit_trail import record_audit_log
from utils.file_storage import save_base64_file, delete_uploaded_file, generate_signed_file_url


@auth_bp.route('/api/auth/login', methods=['POST'])
def login():
    data = request.json or {}
    username = str(data.get('username', data.get('nis', ''))).strip()
    password = str(data.get('password', '')).strip()
    role_requested = str(data.get('role', '')).strip().lower()
    totp_code = str(data.get('totp_code', '')).strip()
    client_ip = request.remote_addr or '127.0.0.1'
    device_id = str(data.get('device_id', '')).strip()

    # Anti-bot honeypot check (field ini disembunyikan dari manusia)
    if data.get('hp_field') or data.get('website_hp'):
        return jsonify({"success": False, "message": "Akses ditolak (Bot activity detected)."}), 403

    if not username:
        return jsonify({"success": False, "message": "Username atau NIS wajib diisi."}), 400
    if not password:
        return jsonify({"success": False, "message": "Password wajib diisi."}), 400

    # Pengecekan lockout akun berbasis username & IP (anti-DoS lockout)
    is_locked, remaining = _check_account_locked(username, ip_address=client_ip)
    if is_locked:
        minutes = max(1, (remaining + 59) // 60)
        return jsonify({
            "success": False,
            "message": f"Percobaan login terlalu sering dari perangkat ini. Silakan coba kembali dalam {minutes} menit."
        }), 429

    def handle_siswa_login(siswa):
        # Tolak login jika akun siswa telah dihapus atau berstatus Mutasi
        if getattr(siswa, 'is_deleted', False) or getattr(siswa, 'status', '') == 'Mutasi':
            return jsonify({
                "success": False,
                "message": "Akun siswa ini telah dinonaktifkan atau dihapus oleh Administrator."
            }), 403

        if getattr(siswa, 'status', 'Aktif') == 'Alumni':
            # Cek apakah masa tenggang akun alumni telah lewat 3 bulan (90 hari)
            if siswa.is_alumni_expired():
                return jsonify({
                    "success": False,
                    "message": f"Masa aktif akun alumni Anda ({siswa.nama}) telah berakhir (> 3 bulan sejak kelulusan). Akun telah dihapus dari akses aktif oleh SMKN 21 Jakarta."
                }), 403

        # Validasi password siswa dengan auto-migrasi hash
        if not verify_and_upgrade_password(siswa, password, is_siswa=True):
            _record_failed_attempt(username, ip_address=client_ip)
            return jsonify({
                "success": False, 
                "message": "NIS atau kata sandi yang Anda masukkan salah."
            }), 401

        # Cek jika 2FA aktif pada akun siswa
        if siswa.two_factor_enabled:
            if not totp_code:
                return jsonify({
                    "success": False,
                    "requires_2fa": True,
                    "role": "siswa",
                    "message": "Autentikasi Dua Faktor (2FA) diperlukan. Masukkan kode 6 digit dari aplikasi Authenticator Anda."
                }), 200
            sec = siswa.get_two_factor_secret() or siswa.two_factor_secret
            valid, matched_step = verify_totp(sec, totp_code, last_step=siswa.last_totp_step)
            if not valid:
                _record_failed_attempt(username, ip_address=client_ip)
                return jsonify({
                    "success": False,
                    "requires_2fa": True,
                    "message": "Kode 2FA Authenticator salah atau telah kedaluwarsa. Silakan periksa kembali aplikasi Authenticator Anda."
                }), 401
            # Klaim step TOTP secara atomik SEBELUM panggilan jaringan geolokasi (anti-TOCTOU replay / AUD-10)
            claimed_totp = db.session.query(Siswa).filter(
                Siswa.id == siswa.id,
                (Siswa.last_totp_step == None) | (Siswa.last_totp_step < matched_step)
            ).update({"last_totp_step": matched_step}, synchronize_session=False)
            if claimed_totp != 1:
                db.session.rollback()
                return jsonify({
                    "success": False,
                    "requires_2fa": True,
                    "message": "Kode 2FA ini sudah digunakan. Tunggu kode 6 digit berikutnya pada aplikasi Authenticator."
                }), 401
            db.session.commit()
            siswa.last_totp_step = matched_step

        _clear_attempts(username, ip_address=client_ip)

        is_alumni_user = getattr(siswa, 'status', 'Aktif') == 'Alumni'
        welcome_prefix = "Selamat datang kembali (Alumni)" if is_alumni_user else "Selamat datang"

        # Multi-Device / Single Active Session: Terbitkan session_token baru & invalidasi sesi HP lain
        old_session = siswa.active_session_token
        new_session = secrets.token_hex(16)
        siswa.active_session_token = new_session

        lat_val, lon_val, lokasi_label = _resolve_login_location(
            data.get('latitude'), data.get('longitude'), client_ip
        )
        ua_summary = _parse_user_agent_summary(request.headers.get('User-Agent', ''))

        if old_session:
            record_audit_log(
                user_id=siswa.id,
                role='siswa',
                user_name=f"{siswa.nama} ({siswa.nis})",
                action='SESSION_OVERRIDDEN',
                target_type='AuthSession',
                target_id=device_id or None,
                details=f"Sesi perangkat sebelumnya dihentikan karena login baru melalui {ua_summary} (IP {client_ip})",
                ip_address=client_ip,
                latitude=lat_val,
                longitude=lon_val,
                lokasi=lokasi_label,
                auto_commit=False
            )

        record_audit_log(
            user_id=siswa.id,
            role='siswa',
            user_name=f"{siswa.nama} ({siswa.nis})",
            action='LOGIN_SUCCESS',
            target_type='AuthSession',
            target_id=device_id or None,
            details=ua_summary,
            ip_address=client_ip,
            latitude=lat_val,
            longitude=lon_val,
            lokasi=lokasi_label,
            auto_commit=False
        )

        # Force Change Password: Wajib ganti password jika masih default (NIS atau password None)
        must_change_pass = bool(getattr(siswa, 'must_change_password', False)) or (not siswa.password)
        if verify_and_upgrade_password(siswa, siswa.nis, is_siswa=True):
            must_change_pass = True

        siswa.must_change_password = must_change_pass
        db.session.commit()
        invalidate_account_cache('siswa', siswa.id)

        token = generate_token(user_id=siswa.id, role="siswa", identifier=siswa.nis, session_token=new_session)

        return jsonify({
            "success": True,
            "message": f"{welcome_prefix}, {siswa.nama}!",
            "token": token,
            "session_token": new_session,
            "must_change_password": must_change_pass,
            "has_signature": bool(siswa.tanda_tangan),
            "user": {
                "id": siswa.id,
                "role": "siswa",
                "username": siswa.nis,
                "nama": siswa.nama,
                "nis": siswa.nis,
                "nisn": getattr(siswa, 'nisn', None) or "-",
                "kelas": siswa.kelas,
                "jenis_kelamin": getattr(siswa, 'jenis_kelamin', 'Laki-laki') or 'Laki-laki',
                "status": siswa.status or "Aktif",
                "tanggal_lulus": siswa.tanggal_lulus.strftime("%Y-%m-%d %H:%M:%S") if siswa.tanggal_lulus else None,
                "has_signature": bool(siswa.tanda_tangan),
                "foto_profil": generate_signed_file_url(siswa.foto_profil) if siswa.foto_profil else None,
                "two_factor_enabled": bool(siswa.two_factor_enabled),
                "must_change_password": must_change_pass,
                "terdaftar": bool(siswa.face_encoding),
                "medical_exemption_until": siswa.medical_exemption_until.strftime("%Y-%m-%d") if siswa.medical_exemption_until else None,
                "medical_exemption_alasan": siswa.medical_exemption_alasan,
                "is_medical_exempt": bool(siswa.medical_exemption_until and siswa.medical_exemption_until >= date.today()),
                "privacy_consent_at": siswa.privacy_consent_at.strftime("%Y-%m-%d %H:%M:%S") if siswa.privacy_consent_at else None,
                "has_privacy_consent": bool(siswa.privacy_consent_at),
                "is_ketua_kelas": bool(getattr(siswa, 'is_ketua_kelas', False))
            }
        })

    def handle_user_login(user):
        if not verify_and_upgrade_password(user, password, is_siswa=False):
            _record_failed_attempt(username, ip_address=client_ip)
            return jsonify({"success": False, "message": "Username atau kata sandi yang Anda masukkan salah."}), 401
        
        if role_requested in ['admin', 'piket', 'perpus'] and role_requested != user.role:
            return jsonify({
                "success": False, 
                "message": f"Akun ini terdaftar sebagai {user.role.upper()}, bukan {role_requested.upper()}."
            }), 403

        # Cek jika 2FA aktif pada akun staf
        if user.two_factor_enabled:
            if not totp_code:
                return jsonify({
                    "success": False,
                    "requires_2fa": True,
                    "role": user.role,
                    "message": "Autentikasi Dua Faktor (2FA) diperlukan. Masukkan kode 6 digit dari aplikasi Authenticator Anda."
                }), 200
            sec = user.get_two_factor_secret() or user.two_factor_secret
            valid, matched_step = verify_totp(sec, totp_code, last_step=user.last_totp_step)
            if not valid:
                _record_failed_attempt(username, ip_address=client_ip)
                return jsonify({
                    "success": False,
                    "requires_2fa": True,
                    "message": "Kode 2FA Authenticator salah atau telah kedaluwarsa. Silakan periksa kembali aplikasi Authenticator Anda."
                }), 401
            # Klaim step TOTP secara atomik SEBELUM panggilan jaringan geolokasi (anti-TOCTOU replay / AUD-10)
            claimed_totp = db.session.query(User).filter(
                User.id == user.id,
                (User.last_totp_step == None) | (User.last_totp_step < matched_step)
            ).update({"last_totp_step": matched_step}, synchronize_session=False)
            if claimed_totp != 1:
                db.session.rollback()
                return jsonify({
                    "success": False,
                    "requires_2fa": True,
                    "message": "Kode 2FA ini sudah digunakan. Tunggu kode 6 digit berikutnya pada aplikasi Authenticator."
                }), 401
            db.session.commit()
            user.last_totp_step = matched_step

        _clear_attempts(username, ip_address=client_ip)

        role_label = "Administrator" if user.role == "admin" else ("Petugas Perpustakaan" if user.role == "perpus" else "Guru Piket")

        # Validasi Pembatasan 1 Perangkat Khusus Role Perpus (Device Binding)
        if user.role == "perpus":
            if not device_id:
                return jsonify({
                    "status": "error",
                    "success": False,
                    "message": "Identitas perangkat (Device ID) diperlukan untuk akun perpustakaan."
                }), 400
            # Jika sesi sebelumnya sudah logout (active_session_token kosong), lepaskan sisa kunci perangkat lama
            if not user.active_session_token:
                user.active_device_id = None
            if user.active_device_id and user.active_device_id != device_id:
                return jsonify({
                    "status": "error",
                    "success": False,
                    "error_code": "DEVICE_LOCKED",
                    "message": "Akun perpustakaan sedang aktif di perangkat lain. Hubungi Admin jika ingin memindahkan perangkat."
                }), 403
            user.active_device_id = device_id

        user.last_active_at = now_wib()

        # Multi-Device / Single Active Session: Terbitkan session_token baru & invalidasi sesi HP/komputer lain
        old_session = user.active_session_token
        new_session = secrets.token_hex(16)
        user.active_session_token = new_session
        user.last_login_device = device_id or f"ip_{client_ip}"
        ua_summary = _parse_user_agent_summary(request.headers.get('User-Agent', ''))
        lat_val, lon_val, lokasi_label = _resolve_login_location(
            data.get('latitude'), data.get('longitude'), client_ip
        )

        if old_session:
            record_audit_log(
                user_id=user.id,
                role=user.role,
                user_name=f"{user.nama} ({user.username})",
                action='SESSION_OVERRIDDEN',
                target_type='AuthSession',
                target_id=user.last_login_device,
                details=f"Sesi perangkat sebelumnya dihentikan karena login baru melalui {ua_summary} (IP {client_ip})",
                ip_address=client_ip,
                latitude=lat_val,
                longitude=lon_val,
                lokasi=lokasi_label,
                auto_commit=False
            )

        record_audit_log(
            user_id=user.id,
            role=user.role,
            user_name=f"{user.nama} ({user.username})",
            action='LOGIN_SUCCESS',
            target_type='AuthSession',
            target_id=user.last_login_device,
            details=ua_summary,
            ip_address=client_ip,
            latitude=lat_val,
            longitude=lon_val,
            lokasi=lokasi_label,
            auto_commit=False
        )
        must_change_pass = bool(getattr(user, 'must_change_password', False))
        db.session.commit()
        invalidate_account_cache(user.role, user.id)
        if user.role == "perpus":
            notify_data_changed("piket")

        token = generate_token(user_id=user.id, role=user.role, identifier=user.username, session_token=new_session)

        return jsonify({
            "status": "success",
            "success": True,
            "message": f"Login berhasil sebagai {role_label} ({user.nama}).",
            "token": token,
            "role": user.role,
            "redirect_url": "/perpus" if user.role == "perpus" else ("/portal-admin" if user.role == "admin" else "/portal-piket"),
            "session_token": new_session,
            "must_change_password": must_change_pass,
            "has_signature": bool(user.tanda_tangan),
            "user": {
                "id": user.id,
                "role": user.role,
                "username": user.username,
                "nama": user.nama,
                "jenis_kelamin": getattr(user, 'jenis_kelamin', 'Laki-laki') or 'Laki-laki',
                "has_signature": bool(user.tanda_tangan),
                "foto_profil": generate_signed_file_url(user.foto_profil) if user.foto_profil else None,
                "two_factor_enabled": bool(user.two_factor_enabled),
                "must_change_password": must_change_pass,
                "last_login_device": getattr(user, 'last_login_device', None),
                "active_device_id": getattr(user, 'active_device_id', None),
                "last_active_at": user.last_active_at.strftime("%Y-%m-%d %H:%M:%S") if getattr(user, 'last_active_at', None) else None,
            }
        })

    # 1. Jika request dari tab Siswa
    if role_requested == 'siswa':
        siswa = Siswa.query.filter_by(nis=username).first()
        if not siswa:
            _record_failed_attempt(username, ip_address=client_ip)
            return jsonify({
                "success": False, 
                "message": "NIS atau kata sandi yang Anda masukkan salah."
            }), 401
        return handle_siswa_login(siswa)

    # 2. Jika request dari tab Staf (Guru Piket, Admin & Petugas Perpus)
    elif role_requested in ['staf', 'piket', 'admin', 'perpus']:
        user = User.query.filter_by(username=username).first()
        if not user:
            _record_failed_attempt(username, ip_address=client_ip)
            return jsonify({
                "success": False, 
                "message": "Username atau kata sandi yang Anda masukkan salah."
            }), 401
        return handle_user_login(user)

    # 3. Fallback tanpa role_requested eksplisit (kompatibilitas API / skrip pengujian)
    if username.isdigit() and len(username) >= 4:
        siswa = Siswa.query.filter_by(nis=username).first()
        if siswa:
            return handle_siswa_login(siswa)

    user = User.query.filter_by(username=username).first()
    if user:
        return handle_user_login(user)

    siswa = Siswa.query.filter_by(nis=username).first()
    if siswa:
        return handle_siswa_login(siswa)

    _record_failed_attempt(username, ip_address=client_ip)
    return jsonify({
        "success": False,
        "message": "Username/NIS atau kata sandi yang Anda masukkan salah."
    }), 401


@auth_bp.route('/api/auth/verify_session', methods=['GET'])
@token_required
def verify_session():
    """
    Memverifikasi keabsahan sesi login aktif pengguna secara real-time.
    Diproteksi oleh @token_required yang otomatis memvalidasi keberadaan akun di database.
    """
    user_account = getattr(request, 'current_user_obj', None)
    if not user_account or getattr(user_account, 'is_deleted', False) or getattr(user_account, 'status', '') == 'Mutasi':
        return jsonify({
            "success": False,
            "error_code": "ACCOUNT_DELETED",
            "message": "Akun tidak ditemukan atau telah dihapus oleh Administrator."
        }), 401

    return jsonify({
        "success": True,
        "user": user_account.to_dict(include_signature=False),
        "message": "Sesi aktif dan valid."
    })


@auth_bp.route('/api/auth/signature', methods=['POST'])
@token_required
def save_signature():
    """
    Menyimpan atau memperbarui tanda tangan digital (Base64 PNG) untuk pengguna yang sedang aktif.
    """
    data = request.json or {}
    current_user = getattr(request, 'current_user', {}) or {}
    role = str(data.get('role', '') or current_user.get('role', '')).strip().lower()
    user_id = data.get('id') or data.get('user_id') or current_user.get('user_id')
    signature = data.get('signature') or data.get('tanda_tangan')

    if not role or not user_id:
        return jsonify({"success": False, "message": "Data role dan ID pengguna wajib disertakan."}), 400

    current_user = getattr(request, 'current_user', {})
    is_admin = current_user.get('role') == 'admin'

    # Proteksi IDOR: Pengguna non-admin hanya boleh mengubah tanda tangan miliknya sendiri
    if not is_admin:
        if str(current_user.get('user_id')) != str(user_id) or current_user.get('role') != role:
            return jsonify({
                "success": False,
                "message": "Akses ditolak: Anda hanya dapat memperbarui tanda tangan digital untuk akun Anda sendiri."
            }), 403

    # Validasi format PNG dan ukuran (<= 200 KB) dengan magic bytes
    valid_sig, sig_err, _ = validate_signature_png(signature)
    if not valid_sig:
        return jsonify({"success": False, "message": sig_err}), 400

    try:
        if role == 'siswa':
            siswa = Siswa.query.get(user_id)
            if not siswa:
                return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404
            
            # Anti-abuse: Jika siswa sudah memiliki tanda tangan dan ingin memperbaruinya,
            # wajib verifikasi password siswa KECUALI jika pemanggil terverifikasi sebagai Administrator
            if siswa.tanda_tangan and not is_admin:
                password = str(data.get('password', '')).strip()
                if not password:
                    return jsonify({
                        "success": False,
                        "require_password": True,
                        "message": "Untuk mencegah pemalsuan/penyalahgunaan, masukkan kata sandi akun Anda untuk memperbarui tanda tangan digital."
                    }), 400
                
                if not verify_and_upgrade_password(siswa, password, is_siswa=True):
                    return jsonify({
                        "success": False,
                        "require_password": True,
                        "message": "Kata sandi salah. Pembaruan tanda tangan digital ditolak."
                    }), 401

            saved_sig = save_base64_file(signature, subfolder='signatures', prefix=f"sig_{role}_{user_id}")
            if not saved_sig:
                return jsonify({"success": False, "message": "Berkas tanda tangan digital tidak valid atau terlalu besar."}), 400
            siswa.tanda_tangan = saved_sig
            db.session.commit()
            invalidate_account_cache('siswa', siswa.id)
            return jsonify({
                "success": True,
                "message": f"Tanda tangan digital untuk {siswa.nama} berhasil disimpan.",
                "has_signature": True,
                "tanda_tangan": saved_sig,
                "has_privacy_consent": bool(siswa.privacy_consent_at),
                "privacy_consent_at": siswa.privacy_consent_at.strftime("%Y-%m-%d %H:%M:%S") if siswa.privacy_consent_at else None
            })
        else:
            user = User.query.get(user_id)
            if not user:
                return jsonify({"success": False, "message": "Data petugas tidak ditemukan."}), 404
            saved_sig = save_base64_file(signature, subfolder='signatures', prefix=f"sig_{role}_{user_id}")
            if not saved_sig:
                return jsonify({"success": False, "message": "Berkas tanda tangan digital tidak valid atau terlalu besar."}), 400
            user.tanda_tangan = saved_sig
            db.session.commit()
            invalidate_account_cache(user.role, user.id)
            return jsonify({
                "success": True,
                "message": f"Tanda tangan digital untuk {user.nama} berhasil disimpan.",
                "has_signature": True,
                "tanda_tangan": saved_sig
            })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


# ================= PERBARUI NAMA LENGKAP PROFIL =================

@auth_bp.route('/api/auth/profile', methods=['PUT'])
@token_required
def update_profile():
    """
    Memperbarui nama lengkap akun staf (Guru Piket, Perpus, atau Admin).
    Jenis kelamin hanya dapat diatur oleh Administrator saat pendaftaran/edit akun staf.
    """
    data = request.json or {}
    nama = str(data.get('nama', '')).strip()
    if not nama:
        return jsonify({"success": False, "message": "Nama lengkap tidak boleh kosong."}), 400
    if len(nama) < 3:
        return jsonify({"success": False, "message": "Nama lengkap minimal 3 karakter."}), 400

    current_user = getattr(request, 'current_user', {}) or {}
    current_role = current_user.get('role')
    current_user_id = current_user.get('user_id')

    try:
        if current_role == 'siswa':
            return jsonify({
                "success": False,
                "message": "Akses ditolak: Siswa tidak diizinkan mengubah nama lengkap atau gelar secara mandiri. Silakan hubungi bagian Tata Usaha / Admin sekolah jika terdapat kekeliruan data."
            }), 403
        else:
            user = User.query.get(current_user_id)
            if not user:
                return jsonify({"success": False, "message": "Akun staf tidak ditemukan."}), 404
            user.nama = nama
            db.session.commit()
            invalidate_account_cache(user.role, user.id)
            return jsonify({
                "success": True,
                "message": f"Nama lengkap berhasil diperbarui menjadi {nama}.",
                "nama": user.nama,
            })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


# ================= UPLOAD & HAPUS FOTO PROFIL (AVATAR) =================

@auth_bp.route('/api/auth/foto_profil', methods=['POST'])
@token_required
def save_foto_profil():
    """
    Menyimpan atau memperbarui foto profil (avatar) pengguna (Siswa, Guru Piket, atau Admin).
    Dibatasi maksimal ~2 MB (Base64 string < 2.8 MB).
    """
    data = request.json or {}
    current_user = getattr(request, 'current_user', {}) or {}
    role = str(data.get('role', '') or current_user.get('role', '')).strip().lower()
    user_id = data.get('id') or data.get('user_id') or current_user.get('user_id')
    foto_profil = data.get('foto_profil', '') or data.get('foto', '')

    if not role or not user_id:
        return jsonify({"success": False, "message": "Identitas pengguna wajib disertakan."}), 400
    if not foto_profil:
        return jsonify({"success": False, "message": "Data gambar foto profil tidak boleh kosong."}), 400

    # Batasi ukuran file foto: maksimal < 500 KB (~680 KB data URI base64)
    MAX_BASE64_LEN = int(700 * 1024)
    if len(foto_profil) > MAX_BASE64_LEN:
        return jsonify({
            "success": False, 
            "message": "Ukuran foto profil terlalu besar! Maksimal ukuran file yang diizinkan adalah < 500 KB."
        }), 400

    if not foto_profil.startswith('data:image/'):
        return jsonify({"success": False, "message": "Format foto tidak valid. Gunakan format JPG, PNG, atau WEBP."}), 400

    current_user = getattr(request, 'current_user', {})
    is_admin = current_user.get('role') == 'admin'
    if not is_admin:
        if str(current_user.get('user_id')) != str(user_id) or current_user.get('role') != role:
            return jsonify({
                "success": False,
                "message": "Akses ditolak: Anda hanya dapat memperbarui foto profil untuk akun Anda sendiri."
            }), 403

    try:
        saved_avatar = save_base64_file(foto_profil, subfolder='avatars', prefix=f"avatar_{role}_{user_id}")
        if not saved_avatar:
            return jsonify({
                "success": False,
                "message": "Berkas foto profil tidak valid, rusak, atau dimensinya terlalu besar (gunakan JPG/PNG/WEBP)."
            }), 400
        if role == 'siswa':
            siswa = Siswa.query.get(user_id)
            if not siswa:
                return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404
            if siswa.foto_profil and siswa.foto_profil != saved_avatar:
                delete_uploaded_file(siswa.foto_profil)
            siswa.foto_profil = saved_avatar
            db.session.commit()
            return jsonify({
                "success": True,
                "message": f"Foto profil untuk {siswa.nama} berhasil diperbarui!",
                "foto_profil": generate_signed_file_url(saved_avatar)
            })
        else:
            user = User.query.get(user_id)
            if not user:
                return jsonify({"success": False, "message": "Data pengguna tidak ditemukan."}), 404
            if user.foto_profil and user.foto_profil != saved_avatar:
                delete_uploaded_file(user.foto_profil)
            user.foto_profil = saved_avatar
            db.session.commit()
            return jsonify({
                "success": True,
                "message": f"Foto profil untuk {user.nama} berhasil diperbarui!",
                "foto_profil": generate_signed_file_url(saved_avatar)
            })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@auth_bp.route('/api/auth/foto_profil', methods=['DELETE'])
@token_required
def delete_foto_profil():
    """
    Menghapus foto profil pengguna dan mengembalikannya ke avatar default.
    """
    data = request.json or {}
    role = str(data.get('role', '')).strip().lower()
    user_id = data.get('id')

    if not role or not user_id:
        return jsonify({"success": False, "message": "Identitas pengguna wajib disertakan."}), 400

    current_user = getattr(request, 'current_user', {})
    is_admin = current_user.get('role') == 'admin'
    if not is_admin:
        if str(current_user.get('user_id')) != str(user_id) or current_user.get('role') != role:
            return jsonify({
                "success": False,
                "message": "Akses ditolak: Anda hanya dapat menghapus foto profil untuk akun Anda sendiri."
            }), 403

    try:
        if role == 'siswa':
            siswa = Siswa.query.get(user_id)
            if not siswa:
                return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404
            if siswa.foto_profil:
                delete_uploaded_file(siswa.foto_profil)
            siswa.foto_profil = None
            db.session.commit()
            return jsonify({
                "success": True,
                "message": f"Foto profil {siswa.nama} berhasil dihapus."
            })
        else:
            user = User.query.get(user_id)
            if not user:
                return jsonify({"success": False, "message": "Data pengguna tidak ditemukan."}), 404
            if user.foto_profil:
                delete_uploaded_file(user.foto_profil)
            user.foto_profil = None
            db.session.commit()
            return jsonify({
                "success": True,
                "message": f"Foto profil {user.nama} berhasil dihapus."
            })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@auth_bp.route('/api/siswa/me/rekap', methods=['GET'])
@token_required
def get_personal_siswa_rekap():
    """
    Mengambil data rekapitulasi kehadiran dan riwayat perizinan pribadi khusus untuk siswa yang login.
    """
    current_user = getattr(request, 'current_user', {})
    user_role = current_user.get('role')
    user_id = current_user.get('user_id')

    siswa_id = request.args.get('siswa_id')
    nis = request.args.get('nis')

    siswa = None
    if user_role == 'siswa':
        # Siswa hanya boleh melihat rekap miliknya sendiri
        siswa = Siswa.query.get(user_id)
    else:
        if siswa_id:
            siswa = Siswa.query.get(siswa_id)
        elif nis:
            siswa = Siswa.query.filter_by(nis=nis).first()

    if not siswa:
        return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404

    # Ambil pengaturan jadwal aktif untuk tahun ajaran dan semester berjalan
    active_sched = PengaturanJadwal.query.first()
    active_ta = active_sched.tahun_ajaran if active_sched else "2026/2027"
    active_sem = active_sched.semester if active_sched else "Ganjil"

    # Izinkan query parameter jika siswa/wali ingin melihat semester tertentu, default ke semester aktif
    target_ta = request.args.get('tahun_ajaran', active_ta)
    target_sem = request.args.get('semester', active_sem)

    # Filter presensi harian per semester & tahun ajaran (Sargable Query)
    harian_query = AbsensiHarian.query.filter_by(siswa_id=siswa.id)
    if target_ta:
        harian_query = harian_query.filter(
            (AbsensiHarian.tahun_ajaran == target_ta) | 
            ((AbsensiHarian.tahun_ajaran == None) & (target_ta == active_ta))
        )
    if target_sem:
        harian_query = harian_query.filter(
            (AbsensiHarian.semester == target_sem) | 
            ((AbsensiHarian.semester == None) & (target_sem == active_sem))
        )
    harian_records = harian_query.order_by(AbsensiHarian.waktu.desc()).all()
    perpus_records = AbsensiPerpustakaan.query.filter_by(siswa_id=siswa.id).order_by(AbsensiPerpustakaan.waktu.desc()).all()
    pengajuan_records = PengajuanIzin.query.filter_by(siswa_id=siswa.id).order_by(PengajuanIzin.created_at.desc()).all()
    piket_records = IzinPiket.query.filter_by(siswa_id=siswa.id).order_by(IzinPiket.created_at.desc()).all()

    tepat_waktu = sum(1 for h in harian_records if 'Tepat Waktu' in (h.status or ''))
    terlambat = sum(1 for h in harian_records if 'Terlambat' in (h.status or ''))
    dispensasi = sum(1 for h in harian_records if 'Dispensasi' in (h.status or ''))
    pjj = sum(1 for h in harian_records if '(PJJ)' in (h.status or ''))
    sakit = sum(1 for h in harian_records if h.status == 'Sakit')
    izin = sum(1 for h in harian_records if h.status == 'Izin')
    alpa = sum(1 for h in harian_records if h.status == 'Alpa')
    total_hadir = tepat_waktu + terlambat + dispensasi

    now_dt = datetime.now()
    h_status = get_holiday_status(now_dt)

    return jsonify({
        "success": True,
        "siswa": siswa.to_dict(),
        "periode": {
            "tahun_ajaran": target_ta,
            "semester": target_sem,
            "is_active_semester": bool(target_ta == active_ta and target_sem == active_sem)
        },
        "status_hari_ini": {
            "is_school_day": h_status["is_school_day"],
            "is_weekend": h_status["is_weekend"],
            "is_holiday": h_status["is_holiday"],
            "is_special_school_day": h_status.get("is_special_school_day", False),
            "holiday_event": h_status.get("holiday_event"),
            "message": h_status["message"]
        },
        "statistik": {
            "total_hadir": total_hadir,
            "tepat_waktu": tepat_waktu,
            "terlambat": terlambat,
            "dispensasi": dispensasi,
            "pjj": pjj,
            "sakit": sakit,
            "izin": izin,
            "alpa": alpa,
            "kunjungan_perpus": len(perpus_records)
        },
        "riwayat_pengajuan": [p.to_dict() for p in pengajuan_records],
        "riwayat_piket": [i.to_dict() for i in piket_records]
    })


# ================= UBAH KATA SANDI & RESET PASSWORD =================

@auth_bp.route('/api/auth/change_password', methods=['POST'])
@token_required
def change_password():
    """
    Mengubah kata sandi mandiri untuk pengguna yang sedang aktif (Siswa, Guru Piket, atau Admin).
    ID dan role diambil dari JWT token untuk mencegah IDOR.
    Menerapkan rotasi session token dan mengembalikan JWT token baru.
    """
    data = request.json or {}
    current_user = getattr(request, 'current_user', {})
    user_id = current_user.get('user_id')
    role = current_user.get('role', '').lower()
    old_password = str(data.get('old_password', '')).strip()
    new_password = str(data.get('new_password', '')).strip()

    if not user_id or not role:
        return jsonify({"success": False, "message": "Sesi autentikasi tidak valid. Silakan login ulang."}), 401
    if not old_password:
        return jsonify({"success": False, "message": "Kata sandi saat ini wajib diisi."}), 400
    if not new_password:
        return jsonify({"success": False, "message": "Kata sandi baru wajib diisi."}), 400

    client_ip = request.remote_addr or '127.0.0.1'
    lock_key = f"chg_pw:{role}:{user_id}"
    is_locked, remaining = _check_account_locked(lock_key, ip_address=client_ip)
    if is_locked:
        minutes = max(1, (remaining + 59) // 60)
        return jsonify({
            "success": False,
            "message": f"Terlalu banyak percobaan penggantian kata sandi gagal. Coba lagi dalam {minutes} menit."
        }), 429

    try:
        account = None
        identifier = None
        if role == 'siswa':
            siswa = Siswa.query.get(user_id)
            if not siswa:
                return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404
            
            valid, err_msg = validate_new_password(new_password, old_pw=old_password, nis=siswa.nis)
            if not valid:
                return jsonify({"success": False, "message": err_msg}), 400

            if not verify_and_upgrade_password(siswa, old_password, is_siswa=True):
                _record_failed_attempt(lock_key, ip_address=client_ip)
                return jsonify({"success": False, "message": "Kata sandi saat ini tidak cocok."}), 400

            account = siswa
            identifier = siswa.nis
        else:
            user = User.query.get(user_id)
            if not user:
                return jsonify({"success": False, "message": "Data pengguna staf tidak ditemukan."}), 404
            
            valid, err_msg = validate_new_password(new_password, old_pw=old_password, username=user.username)
            if not valid:
                return jsonify({"success": False, "message": err_msg}), 400

            if not verify_and_upgrade_password(user, old_password, is_siswa=False):
                _record_failed_attempt(lock_key, ip_address=client_ip)
                return jsonify({"success": False, "message": "Kata sandi saat ini tidak cocok."}), 400

            account = user
            identifier = user.username

        _clear_attempts(lock_key, ip_address=client_ip)

        account.password = generate_password_hash(new_password, method='scrypt')
        account.must_change_password = False

        # Multi-Device / Single Active Session: Terbitkan session_token baru & perbarui token JWT
        new_session = secrets.token_hex(16)
        account.active_session_token = new_session
        db.session.commit()
        invalidate_account_cache(role, account.id)

        new_jwt = generate_token(
            user_id=account.id,
            role=role,
            identifier=identifier,
            session_token=new_session
        )

        return jsonify({
            "success": True,
            "message": f"Kata sandi untuk {account.nama} berhasil diperbarui!",
            "token": new_jwt,
            "session_token": new_session,
            "must_change_password": False
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e, "Gagal memperbarui kata sandi. Silakan coba lagi.")


@auth_bp.route('/api/siswa/<int:id>/reset_password', methods=['POST'])
@token_required
@role_required(['admin'])
def reset_siswa_password(id):
    """
    Fitur khusus Admin: Mereset kata sandi siswa kembali ke default (NIS siswa).
    Menandai akun siswa wajib mengganti kata sandi pada login berikutnya.
    """
    try:
        siswa = Siswa.query.get(id)
        if not siswa:
            return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404

        siswa.password = None  # Reset ke None agar login menggunakan NIS sebagai default
        siswa.must_change_password = True
        siswa.active_session_token = None  # Invalidate sesi aktif siswa
        db.session.commit()
        invalidate_account_cache('siswa', siswa.id)

        current_u = getattr(request, 'current_user', {})
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=current_u.get('identifier', 'Admin'),
            action='RESET_PASSWORD_SISWA',
            target_type='Siswa',
            target_id=siswa.id,
            keterangan=f"Mereset kata sandi siswa {siswa.nama} ({siswa.kelas}) kembali ke default NIS: {siswa.nis}"
        )

        return jsonify({
            "success": True,
            "message": f"Kata sandi {siswa.nama} ({siswa.kelas}) berhasil direset ke default (NIS: {siswa.nis}).",
            "default_password": siswa.nis
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e, "Gagal mereset kata sandi. Silakan coba lagi.")


@auth_bp.route('/api/siswa/<int:id>/reset_signature', methods=['POST'])
@token_required
@role_required(['admin'])
def reset_siswa_signature(id):
    """
    Fitur khusus Admin: Mereset tanda tangan digital siswa agar siswa dapat membuat tanda tangan baru.
    """
    try:
        siswa = Siswa.query.get(id)
        if not siswa:
            return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404
        
        siswa.tanda_tangan = None
        db.session.commit()

        current_u = getattr(request, 'current_user', {})
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=current_u.get('identifier', 'Admin'),
            action='RESET_SIGNATURE_SISWA',
            target_type='Siswa',
            target_id=siswa.id,
            keterangan=f"Mereset tanda tangan digital siswa {siswa.nama} ({siswa.kelas})"
        )

        return jsonify({
            "success": True,
            "message": f"Tanda tangan digital {siswa.nama} ({siswa.kelas}) berhasil direset. Siswa dapat membuat tanda tangan baru."
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e, "Gagal mereset tanda tangan. Silakan coba lagi.")


@auth_bp.route('/api/siswa/<int:id>/reset_2fa', methods=['POST'])
@token_required
@role_required(['admin'])
def reset_siswa_2fa(id):
    """
    Fitur khusus Admin: Mereset konfigurasi 2FA siswa jika HP siswa hilang atau rusak.
    """
    try:
        siswa = Siswa.query.get(id)
        if not siswa:
            return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404
        
        siswa.two_factor_enabled = False
        siswa.two_factor_secret = None
        siswa.active_session_token = None
        db.session.commit()
        invalidate_account_cache('siswa', siswa.id)

        current_u = getattr(request, 'current_user', {})
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=current_u.get('identifier', 'Admin'),
            action='RESET_2FA_SISWA',
            target_type='Siswa',
            target_id=siswa.id,
            keterangan=f"Mereset 2FA siswa {siswa.nama} ({siswa.kelas})"
        )

        return jsonify({
            "success": True,
            "message": f"2FA untuk {siswa.nama} ({siswa.kelas}) berhasil dinonaktifkan. Siswa dapat login kembali tanpa kode OTP."
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e, "Gagal mereset 2FA. Silakan coba lagi.")


@auth_bp.route('/api/staf/<int:id>/reset_2fa', methods=['POST'])
@token_required
@role_required(['admin'])
def reset_staf_2fa(id):
    """
    Fitur khusus Admin: Mereset konfigurasi 2FA staf/guru piket jika HP staf hilang.
    """
    try:
        staf = User.query.get(id)
        if not staf:
            return jsonify({"success": False, "message": "Data staf tidak ditemukan."}), 404
        
        staf.two_factor_enabled = False
        staf.two_factor_secret = None
        staf.active_session_token = None
        db.session.commit()
        invalidate_account_cache(staf.role or 'staf', staf.id)

        current_u = getattr(request, 'current_user', {})
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=current_u.get('identifier', 'Admin'),
            action='RESET_2FA_STAF',
            target_type='User',
            target_id=staf.id,
            keterangan=f"Mereset 2FA staf/piket {staf.nama} ({staf.username})"
        )

        return jsonify({
            "success": True,
            "message": f"2FA untuk {staf.nama} ({staf.username}) berhasil dinonaktifkan."
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e, "Gagal mereset 2FA. Silakan coba lagi.")






# ================= 2FA (TWO-FACTOR AUTHENTICATION) ENDPOINTS =================

@auth_bp.route('/api/auth/2fa/setup', methods=['POST'])
@token_required
def setup_2fa():
    """
    Menyiapkan kunci rahasia TOTP baru untuk akun pengguna aktif (Staf atau Siswa).
    """
    data = request.json or {}
    user_id = data.get('id')
    role = str(data.get('role', '')).strip().lower()

    if not user_id:
        return jsonify({"success": False, "message": "ID akun diperlukan."}), 400

    current_user = getattr(request, 'current_user', {})
    is_admin = current_user.get('role') == 'admin'
    if not is_admin:
        if str(current_user.get('user_id')) != str(user_id) or current_user.get('role') != role:
            return jsonify({
                "success": False,
                "message": "Akses ditolak: Anda hanya dapat mengonfigurasi 2FA untuk akun Anda sendiri."
            }), 403

    if role == 'siswa':
        account = Siswa.query.get(user_id)
        if not account:
            return jsonify({"success": False, "message": "Akun siswa tidak ditemukan."}), 404
        account_name = f"{account.nis} ({account.nama})"
    else:
        account = User.query.get(user_id)
        if not account:
            return jsonify({"success": False, "message": "Akun staf tidak ditemukan."}), 404
        account_name = f"{account.username} ({account.nama})"

    if account.two_factor_enabled:
        return jsonify({
            "success": False,
            "message": "Autentikasi Dua Faktor (2FA) sudah aktif pada akun ini. Nonaktifkan terlebih dahulu jika Anda ingin mengatur ulang."
        }), 400

    # Buat secret baru (tersimpan terenkripsi at-rest dengan Fernet)
    secret = generate_totp_secret()
    account.set_two_factor_secret(secret)
    db.session.commit()

    qr_url = get_qr_url(secret, account_name)
    otpauth_uri = get_totp_uri(secret, account_name)

    return jsonify({
        "success": True,
        "secret": secret,
        "qr_url": qr_url,
        "otpauth_uri": otpauth_uri,
        "account_name": account_name
    })


@auth_bp.route('/api/auth/2fa/verify_enable', methods=['POST'])
@token_required
def verify_enable_2fa():
    """
    Memverifikasi token 6-digit pertama kali untuk mengaktifkan 2FA secara resmi.
    Menerapkan proteksi anti brute-force dan anti-replay time step.
    """
    data = request.json or {}
    current_user = getattr(request, 'current_user', {}) or {}
    user_id = data.get('id') or data.get('user_id') or current_user.get('user_id')
    role = str(data.get('role', '') or current_user.get('role', '')).strip().lower()
    totp_code = str(data.get('totp_code', '') or data.get('code', '')).strip()
    client_ip = request.remote_addr or '127.0.0.1'

    if not user_id or not totp_code:
        return jsonify({"success": False, "message": "ID akun dan kode 6 digit OTP wajib diisi."}), 400

    current_user = getattr(request, 'current_user', {})
    is_admin = current_user.get('role') == 'admin'
    if not is_admin:
        if str(current_user.get('user_id')) != str(user_id) or current_user.get('role') != role:
            return jsonify({
                "success": False,
                "message": "Akses ditolak: Anda hanya dapat mengaktifkan 2FA untuk akun Anda sendiri."
            }), 403

    if role == 'siswa':
        account = Siswa.query.get(user_id)
    else:
        account = User.query.get(user_id)

    if not account or not account.two_factor_secret:
        return jsonify({"success": False, "message": "Pengaturan 2FA belum diinisiasi. Silakan mulai ulang."}), 400

    identifier = account.nis if role == 'siswa' else account.username

    # Pengecekan lockout brute-force OTP
    is_locked, remaining = _check_account_locked(identifier, ip_address=client_ip)
    if is_locked:
        minutes = max(1, (remaining + 59) // 60)
        return jsonify({
            "success": False,
            "message": f"Percobaan verifikasi 2FA terlalu sering. Silakan coba kembali dalam {minutes} menit."
        }), 429

    sec = account.get_two_factor_secret() or account.two_factor_secret
    valid, matched_step = verify_totp(sec, totp_code, last_step=account.last_totp_step)
    if not valid:
        _record_failed_attempt(identifier, ip_address=client_ip)
        return jsonify({"success": False, "message": "Kode verifikasi 6 digit tidak cocok atau telah kedaluwarsa."}), 400

    _clear_attempts(identifier, ip_address=client_ip)
    account.two_factor_enabled = True
    account.last_totp_step = matched_step
    new_session = secrets.token_hex(16)
    account.active_session_token = new_session
    db.session.commit()
    invalidate_account_cache(role, account.id)

    new_jwt = generate_token(
        user_id=account.id,
        role=role,
        identifier=identifier,
        session_token=new_session
    )

    return jsonify({
        "success": True,
        "message": "Autentikasi Dua Faktor (2FA) berhasil diaktifkan! Akun Anda kini terlindungi dari akses tanpa izin.",
        "two_factor_enabled": True,
        "token": new_jwt,
        "session_token": new_session
    })


@auth_bp.route('/api/auth/2fa/disable', methods=['POST'])
@token_required
def disable_2fa():
    """
    Menonaktifkan 2FA dengan verifikasi kata sandi atau kode TOTP aktif.
    Dilindungi dengan brute-force rate limiting dan pembersihan secret at-rest.
    """
    data = request.json or {}
    user_id = data.get('id')
    role = str(data.get('role', '')).strip().lower()
    password = str(data.get('password', '')).strip()
    totp_code = str(data.get('totp_code', '')).strip()
    client_ip = request.remote_addr or '127.0.0.1'

    if not user_id:
        return jsonify({"success": False, "message": "ID akun diperlukan."}), 400

    current_user = getattr(request, 'current_user', {})
    is_admin = current_user.get('role') == 'admin'
    if not is_admin:
        if str(current_user.get('user_id')) != str(user_id) or current_user.get('role') != role:
            return jsonify({
                "success": False,
                "message": "Akses ditolak: Anda hanya dapat menonaktifkan 2FA untuk akun Anda sendiri."
            }), 403

    if role == 'siswa':
        account = Siswa.query.get(user_id)
    else:
        account = User.query.get(user_id)

    if not account:
        return jsonify({"success": False, "message": "Akun tidak ditemukan."}), 404

    identifier = account.nis if role == 'siswa' else account.username

    # Pengecekan lockout brute-force OTP / Password
    is_locked, remaining = _check_account_locked(identifier, ip_address=client_ip)
    if is_locked:
        minutes = max(1, (remaining + 59) // 60)
        return jsonify({
            "success": False,
            "message": f"Percobaan penonaktifan 2FA terlalu sering. Silakan coba kembali dalam {minutes} menit."
        }), 429

    # Verifikasi keamanan sebelum menonaktifkan 2FA
    authenticated = False
    if password and verify_and_upgrade_password(account, password, is_siswa=(role == 'siswa')):
        authenticated = True
    elif totp_code and account.two_factor_secret:
        sec = account.get_two_factor_secret() or account.two_factor_secret
        valid, matched_step = verify_totp(sec, totp_code, last_step=account.last_totp_step)
        if valid:
            authenticated = True
            account.last_totp_step = matched_step

    if not authenticated:
        _record_failed_attempt(identifier, ip_address=client_ip)
        return jsonify({"success": False, "message": "Konfirmasi gagal! Masukkan kata sandi akun atau kode 2FA yang valid untuk menonaktifkan"}), 401

    _clear_attempts(identifier, ip_address=client_ip)
    account.two_factor_enabled = False
    account.set_two_factor_secret(None)
    account.last_totp_step = None
    new_session = secrets.token_hex(16)
    account.active_session_token = new_session
    db.session.commit()
    invalidate_account_cache(role, account.id)

    identifier = account.nis if role == 'siswa' else account.username
    new_jwt = generate_token(
        user_id=account.id,
        role=role,
        identifier=identifier,
        session_token=new_session
    )

    return jsonify({
        "success": True,
        "message": "2FA berhasil dinonaktifkan untuk akun Anda.",
        "two_factor_enabled": False,
        "token": new_jwt,
        "session_token": new_session
    })


@auth_bp.route('/api/auth/login_history', methods=['GET'])
@token_required
def get_login_history():
    """
    Mengembalikan riwayat aktivitas login/logout/pergantian sesi milik akun yang sedang aktif.
    """
    current_user = getattr(request, 'current_user', {}) or {}
    user_id = current_user.get('user_id')
    role = str(current_user.get('role', '')).strip().lower()
    limit = min(max(request.args.get('limit', 15, type=int), 5), 50)

    logs = (
        AuditLog.query
        .filter(
            AuditLog.user_id == user_id,
            AuditLog.role == role,
            AuditLog.action.in_(['LOGIN_SUCCESS', 'SESSION_OVERRIDDEN', 'LOGOUT'])
        )
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
        .all()
    )

    items = []
    latest_login_entry = None
    for idx, entry in enumerate(logs):
        if latest_login_entry is None and entry.action == 'LOGIN_SUCCESS':
            latest_login_entry = entry
        has_coords = entry.latitude is not None and entry.longitude is not None
        maps_url = (
            f"https://www.google.com/maps?q={entry.latitude:.6f},{entry.longitude:.6f}"
            if has_coords
            else None
        )
        items.append({
            "id": entry.id,
            "action": entry.action,
            "perangkat": entry.keterangan or "Perangkat Tidak Dikenal",
            "device_id": entry.target_id,
            "ip_address": entry.ip_address or "-",
            "latitude": entry.latitude,
            "longitude": entry.longitude,
            "lokasi": entry.lokasi,
            "maps_url": maps_url,
            "waktu": entry.created_at.strftime("%Y-%m-%d %H:%M:%S") if entry.created_at else None,
            "is_latest_login": idx == 0 and entry.action == 'LOGIN_SUCCESS',
        })

    curr_has_coords = (
        latest_login_entry is not None
        and latest_login_entry.latitude is not None
        and latest_login_entry.longitude is not None
    )
    curr_maps_url = (
        f"https://www.google.com/maps?q={latest_login_entry.latitude:.6f},{latest_login_entry.longitude:.6f}"
        if curr_has_coords
        else None
    )

    return jsonify({
        "success": True,
        "data": items,
        "current_session": {
            "perangkat": _parse_user_agent_summary(request.headers.get('User-Agent', '')),
            "ip_address": request.remote_addr or "127.0.0.1",
            "device_id": (request.headers.get("X-Device-ID") or request.headers.get("x-device-id") or "").strip() or None,
            "latitude": latest_login_entry.latitude if curr_has_coords else None,
            "longitude": latest_login_entry.longitude if curr_has_coords else None,
            "lokasi": latest_login_entry.lokasi if latest_login_entry else None,
            "maps_url": curr_maps_url,
        }
    }), 200


@auth_bp.route('/api/auth/login_location', methods=['POST'])
@token_required
def update_login_location():
    """
    Memperbarui titik koordinat lokasi & tautan Google Maps pada sesi login aktif pengguna
    (dikirim otomatis di latar belakang setelah login atau saat membuka tab Riwayat Login).
    """
    data = request.json or {}
    current_user = getattr(request, 'current_user', {}) or {}
    user_id = current_user.get('user_id')
    role = str(current_user.get('role', '')).strip().lower()
    client_ip = request.remote_addr or '127.0.0.1'

    lat_val, lon_val, lokasi_label = _resolve_login_location(
        data.get('latitude'), data.get('longitude'), client_ip
    )
    if lat_val is None or lon_val is None:
        return jsonify({
            "success": False,
            "message": "Koordinat lokasi tidak valid atau belum tersedia."
        }), 400

    try:
        latest_login = (
            AuditLog.query
            .filter(
                AuditLog.user_id == user_id,
                AuditLog.role == role,
                AuditLog.action == 'LOGIN_SUCCESS',
            )
            .order_by(AuditLog.created_at.desc())
            .first()
        )

        if latest_login:
            latest_login.latitude = lat_val
            latest_login.longitude = lon_val
            latest_login.lokasi = lokasi_label
            db.session.commit()
        else:
            actor_name = str(current_user.get('identifier') or "Pengguna")
            if role == 'siswa':
                s = Siswa.query.get(user_id)
                if s:
                    actor_name = f"{s.nama} ({s.nis})"
            else:
                u = User.query.get(user_id)
                if u:
                    actor_name = f"{u.nama} ({u.username})"
            record_audit_log(
                user_id=user_id,
                role=role,
                user_name=actor_name,
                action='LOGIN_SUCCESS',
                target_type='AuthSession',
                target_id=(request.headers.get("X-Device-ID") or "").strip() or None,
                details=_parse_user_agent_summary(request.headers.get('User-Agent', '')),
                ip_address=client_ip,
                latitude=lat_val,
                longitude=lon_val,
                lokasi=lokasi_label,
                auto_commit=True,
            )

        maps_url = f"https://www.google.com/maps?q={lat_val:.6f},{lon_val:.6f}"
        return jsonify({
            "success": True,
            "latitude": lat_val,
            "longitude": lon_val,
            "lokasi": lokasi_label,
            "maps_url": maps_url,
        }), 200
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e, "Gagal memperbarui lokasi login. Silakan coba lagi.")


@auth_bp.route('/api/auth/verify_password', methods=['POST'])
@token_required
def verify_current_password():
    """
    Memverifikasi kata sandi akun yang sedang login (misalnya untuk membuka
    Pengaturan Akun & Profil pada perangkat kiosk perpustakaan) tanpa memutar
    session token ataupun mencatat ulang riwayat login.
    """
    current_user = getattr(request, 'current_user', {})
    user_id = current_user.get('user_id')
    role = current_user.get('role')
    client_ip = request.remote_addr or '127.0.0.1'

    data = request.json or {}
    password = str(data.get('password', '')).strip()
    if not password:
        return jsonify({"success": False, "message": "Kata sandi wajib diisi."}), 400

    lock_key = f"verify_pw:{role}:{user_id}"
    is_locked, remaining = _check_account_locked(lock_key, ip_address=client_ip)
    if is_locked:
        minutes = max(1, (remaining + 59) // 60)
        return jsonify({
            "success": False,
            "message": f"Terlalu banyak percobaan salah. Silakan coba lagi dalam {minutes} menit."
        }), 429

    if role == 'siswa':
        account = Siswa.query.get(user_id)
        is_siswa_acc = True
    else:
        account = User.query.get(user_id)
        is_siswa_acc = False

    if not account:
        return jsonify({"success": False, "message": "Akun tidak ditemukan."}), 404

    if not verify_and_upgrade_password(account, password, is_siswa=is_siswa_acc):
        _record_failed_attempt(lock_key, ip_address=client_ip)
        return jsonify({"success": False, "message": "Kata sandi tidak sesuai."}), 401

    _clear_attempts(lock_key, ip_address=client_ip)
    try:
        db.session.commit()
    except Exception:
        db.session.rollback()

    return jsonify({"success": True, "message": "Kata sandi terverifikasi."}), 200


@auth_bp.route('/api/auth/logout', methods=['POST'])
@token_required
def logout():
    """
    Endpoint logout resmi untuk mengakhiri sesi aktif di server dan database.
    """
    current_user = getattr(request, 'current_user', {})
    user_id = current_user.get('user_id')
    role = current_user.get('role')
    client_ip = request.remote_addr or '127.0.0.1'
    ua_summary = _parse_user_agent_summary(request.headers.get('User-Agent', ''))

    try:
        actor_name = "Pengguna"
        is_perpus_logout = False
        if role == 'siswa':
            siswa = Siswa.query.get(user_id)
            if siswa:
                siswa.active_session_token = None
                actor_name = f"{siswa.nama} ({siswa.nis})"
        else:
            user = User.query.get(user_id)
            if user:
                user.active_session_token = None
                actor_name = f"{user.nama} ({user.username})"
                if user.role == "perpus":
                    user.active_device_id = None
                    is_perpus_logout = True

        record_audit_log(
            user_id=user_id,
            role=role,
            user_name=actor_name,
            action='LOGOUT',
            target_type='AuthSession',
            target_id=(request.headers.get("X-Device-ID") or "").strip() or None,
            details=ua_summary,
            ip_address=client_ip,
            auto_commit=False
        )

        db.session.commit()
        invalidate_account_cache(role, user_id)
        if is_perpus_logout:
            notify_data_changed("piket")
        return jsonify({"status": "success", "success": True, "message": "Berhasil keluar dan kunci perangkat dilepas."}), 200
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e, "Gagal logout. Silakan coba lagi.")










