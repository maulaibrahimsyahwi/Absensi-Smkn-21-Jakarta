import os
import secrets
from datetime import datetime, time, timezone, timedelta
from dotenv import load_dotenv

# Zona Waktu Resmi Indonesia Barat (WIB = UTC+7)
WIB = timezone(timedelta(hours=7))

def now_wib():
    """Mengembalikan datetime naive waktu saat ini dalam zona WIB (UTC+7)."""
    return datetime.now(WIB).replace(tzinfo=None)

def today_wib():
    """Mengembalikan date waktu saat ini dalam zona WIB (UTC+7)."""
    return now_wib().date()

# Direktori dasar backend
BASE_DIR = os.path.abspath(os.path.dirname(__file__))

# Muat variabel lingkungan dari file .env jika ada
load_dotenv(os.path.join(BASE_DIR, '.env'))

# Konfigurasi Database Utama: 100% PostgreSQL (Supabase High-Concurrency Pooler)
_raw_db_url = os.environ.get('DATABASE_URL', '').strip()
if not _raw_db_url:
    raise RuntimeError(
        "CRITICAL CONFIG ERROR: DATABASE_URL environment variable is not set! "
        "Pastikan file backend/.env telah dibuat dan memiliki variabel DATABASE_URL."
    )

if _raw_db_url.startswith('postgres://'):
    _raw_db_url = _raw_db_url.replace('postgres://', 'postgresql://', 1)

# Pastikan driver PostgreSQL terpasang (psycopg2 atau pg8000)
if _raw_db_url.startswith('postgresql://') and '+pg8000' not in _raw_db_url and '+psycopg' not in _raw_db_url:
    try:
        import psycopg2  # noqa: F401
    except Exception:
        # Gunakan pg8000 jika psycopg2 tidak tersedia / DLL diblokir oleh OS
        _raw_db_url = _raw_db_url.replace('postgresql://', 'postgresql+pg8000://', 1)

# Jika menggunakan Supabase Pooler pada port 5432 (Session Mode max 15 klien),
# alihkan otomatis ke port 6543 (Transaction Mode) agar anti-freeze dan mendukung ribuan request konkuren
from urllib.parse import urlsplit as _urlsplit, urlunsplit as _urlunsplit
try:
    _parsed_db = _urlsplit(_raw_db_url)
    _db_host = (_parsed_db.hostname or "").lower()
    if (
        (_db_host == "pooler.supabase.com" or _db_host.endswith(".pooler.supabase.com"))
        and _parsed_db.port == 5432
    ):
        _userinfo = ""
        if _parsed_db.username is not None:
            _userinfo = _parsed_db.username
            if _parsed_db.password is not None:
                _userinfo += f":{_parsed_db.password}"
            _userinfo += "@"
        _new_netloc = f"{_userinfo}{_parsed_db.hostname}:6543"
        _raw_db_url = _urlunsplit((
            _parsed_db.scheme,
            _new_netloc,
            _parsed_db.path,
            _parsed_db.query,
            _parsed_db.fragment,
        ))
except ValueError:
    pass

# Larang keras penggunaan SQLite di seluruh level aplikasi
if 'sqlite' in _raw_db_url.lower():
    raise RuntimeError("CRITICAL DATABASE CONFIG ERROR: SQLite telah dihapus dari sistem SMKN 21. Harap gunakan PostgreSQL!")

SQLALCHEMY_DATABASE_URI = _raw_db_url
SQLALCHEMY_TRACK_MODIFICATIONS = False

# Connection Pool untuk PostgreSQL / Supabase Transaction Mode Pooler (Port 6543)
# Dioptimalkan untuk beban puncak 1.000+ siswa (anti-freeze, hemat network RTT, fail-fast)
_connect_args = {}
if '+pg8000' not in _raw_db_url:
    _connect_args = {
        "connect_timeout": 5,
        "options": "-c statement_timeout=8000",
        "keepalives": 1,
        "keepalives_idle": 30,
        "keepalives_interval": 10,
        "keepalives_count": 5,
    }

SQLALCHEMY_ENGINE_OPTIONS = {
    "pool_size": 20,       # Sesuaikan >= jumlah worker threads (16) agar thread tidak antre di pool lokal
    "max_overflow": 20,
    "pool_recycle": 180,   # Recycle tiap 3 menit sebelum diputus idle oleh Supavisor / PgBouncer
    "pool_pre_ping": False, # Matikan SELECT 1 pre-ping untuk menghemat 1 network RTT (~20ms) per request di jam sibuk
    "pool_timeout": 10,    # Fail-fast (10s) daripada menggantung worker thread selama 30s
    "connect_args": _connect_args,
}


# Pastikan zona waktu proses backend berjalan di Asia/Jakarta (WIB) jika didukung OS
try:
    import time as _py_time
    if hasattr(_py_time, 'tzset'):
        os.environ['TZ'] = 'Asia/Jakarta'
        _py_time.tzset()
except Exception:
    pass

# Kunci Rahasia Keamanan Aplikasi & JWT Signing
_FLASK_ENV = os.environ.get('FLASK_ENV', 'development').lower()
_IS_PROD = _FLASK_ENV == 'production' or os.environ.get('PRODUCTION', '0') == '1'

if _IS_PROD:
    _sec = os.environ.get('SECRET_KEY')
    _jwt_sec = os.environ.get('JWT_SECRET_KEY')
    if not _sec or len(_sec) < 32:
        raise RuntimeError("CRITICAL SECURITY ERROR: SECRET_KEY environment variable (min 32 chars) MUST be set in production mode!")
    if not _jwt_sec or len(_jwt_sec) < 32:
        raise RuntimeError("CRITICAL SECURITY ERROR: JWT_SECRET_KEY environment variable (min 32 chars) MUST be set in production mode!")
    SECRET_KEY = _sec
    JWT_SECRET_KEY = _jwt_sec
else:
    # Mode development / testing lokal
    SECRET_KEY = os.environ.get('SECRET_KEY') or secrets.token_hex(32)
    JWT_SECRET_KEY = os.environ.get('JWT_SECRET_KEY', SECRET_KEY)

# Konfigurasi Reverse Proxy (Nginx)
# Default False (0): Hanya aktifkan jika backend berada di belakang reverse proxy terpercaya (misal Nginx)
# yang me-rewrite header X-Forwarded-* dan membuang header palsu dari klien luar (anti-spoofing).
BEHIND_PROXY = os.environ.get('BEHIND_PROXY', '0').lower() in ('1', 'true', 'yes')

# Konfigurasi Keamanan CORS (Izinkan domain yang ditentukan di .env atau dev server lokal)
_cors_env = os.environ.get('CORS_ORIGINS', 'http://localhost:5173,http://127.0.0.1:5173')
CORS_ORIGINS = [orig.strip() for orig in _cors_env.split(',') if orig.strip()]

# Titik Koordinat Resmi SMKN 21 Jakarta & Batas Geofencing
SEKOLAH_LATITUDE = -6.1587
SEKOLAH_LONGITUDE = 106.8550
MAX_RADIUS_SEKOLAH = 50  # Radius toleransi cadangan: 50 meter (memperhitungkan GPS drift dalam gedung beton)

# Batas Poligon Pagar Resmi Lahan SMKN 21 Jakarta (Kemayoran, Jakarta Pusat)
# Koordinat poligon berurutan memagari area gerbang, gedung utara, timur, lapangan selatan, dan barat
SEKOLAH_POLYGON = [
    [-6.15820, 106.85470],  # Sudut Barat Laut (Gerbang Utama / Akses Jl. Siaga I)
    [-6.15820, 106.85540],  # Sudut Timur Laut (Batas Gedung Utara)
    [-6.15880, 106.85545],  # Sudut Timur (Batas Lab / Bengkel Kejuruan)
    [-6.15920, 106.85535],  # Sudut Tenggara (Batas Lapangan / Area Belakang)
    [-6.15920, 106.85465],  # Sudut Barat Daya (Batas Gedung Selatan / Gg. Swadaya III)
    [-6.15870, 106.85455],  # Sudut Barat (Batas Parkir / Kelas Barat)
]

SEKOLAH_INFO = {
    "nama": "SMKN 21 Jakarta",
    "alamat": "Jl. Siaga I Gg. Swadaya III, Kebon Kosong, Kemayoran, Jakarta Pusat",
    "latitude": SEKOLAH_LATITUDE,
    "longitude": SEKOLAH_LONGITUDE,
    "radius_meter": MAX_RADIUS_SEKOLAH,
    "polygon": SEKOLAH_POLYGON
}

# Jurusan Resmi SMKN 21 Jakarta (Kurikulum Merdeka)
VALID_JURUSAN_SMKN21 = ['PPLG', 'AKL', 'MPLB', 'BR']

# Jam Operasional Presensi Harian SMKN 21 Jakarta
# 05:00 - 06:30 WIB: Tepat Waktu
# > 06:30 WIB: Terlambat (+5 poin pelanggaran)
# < 05:00 WIB: Belum dibuka
WAKTU_MULAI_MASUK = time(5, 0, 0)
WAKTU_BATAS_MASUK = time(6, 30, 0)


# Web Push (VAPID) Konfigurasi untuk Notifikasi PWA
# Pada mode produksi (_IS_PROD=True), kunci privat WAJIB berasal dari environment variable (CWE-798).
VAPID_PUBLIC_KEY = os.environ.get('VAPID_PUBLIC_KEY') or None
VAPID_PRIVATE_KEY = os.environ.get('VAPID_PRIVATE_KEY') or None

if not _IS_PROD and (not VAPID_PUBLIC_KEY or not VAPID_PRIVATE_KEY):
    # Mode development lokal: muat atau buat sepasang kunci EC P-256 valid di backend/.vapid_dev.json (gitignored)
    _dev_vapid_path = os.path.join(BASE_DIR, '.vapid_dev.json')
    try:
        import json as _json
        import base64 as _b64
        if os.path.exists(_dev_vapid_path):
            with open(_dev_vapid_path, 'r', encoding='utf-8') as _vf:
                _vdata = _json.load(_vf)
            VAPID_PUBLIC_KEY = VAPID_PUBLIC_KEY or _vdata.get('public_key')
            VAPID_PRIVATE_KEY = VAPID_PRIVATE_KEY or _vdata.get('private_key')
        if not VAPID_PUBLIC_KEY or not VAPID_PRIVATE_KEY:
            from py_vapid import Vapid
            from cryptography.hazmat.primitives import serialization
            _v = Vapid()
            _v.generate_keys()
            _raw_pub = _v.public_key.public_bytes(
                serialization.Encoding.X962,
                serialization.PublicFormat.UncompressedPoint,
            )
            _priv_der = _v.private_key.private_bytes(
                serialization.Encoding.DER,
                serialization.PrivateFormat.PKCS8,
                serialization.NoEncryption(),
            )
            VAPID_PUBLIC_KEY = _b64.urlsafe_b64encode(_raw_pub).rstrip(b'=').decode('ascii')
            VAPID_PRIVATE_KEY = _b64.urlsafe_b64encode(_priv_der).rstrip(b'=').decode('ascii')
            with open(_dev_vapid_path, 'w', encoding='utf-8') as _vf:
                _json.dump({'public_key': VAPID_PUBLIC_KEY, 'private_key': VAPID_PRIVATE_KEY}, _vf)
    except Exception:
        pass

VAPID_CLAIM_EMAIL = os.environ.get('VAPID_CLAIM_EMAIL', 'mailto:pusat.informasi@smkn21.sch.id')
