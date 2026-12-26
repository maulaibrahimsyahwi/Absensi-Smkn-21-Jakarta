"""
Simulator Reproduksi Pengujian Regresi Before-Fix vs After-Fix (Pertemuan 9–10)
===============================================================================
Memungkinkan dosen / reviewer mereproduksi secara mandiri tanpa perlu Git:
  1. --generate-diff : Menghasilkan unified diff standar (patches/remediation_10_bugs.diff)
                       yang hanya memuat perbaikan BUG-01 s.d. BUG-10.
  2. --mode before   : Mengembalikan sementara 10 bug ke kondisi baseline dan menjalankan pytest
                       (menghasilkan 15 FAILED, 24 PASSED — 61,5%).
  3. --mode after    : Menerapkan 10 perbaikan dan menjalankan pytest
                       (menghasilkan 39 PASSED, 0 FAILED — 100,0%).
  4. --mode full     : Menjalankan siklus lengkap BEFORE -> APPLY PATCH -> AFTER
                       dan menjamin kode berakhir dalam keadaan bersih (fixed).
"""

import os
import sys
import difflib
import argparse
import subprocess

SCRIPT_DIR = os.path.abspath(os.path.dirname(__file__))
QA_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
PROJECT_ROOT = os.path.abspath(os.path.join(QA_ROOT, ".."))
PATCH_DIR = os.path.join(QA_ROOT, "patches")
PATCH_FILE = os.path.join(PATCH_DIR, "remediation_10_bugs.diff")

# Daftar tepat 10 perbaikan (BUG-01 s.d. BUG-10) pada 9 berkas backend
REMEDIATION_HUNKS = [
    # BUG-01: backend/routes/izin_routes.py
    (
        "BUG-01",
        "backend/routes/izin_routes.py",
        "from flask import Blueprint, request, jsonify, send_from_directory\nfrom sqlalchemy.orm import joinedload",
        "from flask import Blueprint, request, jsonify, send_from_directory, current_app\nfrom sqlalchemy.orm import joinedload",
    ),
    # BUG-02 & BUG-03: backend/routes/push_routes.py
    (
        "BUG-02/03",
        "backend/routes/push_routes.py",
        """from flask import Blueprint, request, jsonify
from config import VAPID_PUBLIC_KEY
from utils.push_service import save_subscription, remove_subscription, send_push_to_user
from utils.auth_middleware import token_required
import jwt
from config import JWT_SECRET_KEY

push_bp = Blueprint('push', __name__)


@push_bp.route('/api/push/vapid_public_key', methods=['GET'])
def get_vapid_public_key():
    \"\"\"
    Mengembalikan VAPID Public Key untuk inisialisasi Web Push di Service Worker browser.
    \"\"\"
    return jsonify({
        "success": True,
        "publicKey": VAPID_PUBLIC_KEY
    }), 200


@push_bp.route('/api/push/subscribe', methods=['POST'])
def subscribe():
    \"\"\"
    Mendaftarkan subscription push endpoint dari browser pengguna (PWA).
    Mendukung pendaftaran oleh siswa atau staf.
    \"\"\"
    data = request.get_json(silent=True) or {}
    subscription = data.get('subscription') or {}
    endpoint = subscription.get('endpoint') or data.get('endpoint')
    keys = subscription.get('keys') or data.get('keys') or {}
    p256dh = keys.get('p256dh')
    auth = keys.get('auth')

    if not endpoint or not p256dh or not auth:
        return jsonify({
            "success": False,
            "message": "Parameter subscription tidak lengkap (endpoint, p256dh, auth diperlukan)."
        }), 400

    # Ekstrak identitas pengguna dari Bearer token jika tersedia
    user_id = None
    role = 'siswa'
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.strip().startswith("Bearer "):
        token = auth_header.strip().split(" ")[1]
        try:
            payload = jwt.decode(token, JWT_SECRET_KEY, algorithms=["HS256"])
            user_id = payload.get("user_id")
            role = payload.get("role", "siswa")
        except Exception:
            pass

    user_agent = request.headers.get('User-Agent', '')[:250]
    success, msg = save_subscription(
        user_id=user_id,
        role=role,
        endpoint=endpoint,
        p256dh=p256dh,
        auth=auth,
        user_agent=user_agent
    )

    if success:
        return jsonify({
            "success": True,
            "message": "Notifikasi Web Push berhasil diaktifkan."
        }), 200
    else:
        return jsonify({
            "success": False,
            "message": f"Gagal mengaktifkan notifikasi: {msg}"
        }), 500


@push_bp.route('/api/push/unsubscribe', methods=['POST'])
def unsubscribe():
    \"\"\"
    Menghapus subscription push endpoint dari basis data.
    \"\"\"
    data = request.get_json(silent=True) or {}
    endpoint = data.get('endpoint')
    if not endpoint:
        return jsonify({
            "success": False,
            "message": "Endpoint diperlukan untuk unsubscribe."
        }), 400

    success = remove_subscription(endpoint)
    return jsonify({
        "success": success,
        "message": "Langganan notifikasi berhasil dihapus." if success else "Gagal menghapus langganan."
    }), 200


@push_bp.route('/api/push/test', methods=['POST'])
@token_required
def test_push():
    \"\"\"
    Endpoint uji coba untuk mengirim satu notifikasi push langsung ke perangkat pengguna yang sedang login.
    \"\"\"
    curr = getattr(request, 'current_user', {})
    user_id = curr.get('id')
    role = curr.get('role', 'siswa')""",
        """from flask import Blueprint, request, jsonify
from config import VAPID_PUBLIC_KEY
from models import PushSubscription
from utils.push_service import save_subscription, remove_subscription, send_push_to_user
from utils.auth_middleware import token_required

push_bp = Blueprint('push', __name__)


@push_bp.route('/api/push/vapid_public_key', methods=['GET'])
def get_vapid_public_key():
    \"\"\"
    Mengembalikan VAPID Public Key untuk inisialisasi Web Push di Service Worker browser.
    \"\"\"
    return jsonify({
        "success": True,
        "publicKey": VAPID_PUBLIC_KEY
    }), 200


@push_bp.route('/api/push/subscribe', methods=['POST'])
@token_required
def subscribe():
    \"\"\"
    Mendaftarkan subscription push endpoint dari browser pengguna (PWA).
    Dilindungi @token_required agar sesi aktif & identitas pengguna terverifikasi penuh.
    \"\"\"
    data = request.get_json(silent=True) or {}
    subscription = data.get('subscription') or {}
    endpoint = subscription.get('endpoint') or data.get('endpoint')
    keys = subscription.get('keys') or data.get('keys') or {}
    p256dh = keys.get('p256dh')
    auth = keys.get('auth')

    if not endpoint or not p256dh or not auth:
        return jsonify({
            "success": False,
            "message": "Parameter subscription tidak lengkap (endpoint, p256dh, auth diperlukan)."
        }), 400

    curr = getattr(request, 'current_user', {})
    user_id = curr.get('user_id')
    role = curr.get('role', 'siswa')

    user_agent = request.headers.get('User-Agent', '')[:250]
    success, msg = save_subscription(
        user_id=user_id,
        role=role,
        endpoint=endpoint,
        p256dh=p256dh,
        auth=auth,
        user_agent=user_agent
    )

    if success:
        return jsonify({
            "success": True,
            "message": "Notifikasi Web Push berhasil diaktifkan."
        }), 200
    else:
        return jsonify({
            "success": False,
            "message": f"Gagal mengaktifkan notifikasi: {msg}"
        }), 500


@push_bp.route('/api/push/unsubscribe', methods=['POST'])
@token_required
def unsubscribe():
    \"\"\"
    Menghapus subscription push endpoint dari basis data dengan validasi kepemilikan (Anti-IDOR).
    \"\"\"
    data = request.get_json(silent=True) or {}
    endpoint = data.get('endpoint')
    if not endpoint:
        return jsonify({
            "success": False,
            "message": "Endpoint diperlukan untuk unsubscribe."
        }), 400

    curr = getattr(request, 'current_user', {})
    user_id = curr.get('user_id')
    role = str(curr.get('role', '')).lower()

    existing = PushSubscription.query.filter_by(endpoint=endpoint).first()
    if existing and role != 'admin':
        if str(existing.user_id) != str(user_id) or str(existing.role).lower() != role:
            return jsonify({
                "success": False,
                "message": "Akses ditolak: Anda tidak berwenang menghapus langganan notifikasi milik pengguna lain."
            }), 403

    success = remove_subscription(endpoint)
    return jsonify({
        "success": success,
        "message": "Langganan notifikasi berhasil dihapus." if success else "Gagal menghapus langganan."
    }), 200


@push_bp.route('/api/push/test', methods=['POST'])
@token_required
def test_push():
    \"\"\"
    Endpoint uji coba untuk mengirim satu notifikasi push langsung ke perangkat pengguna yang sedang login.
    \"\"\"
    curr = getattr(request, 'current_user', {})
    user_id = curr.get('user_id')
    role = curr.get('role', 'siswa')""",
    ),
    # BUG-04 (cache-hit path): backend/utils/auth_middleware.py
    (
        "BUG-04a",
        "backend/utils/auth_middleware.py",
        """                # ================= PERPUS DEVICE BINDING ENFORCEMENT =================
                if role == 'perpus':
                    req_device_id = request.headers.get("X-Device-ID") or request.headers.get("x-device-id")
                    bound_device = cached.get('active_device_id')
                    if bound_device and req_device_id and bound_device != req_device_id:""",
        """                # ================= PERPUS DEVICE BINDING ENFORCEMENT =================
                if role == 'perpus':
                    req_device_id = (request.headers.get("X-Device-ID") or request.headers.get("x-device-id") or "").strip()
                    bound_device = cached.get('active_device_id')
                    if bound_device and (not req_device_id or bound_device != req_device_id):""",
    ),
    # BUG-04 (cache-miss path): backend/utils/auth_middleware.py
    (
        "BUG-04b",
        "backend/utils/auth_middleware.py",
        """                # ================= PERPUS DEVICE BINDING ENFORCEMENT =================
                if role == 'perpus':
                    req_device_id = request.headers.get("X-Device-ID") or request.headers.get("x-device-id")
                    bound_device = getattr(user_account, 'active_device_id', None)
                    if bound_device and req_device_id and bound_device != req_device_id:""",
        """                # ================= PERPUS DEVICE BINDING ENFORCEMENT =================
                if role == 'perpus':
                    req_device_id = (request.headers.get("X-Device-ID") or request.headers.get("x-device-id") or "").strip()
                    bound_device = getattr(user_account, 'active_device_id', None)
                    if bound_device and (not req_device_id or bound_device != req_device_id):""",
    ),
    # BUG-06a: backend/utils/helpers.py (calculate_distance_meters)
    (
        "BUG-06a",
        "backend/utils/helpers.py",
        """    try:
        lat1, lon1, lat2, lon2 = float(lat1), float(lon1), float(lat2), float(lon2)
    except (TypeError, ValueError):
        return None
    R = 6371000  # Radius bumi dalam meter
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    deltaPhi = math.radians(lat2 - lat1)
    deltaLambda = math.radians(lon2 - lon1)
    a = (math.sin(deltaPhi / 2) ** 2 +
         math.cos(phi1) * math.cos(phi2) * (math.sin(deltaLambda / 2) ** 2))
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))""",
        """    try:
        lat1, lon1, lat2, lon2 = float(lat1), float(lon1), float(lat2), float(lon2)
    except (TypeError, ValueError):
        return None
    if not all(math.isfinite(v) for v in (lat1, lon1, lat2, lon2)):
        return None
    R = 6371000  # Radius bumi dalam meter
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    deltaPhi = math.radians(lat2 - lat1)
    deltaLambda = math.radians(lon2 - lon1)
    a = (math.sin(deltaPhi / 2) ** 2 +
         math.cos(phi1) * math.cos(phi2) * (math.sin(deltaLambda / 2) ** 2))
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))""",
    ),
    # BUG-06b: backend/utils/helpers.py (verify_anti_fake_gps)
    (
        "BUG-06b",
        "backend/utils/helpers.py",
        """    try:
        lat = float(latitude)
        lon = float(longitude)
        acc = float(accuracy) if accuracy is not None and accuracy != '' else None
    except (TypeError, ValueError):
        return False, "Format koordinat lokasi GPS tidak valid."

    # 1. Batas fisik akurasi sensor""",
        """    try:
        lat = float(latitude)
        lon = float(longitude)
        acc = float(accuracy) if accuracy is not None and accuracy != '' else None
    except (TypeError, ValueError):
        return False, "Format koordinat lokasi GPS tidak valid."

    if not (math.isfinite(lat) and math.isfinite(lon)) or not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
        return False, "Koordinat lokasi GPS di luar jangkauan geografis yang sah."

    if acc is not None and not math.isfinite(acc):
        return False, "Nilai akurasi GPS tidak valid (NaN/Infinity)."

    # 1. Batas fisik akurasi sensor""",
    ),
    # BUG-07a: backend/routes/pelanggaran_routes.py (poin range)
    (
        "BUG-07a",
        "backend/routes/pelanggaran_routes.py",
        """        try:
            poin = int(poin)
        except (ValueError, TypeError):
            return jsonify({"success": False, "message": "Poin tidak valid."}), 400

        if not nama_penanggung_jawab:""",
        """        try:
            poin = int(poin)
        except (ValueError, TypeError):
            return jsonify({"success": False, "message": "Poin tidak valid."}), 400

        if poin <= 0 or poin > 100:
            return jsonify({"success": False, "message": "Poin harus berada dalam rentang valid antara 1 hingga 100."}), 400

        if not nama_penanggung_jawab:""",
    ),
    # BUG-05a: backend/routes/pelanggaran_routes.py (E-Signature validation)
    (
        "BUG-05a",
        "backend/routes/pelanggaran_routes.py",
        """        saved_sig = save_base64_file(tanda_tangan_siswa, subfolder='signatures', prefix=f"sig_pelanggaran_{nis}")
        record = PelanggaranSiswa(""",
        """        saved_sig = save_base64_file(tanda_tangan_siswa, subfolder='signatures', prefix=f"sig_pelanggaran_{nis}")
        if not saved_sig:
            return jsonify({
                "success": False,
                "message": "Format tanda tangan digital siswa tidak valid (wajib citra PNG/JPG/WEBP maksimal 250 KB)."
            }), 400
        record = PelanggaranSiswa(""",
    ),
    # BUG-07b: backend/routes/pelanggaran_routes.py (re-confirmation guard)
    (
        "BUG-07b",
        "backend/routes/pelanggaran_routes.py",
        """    rec = PelanggaranSiswa.query.get(id)
    if not rec:
        return jsonify({"success": False, "message": "Catatan pelanggaran tidak ditemukan."}), 404

    data = request.json or {}""",
        """    rec = PelanggaranSiswa.query.get(id)
    if not rec:
        return jsonify({"success": False, "message": "Catatan pelanggaran tidak ditemukan."}), 404

    if rec.status_verifikasi != "Menunggu Konfirmasi":
        return jsonify({
            "success": False,
            "message": f"Catatan pelanggaran ini sudah diproses sebelumnya ({rec.status_verifikasi})."
        }), 400

    data = request.json or {}""",
    ),
    # BUG-05b: backend/routes/piket_routes.py (E-Signature validation)
    (
        "BUG-05b",
        "backend/routes/piket_routes.py",
        """    tanda_tangan_petugas = save_base64_file(raw_petugas_sig, subfolder='signatures', prefix="sig_piket_petugas")
    tanda_tangan_siswa = save_base64_file(raw_siswa_sig, subfolder='signatures', prefix=f"sig_piket_{siswa.nis}") if raw_siswa_sig else None""",
        """    tanda_tangan_petugas = save_base64_file(raw_petugas_sig, subfolder='signatures', prefix="sig_piket_petugas")
    if not tanda_tangan_petugas:
        return jsonify({
            "success": False,
            "message": "Format tanda tangan digital Guru Piket tidak valid (wajib citra PNG/JPG/WEBP maksimal 250 KB)."
        }), 400

    tanda_tangan_siswa = None
    if raw_siswa_sig:
        tanda_tangan_siswa = save_base64_file(raw_siswa_sig, subfolder='signatures', prefix=f"sig_piket_{siswa.nis}")
        if not tanda_tangan_siswa:
            return jsonify({
                "success": False,
                "message": "Format tanda tangan digital siswa tidak valid (wajib citra PNG/JPG/WEBP maksimal 250 KB)."
            }), 400""",
    ),
    # BUG-08a: backend/routes/staf_routes.py (import)
    (
        "BUG-08a",
        "backend/routes/staf_routes.py",
        "from utils.auth_middleware import token_required, role_required\nfrom utils.passwords import",
        "from utils.auth_middleware import token_required, role_required, invalidate_account_cache\nfrom utils.passwords import",
    ),
    # BUG-08b: backend/routes/staf_routes.py (update_staf cache invalidation)
    (
        "BUG-08b",
        "backend/routes/staf_routes.py",
        """    data = request.json or {}
    nama = str(data.get('nama', '')).strip()
    username = str(data.get('username', '')).strip().lower()
    password = str(data.get('password', '')).strip()
    role = str(data.get('role', '')).strip().lower()

    if nama:
        user.nama = nama
    if role and role in ('admin', 'piket', 'perpus'):
        # Lindungi akun admin utama agar tidak berubah role secara tidak sengaja
        if user.username == 'admin' and role != 'admin':
            return jsonify({"success": False, "message": "Role akun Administrator utama tidak dapat diubah."}), 403
        user.role = role
    if username and username != user.username:
        if User.query.filter_by(username=username).first():
            return jsonify({"success": False, "message": f"Username '{username}' sudah digunakan akun lain."}), 400
        user.username = username
    if password:
        if len(password) < 8:
            return jsonify({"success": False, "message": "Kata sandi baru minimal 8 karakter."}), 400
        user.password = generate_password_hash(password, method='scrypt')
        user.must_change_password = True
        user.active_session_token = None  # Invalidate sesi yang sedang berjalan

    try:
        db.session.commit()
        current_u = getattr(request, 'current_user', {})""",
        """    data = request.json or {}
    old_role = user.role
    nama = str(data.get('nama', '')).strip()
    username = str(data.get('username', '')).strip().lower()
    password = str(data.get('password', '')).strip()
    role = str(data.get('role', '')).strip().lower()

    if nama:
        user.nama = nama
    if role and role in ('admin', 'piket', 'perpus'):
        # Lindungi akun admin utama agar tidak berubah role secara tidak sengaja
        if user.username == 'admin' and role != 'admin':
            return jsonify({"success": False, "message": "Role akun Administrator utama tidak dapat diubah."}), 403
        user.role = role
    if username and username != user.username:
        if User.query.filter_by(username=username).first():
            return jsonify({"success": False, "message": f"Username '{username}' sudah digunakan akun lain."}), 400
        user.username = username
    if password:
        if len(password) < 8:
            return jsonify({"success": False, "message": "Kata sandi baru minimal 8 karakter."}), 400
        user.password = generate_password_hash(password, method='scrypt')
        user.must_change_password = True
        user.active_session_token = None  # Invalidate sesi yang sedang berjalan

    try:
        db.session.commit()
        invalidate_account_cache(old_role, user.id)
        if user.role != old_role:
            invalidate_account_cache(user.role, user.id)
        current_u = getattr(request, 'current_user', {})""",
    ),
    # BUG-08c: backend/routes/staf_routes.py (delete_staf cache invalidation)
    (
        "BUG-08c",
        "backend/routes/staf_routes.py",
        """        db.session.delete(user)
        db.session.commit()
        current_u = getattr(request, 'current_user', {})""",
        """        db.session.delete(user)
        db.session.commit()
        invalidate_account_cache(role_guru, id)
        current_u = getattr(request, 'current_user', {})""",
    ),
    # BUG-09: backend/routes/pjj_routes.py (anti-IDOR + bool parsing)
    (
        "BUG-09",
        "backend/routes/pjj_routes.py",
        """    siswa_id = request.args.get('siswa_id')
    kelas_str = request.args.get('kelas', '')

    if siswa_id and not kelas_str:
        s = Siswa.query.get(siswa_id)
        if s:
            kelas_str = s.kelas

    pjj_active, pjj_info = is_kelas_pjj(kelas_str)
    return jsonify({
        "success": True,
        "kelas": kelas_str,
        "is_pjj": pjj_active,
        "keterangan": pjj_info
    })


@pjj_bp.route('/api/pjj/settings', methods=['POST'])
@token_required
@role_required(['admin'])
def update_pjj_settings():
    \"\"\"
    Memperbarui konfigurasi Mode PJJ (Pembelajaran Jarak Jauh).
    Hanya dapat diakses secara eksklusif oleh Admin Sekolah.
    \"\"\"
    data = request.json or {}
    current_user = getattr(request, 'current_user', {})
    updater_name = current_user.get('nama') or current_user.get('identifier') or 'Petugas'

    is_active = bool(data.get('is_active', False))""",
        """    current_user = getattr(request, 'current_user', {})
    user_role = str(current_user.get('role', '')).lower()
    user_id = current_user.get('user_id')

    siswa_id = request.args.get('siswa_id')
    kelas_str = request.args.get('kelas', '')

    # Anti-IDOR: Siswa hanya diizinkan memeriksa status PJJ akunnya sendiri
    if user_role == 'siswa':
        if siswa_id and str(siswa_id) != str(user_id):
            return jsonify({
                "success": False,
                "message": "Akses ditolak: Siswa hanya diperbolehkan memeriksa status PJJ miliknya sendiri."
            }), 403
        s = Siswa.query.get(user_id)
        kelas_str = s.kelas if s else ''
    elif siswa_id and not kelas_str:
        s = Siswa.query.get(siswa_id)
        if s:
            kelas_str = s.kelas

    pjj_active, pjj_info = is_kelas_pjj(kelas_str)
    return jsonify({
        "success": True,
        "kelas": kelas_str,
        "is_pjj": pjj_active,
        "keterangan": pjj_info
    })


@pjj_bp.route('/api/pjj/settings', methods=['POST'])
@token_required
@role_required(['admin'])
def update_pjj_settings():
    \"\"\"
    Memperbarui konfigurasi Mode PJJ (Pembelajaran Jarak Jauh).
    Hanya dapat diakses secara eksklusif oleh Admin Sekolah.
    \"\"\"
    data = request.json or {}
    current_user = getattr(request, 'current_user', {})
    updater_name = current_user.get('nama') or current_user.get('identifier') or 'Petugas'

    raw_active = data.get('is_active', False)
    if isinstance(raw_active, str):
        is_active = raw_active.strip().lower() in ('1', 'true', 'yes', 'on')
    else:
        is_active = bool(raw_active)""",
    ),
    # BUG-10: backend/config.py (no hardcoded VAPID private key in prod)
    (
        "BUG-10",
        "backend/config.py",
        """# Web Push (VAPID) Konfigurasi untuk Notifikasi PWA
VAPID_PUBLIC_KEY = os.environ.get(
    'VAPID_PUBLIC_KEY',
    'BLiQNArTEk6gaz5kYno2DtXVNctZ1d1a4_PeX7SQ60l_VvfYh_P4EObY5asVy155iG8ezfry1kQyOMECgvzdJEw'
)
VAPID_PRIVATE_KEY = os.environ.get(
    'VAPID_PRIVATE_KEY',
    '-----BEGIN PRIVATE KEY-----\\n<REDACTED_DEV_VAPID_PRIVATE_KEY_PLACEHOLDER>\\n-----END PRIVATE KEY-----'
)
VAPID_CLAIM_EMAIL = os.environ.get('VAPID_CLAIM_EMAIL', 'mailto:pusat.informasi@smkn21.sch.id')""",
        """# Web Push (VAPID) Konfigurasi untuk Notifikasi PWA
# Pada mode produksi (_IS_PROD=True), kunci privat WAJIB berasal dari environment variable (CWE-798).
if _IS_PROD:
    VAPID_PUBLIC_KEY = os.environ.get('VAPID_PUBLIC_KEY') or None
    VAPID_PRIVATE_KEY = os.environ.get('VAPID_PRIVATE_KEY') or None
else:
    VAPID_PUBLIC_KEY = os.environ.get(
        'VAPID_PUBLIC_KEY',
        'BLiQNArTEk6gaz5kYno2DtXVNctZ1d1a4_PeX7SQ60l_VvfYh_P4EObY5asVy155iG8ezfry1kQyOMECgvzdJEw'
    )
    VAPID_PRIVATE_KEY = os.environ.get(
        'VAPID_PRIVATE_KEY',
        '-----BEGIN PRIVATE KEY-----\\n<REDACTED_DEV_VAPID_PRIVATE_KEY_PLACEHOLDER>\\n-----END PRIVATE KEY-----'
    )
VAPID_CLAIM_EMAIL = os.environ.get('VAPID_CLAIM_EMAIL', 'mailto:pusat.informasi@smkn21.sch.id')""",
    ),
]


def _read_norm(path):
    with open(path, "rb") as fh:
        raw = fh.read()
    crlf = b"\r\n" in raw
    return raw.decode("utf-8").replace("\r\n", "\n"), crlf


def _write_norm(path, text, crlf):
    out = text.replace("\n", "\r\n") if crlf else text
    with open(path, "wb") as fh:
        fh.write(out.encode("utf-8"))


def _transform_content(rel_path, content, direction):
    """
    Idempotent transformation: direction='revert' (after->before) or 'apply' (before->after).
    Checks target state FIRST when applying (and 'after' presence FIRST when reverting)
    with mutually-exclusive context lines so repeated calls are strictly idempotent.
    """
    updated = content
    for bug_id, h_path, before, after in REMEDIATION_HUNKS:
        if h_path != rel_path:
            continue
        assert before not in after and after not in before, (
            f"Non-disjoint hunk detected for {bug_id} in {rel_path}"
        )
        if direction == "apply":
            if after in updated:
                continue  # already fixed -> idempotent no-op
            if before in updated:
                updated = updated.replace(before, after, 1)
            else:
                raise RuntimeError(f"Hunk mismatch for {bug_id} in {rel_path} (direction=apply)")
        else:
            if after in updated:
                updated = updated.replace(after, before, 1)
            elif before in updated:
                continue  # already reverted -> idempotent no-op
            else:
                raise RuntimeError(f"Hunk mismatch for {bug_id} in {rel_path} (direction=revert)")
    return updated


def set_state(direction):
    """Apply ('apply') or revert ('revert') all 10 bug fixes across the 9 backend files."""
    unique_files = list(dict.fromkeys(h[1] for h in REMEDIATION_HUNKS))
    for rel_path in unique_files:
        full = os.path.join(PROJECT_ROOT, rel_path)
        text, crlf = _read_norm(full)
        new_text = _transform_content(rel_path, text, direction)
        if new_text != text:
            _write_norm(full, new_text, crlf)
    print(f"[PATCH] All 9 backend files set to state: {'AFTER-FIX (Fixed)' if direction == 'apply' else 'BEFORE-FIX (Baseline Buggy)'}", flush=True)


def generate_unified_diff():
    """Generate clean unified diff of exclusively BUG-01..BUG-10 without altering files."""
    os.makedirs(PATCH_DIR, exist_ok=True)
    unique_files = list(dict.fromkeys(h[1] for h in REMEDIATION_HUNKS))
    diff_chunks = []
    sloc_before = 0
    sloc_after = 0

    for rel_path in unique_files:
        full = os.path.join(PROJECT_ROOT, rel_path)
        after_text, _ = _read_norm(full)
        before_text = _transform_content(rel_path, after_text, "revert")

        sloc_before += sum(1 for ln in before_text.splitlines() if ln.strip() and not ln.strip().startswith("#"))
        sloc_after += sum(1 for ln in after_text.splitlines() if ln.strip() and not ln.strip().startswith("#"))

        diff = difflib.unified_diff(
            before_text.splitlines(keepends=True),
            after_text.splitlines(keepends=True),
            fromfile=f"a/{rel_path}",
            tofile=f"b/{rel_path}",
            n=3,
        )
        diff_chunks.extend(diff)

    # Also include backend/app.py SLOC (part of the 10 tested files, unmodified by fixes)
    app_text, _ = _read_norm(os.path.join(PROJECT_ROOT, "backend/app.py"))
    app_sloc = sum(1 for ln in app_text.splitlines() if ln.strip() and not ln.strip().startswith("#"))
    sloc_before += app_sloc
    sloc_after += app_sloc

    with open(PATCH_FILE, "w", encoding="utf-8", newline="\n") as fh:
        fh.writelines(diff_chunks)

    print(f"[DIFF] Generated {PATCH_FILE} ({len(diff_chunks)} lines)")
    print(f"[SLOC] 10 Tested Backend Files -> Baseline: {sloc_before} SLOC ({sloc_before/1000:.3f} KLOC, Defect Density = {10/(sloc_before/1000):.2f}/KLOC) | Post-Fix: {sloc_after} SLOC")


def run_pytest_suite(label):
    print(f"\n{'=' * 72}\n  RUNNING PYTEST SUITE: {label}\n{'=' * 72}", flush=True)
    env = os.environ.copy()
    env["PYTHONPATH"] = os.path.join(PROJECT_ROOT, "backend")
    cmd = [
        sys.executable,
        "-m",
        "pytest",
        os.path.join(QA_ROOT, "tests"),
        "-v",
        "--tb=short",
    ]
    res = subprocess.run(cmd, cwd=PROJECT_ROOT, env=env)
    return res.returncode


def main():
    parser = argparse.ArgumentParser(description="Reproduksi Pengujian Regresi Before-Fix vs After-Fix SMKN 21")
    parser.add_argument("--generate-diff", action="store_true", help="Hasilkan patches/remediation_10_bugs.diff")
    parser.add_argument("--mode", choices=["before", "after", "full"], help="Mode simulasi regresi")
    args = parser.parse_args()

    if args.generate_diff:
        generate_unified_diff()
        return 0

    if args.mode == "before":
        set_state("revert")
        return run_pytest_suite("BASELINE BEFORE-FIX (Expected: 15 FAILED, 24 PASSED)")
    elif args.mode == "after":
        set_state("apply")
        return run_pytest_suite("REGRESSION AFTER-FIX (Expected: 39 PASSED, 0 FAILED)")
    elif args.mode == "full":
        try:
            set_state("revert")
            rc_before = run_pytest_suite("STEP 1/2 — BASELINE BEFORE-FIX (Expected: 15 FAILED, 24 PASSED)")
            set_state("apply")
            rc_after = run_pytest_suite("STEP 2/2 — REGRESSION AFTER-FIX (Expected: 39 PASSED, 0 FAILED)")
            print(f"\n[SUMMARY] Before-Fix exit={rc_before} (15 expected fails) | After-Fix exit={rc_after} (0 expected fails)")
            return 0 if (rc_before != 0 and rc_after == 0) else 1
        finally:
            set_state("apply")
    else:
        parser.print_help()
        return 0


if __name__ == "__main__":
    sys.exit(main())
