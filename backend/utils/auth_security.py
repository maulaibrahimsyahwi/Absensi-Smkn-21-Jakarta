import threading
import time as time_module
from collections import defaultdict
from werkzeug.security import generate_password_hash, check_password_hash
from models import db

# Account lockout tracking (in-memory, thread-safe dengan lock untuk 16 worker threads Waitress)
_attempts_lock = threading.Lock()
_login_attempts = defaultdict(list)
MAX_LOGIN_ATTEMPTS = 5              # Batas percobaan per (username + IP)
MAX_LOGIN_ATTEMPTS_PER_IP = 5       # Max gagal per kombinasi (username + IP)
MAX_LOGIN_ATTEMPTS_GLOBAL = 10      # Max gagal total untuk 1 akun dari seluruh IP (anti rotating-IP brute-force)
MAX_LOGIN_ATTEMPTS_IP_ONLY = 25     # Max gagal total dari 1 IP ke berbagai akun (anti credential spraying)
LOCKOUT_DURATION_SECONDS = 900      # 15 menit


def _get_lockout_key(username, ip_address=None):
    """Membuat kunci unik berbasis username dan IP address agar mencegah DoS lockout antar perangkat."""
    u = str(username).strip().lower()
    if ip_address:
        return f"pair:{u}:{str(ip_address).strip()}"
    return f"user:{u}"


def check_account_locked(username, ip_address=None):
    """
    Memeriksa apakah akun/IP terkunci akibat terlalu banyak percobaan login gagal berturut-turut.
    Mencegah:
    1. Brute-force terfokus dari 1 IP (limit 5 kali).
    2. Distributed / rotating IP brute-force ke 1 akun target (limit 10 kali).
    3. Password spraying dari 1 IP ke banyak akun berbeda (limit 25 kali).
    Mengembalikan tuple: (is_locked: bool, remaining_seconds: int)
    """
    now = time_module.time()
    u = str(username).strip().lower()
    ip = str(ip_address).strip() if ip_address else ""

    with _attempts_lock:
        # 1. Pengecekan kombinasi username + IP
        if ip:
            pair_key = f"pair:{u}:{ip}"
            _login_attempts[pair_key] = [
                t for t in _login_attempts[pair_key] if now - t < LOCKOUT_DURATION_SECONDS
            ]
            if len(_login_attempts[pair_key]) >= MAX_LOGIN_ATTEMPTS_PER_IP:
                remaining = int(LOCKOUT_DURATION_SECONDS - (now - _login_attempts[pair_key][0]))
                return True, max(1, remaining)

        # 2. Pengecekan akun target secara global dari seluruh IP (anti botnet / IP spoofing)
        user_key = f"user:{u}"
        _login_attempts[user_key] = [
            t for t in _login_attempts[user_key] if now - t < LOCKOUT_DURATION_SECONDS
        ]
        if len(_login_attempts[user_key]) >= MAX_LOGIN_ATTEMPTS_GLOBAL:
            remaining = int(LOCKOUT_DURATION_SECONDS - (now - _login_attempts[user_key][0]))
            return True, max(1, remaining)

        # 3. Pengecekan IP secara global untuk mencegah credential spraying
        if ip:
            ip_key = f"ip:{ip}"
            _login_attempts[ip_key] = [
                t for t in _login_attempts[ip_key] if now - t < LOCKOUT_DURATION_SECONDS
            ]
            if len(_login_attempts[ip_key]) >= MAX_LOGIN_ATTEMPTS_IP_ONLY:
                remaining = int(LOCKOUT_DURATION_SECONDS - (now - _login_attempts[ip_key][0]))
                return True, max(1, remaining)

    return False, 0


def _prune_expired_attempts():
    """Membersihkan entri percobaan login yang sudah kedaluwarsa (harus dipanggil di dalam _attempts_lock)."""
    now = time_module.time()
    keys_to_remove = []
    for k, timestamps in list(_login_attempts.items()):
        valid = [t for t in timestamps if now - t < LOCKOUT_DURATION_SECONDS]
        if not valid:
            keys_to_remove.append(k)
        else:
            _login_attempts[k] = valid
    for k in keys_to_remove:
        _login_attempts.pop(k, None)


def record_failed_attempt(username, ip_address=None):
    """Mencatat stempel waktu percobaan login yang gagal pada tingkat pasangan, akun, dan IP."""
    now = time_module.time()
    u = str(username).strip().lower()
    ip = str(ip_address).strip() if ip_address else ""

    with _attempts_lock:
        if len(_login_attempts) > 2000:
            _prune_expired_attempts()
        if ip:
            _login_attempts[f"pair:{u}:{ip}"].append(now)
            _login_attempts[f"ip:{ip}"].append(now)
        _login_attempts[f"user:{u}"].append(now)


def clear_login_attempts(username, ip_address=None):
    """Menghapus rekaman percobaan gagal untuk akun tersebut setelah login berhasil."""
    u = str(username).strip().lower()
    ip = str(ip_address).strip() if ip_address else ""
    with _attempts_lock:
        if ip:
            _login_attempts.pop(f"pair:{u}:{ip}", None)
        _login_attempts.pop(f"user:{u}", None)
        _login_attempts.pop(u, None)


def verify_and_upgrade_password(account, input_pass, is_siswa=False):
    """
    Memverifikasi kata sandi dengan backward-compatibility:
    - Jika sudah ter-hash (scrypt/pbkdf2/bcrypt), gunakan check_password_hash.
    - Jika masih plaintext warisan lama, verifikasi teks lalu otomatis migrasi ke hash scrypt.
    """
    stored_pass = getattr(account, 'password', None)
    if is_siswa and not stored_pass:
        stored_pass = account.nis
    if not stored_pass or not input_pass:
        return False

    if stored_pass.startswith(('scrypt:', 'pbkdf2:', 'bcrypt:')):
        return check_password_hash(stored_pass, input_pass)

    # Legacy plaintext match
    if stored_pass == input_pass:
        try:
            account.password = generate_password_hash(input_pass, method='scrypt')
            db.session.commit()
        except Exception as e:
            db.session.rollback()
            print(f"[SECURITY] Gagal meng-upgrade password hash: {e}")
        return True

    return False

