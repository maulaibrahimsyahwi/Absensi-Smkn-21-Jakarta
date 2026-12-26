"""
Isolated Pytest Test Harness for Sistem Absensi, Disiplin & Monitoring SMKN 21 Jakarta.
======================================================================================
Boots the REAL Flask application (backend/app.py), all 14 modular blueprints,
security middlewares, rate limiters, and SQLAlchemy models against an isolated
temporary SQLite database — guaranteeing ZERO contact with production Supabase DB.
"""

import os
import sys
import io
import base64
import tempfile
import shutil
import pytest
from datetime import datetime, date, timedelta
from werkzeug.security import generate_password_hash

# Ensure backend/ is on sys.path before importing application modules
PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BACKEND_DIR = os.path.join(PROJECT_ROOT, "backend")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

# Provide safe dummy DATABASE_URL so tests run cleanly even without backend/.env;
# SQLALCHEMY_DATABASE_URI is immediately redirected to an isolated temporary SQLite DB below.
os.environ.setdefault("DATABASE_URL", "postgresql://qa_isolated:qa_isolated@127.0.0.1:5432/qa_isolated")
os.environ.setdefault("FLASK_ENV", "development")
os.environ.setdefault("SECRET_KEY", "qa_test_secret_key_smkn21_isolated_harness_2026_x9a8b7c6")
os.environ.setdefault("JWT_SECRET_KEY", "qa_test_jwt_secret_key_smkn21_isolated_harness_2026_z1y2x3")

# 1. Import config and redirect SQLALCHEMY_DATABASE_URI to isolated temporary SQLite DB
_TEST_TMP_DIR = tempfile.mkdtemp(prefix="smkn21_qa_db_")
_TEST_DB_PATH = os.path.join(_TEST_TMP_DIR, "qa_isolated_test.db")

import config  # noqa: E402
config.SQLALCHEMY_DATABASE_URI = f"sqlite:///{_TEST_DB_PATH}"
config.SQLALCHEMY_ENGINE_OPTIONS = {}

# 2. Stub PostgreSQL-specific ALTER TABLE migrations so db.create_all() builds clean SQLite tables
import utils.db_migrations as db_migrations  # noqa: E402
db_migrations.migrate_postgres_columns = lambda conn: None

# 3. Now import the REAL Flask app and models
from app import app as flask_app  # noqa: E402
from models import (  # noqa: E402
    db,
    User,
    Siswa,
    AbsensiHarian,
    AbsensiPerpustakaan,
    PengajuanIzin,
    IzinPiket,
    PelanggaranSiswa,
    PengaturanPJJ,
    AuditLog,
    HariLibur,
    PengaturanJadwal,
    PushSubscription,
)
from utils.auth_middleware import generate_token, invalidate_account_cache  # noqa: E402
from utils.auth_security import _login_attempts  # noqa: E402
from utils.helpers import invalidate_school_config_cache, now_wib, today_wib  # noqa: E402


def make_valid_png_data_uri(width=120, height=60, color=(20, 40, 120)):
    """Generate a real PNG image encoded as a valid base64 Data URI via OpenCV."""
    import cv2
    import numpy as np

    img = np.zeros((height, width, 4), dtype=np.uint8)
    img[:, :, 0] = color[0]
    img[:, :, 1] = color[1]
    img[:, :, 2] = color[2]
    img[:, :, 3] = 255
    # Draw a signature-like stroke so any pixel/stroke validation sees non-blank ink
    cv2.line(img, (10, height // 2), (width - 10, height // 2 - 8), (255, 255, 255, 255), 3)
    cv2.line(img, (20, height // 2 + 10), (width - 25, height // 2 + 4), (255, 255, 255, 255), 2)
    ok, buf = cv2.imencode(".png", img)
    assert ok
    b64 = base64.b64encode(buf.tobytes()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def next_weekday(start_date=None):
    """Return today (or next Monday) that is a Mon-Fri school weekday."""
    d = start_date or today_wib()
    while d.weekday() >= 5:
        d += timedelta(days=1)
    return d


@pytest.fixture(scope="session")
def app():
    flask_app.config["TESTING"] = True
    flask_app.config["RATELIMIT_ENABLED"] = False
    if hasattr(flask_app, "limiter"):
        flask_app.limiter.enabled = False
    with flask_app.app_context():
        db.create_all()
    yield flask_app
    with flask_app.app_context():
        db.session.remove()
        db.engine.dispose()
    shutil.rmtree(_TEST_TMP_DIR, ignore_errors=True)


@pytest.fixture(autouse=True)
def clean_db_and_caches(app):
    """Reset database tables and in-memory security/config caches before every test."""
    with app.app_context():
        db.session.remove()
        db.drop_all()
        db.create_all()
        _login_attempts.clear()
        invalidate_account_cache()
        invalidate_school_config_cache()
        yield
        db.session.remove()
        _login_attempts.clear()
        invalidate_account_cache()
        invalidate_school_config_cache()


@pytest.fixture
def client(app):
    return app.test_client()


# Precompute scrypt hashes once at session load so repeated DB seeding stays fast (<15s total)
_PRECOMPUTED_HASHES = {
    "admin": generate_password_hash("AdminPassword!21", method="scrypt"),
    "piket": generate_password_hash("PiketPassword!21", method="scrypt"),
    "perpus": generate_password_hash("PerpusPassword!21", method="scrypt"),
    "siswa_1": generate_password_hash("SiswaPass!21", method="scrypt"),
    "siswa_2": generate_password_hash("SiswaPass!22", method="scrypt"),
    "alumni": generate_password_hash("AlumniPass!21", method="scrypt"),
}


@pytest.fixture
def seeded_data(app):
    """
    Seed deterministic users, students, and active schedule for testing:
    - admin_user  (role='admin', username='qa_admin', password='AdminPassword!21')
    - piket_user  (role='piket', username='qa_piket', password='PiketPassword!21')
    - perpus_user (role='perpus', username='qa_perpus', password='PerpusPassword!21', active_device_id='DEV-PERPUS-QA-01')
    - siswa_1     (role='siswa', nis='20260001', kelas='XI PPLG 1', biometric registered)
    - siswa_2     (role='siswa', nis='20260002', kelas='XII AKL 2', biometric registered)
    - siswa_alumni(role='siswa', nis='20230099', status='Alumni')
    """
    with app.app_context():
        admin = User(
            username="qa_admin",
            password=_PRECOMPUTED_HASHES["admin"],
            nama="Admin QA SMKN 21",
            role="admin",
            active_session_token="sess_qa_admin_001",
            must_change_password=False,
        )
        piket = User(
            username="qa_piket",
            password=_PRECOMPUTED_HASHES["piket"],
            nama="Guru Piket QA",
            role="piket",
            active_session_token="sess_qa_piket_001",
            must_change_password=False,
        )
        perpus = User(
            username="qa_perpus",
            password=_PRECOMPUTED_HASHES["perpus"],
            nama="Petugas Perpus QA",
            role="perpus",
            active_session_token="sess_qa_perpus_001",
            active_device_id="DEV-PERPUS-QA-01",
            must_change_password=False,
        )
        siswa_1 = Siswa(
            nis="20260001",
            nisn="0098765431",
            nama="Budi Santoso",
            kelas="XI PPLG 1",
            jenis_kelamin="Laki-laki",
            status="Aktif",
            password=_PRECOMPUTED_HASHES["siswa_1"],
            active_session_token="sess_qa_siswa_001",
            must_change_password=False,
            privacy_consent_at=now_wib(),
            is_deleted=False,
        )
        siswa_1.set_encoding([[0.1] * 128])

        siswa_2 = Siswa(
            nis="20260002",
            nisn="0098765432",
            nama="Siti Rahmawati",
            kelas="XII AKL 2",
            jenis_kelamin="Perempuan",
            status="Aktif",
            password=_PRECOMPUTED_HASHES["siswa_2"],
            active_session_token="sess_qa_siswa_002",
            must_change_password=False,
            privacy_consent_at=now_wib(),
            is_deleted=False,
        )
        siswa_2.set_encoding([[0.2] * 128])

        siswa_alumni = Siswa(
            nis="20230099",
            nisn="0098765499",
            nama="Andi Alumni",
            kelas="XII BR 1",
            jenis_kelamin="Laki-laki",
            status="Alumni",
            tanggal_lulus=now_wib() - timedelta(days=400),
            password=_PRECOMPUTED_HASHES["alumni"],
            active_session_token="sess_qa_alumni_001",
            must_change_password=False,
            is_deleted=False,
        )

        jadwal = PengaturanJadwal(
            jam_mulai_masuk="05:00:00",
            jam_batas_masuk="06:30:00",
            jam_batas_jumat="06:30:00",
            mode_darurat_jaringan=False,
            toleransi_darurat_menit=15,
            keterangan="Jadwal Normal QA SMKN 21",
            tahun_ajaran="2026/2027",
            semester="Ganjil",
            updated_by="qa_admin",
        )

        db.session.add_all([admin, piket, perpus, siswa_1, siswa_2, siswa_alumni, jadwal])
        db.session.commit()

        tokens = {
            "admin": generate_token(admin.id, "admin", admin.username, session_token=admin.active_session_token),
            "piket": generate_token(piket.id, "piket", piket.username, session_token=piket.active_session_token),
            "perpus": generate_token(perpus.id, "perpus", perpus.username, session_token=perpus.active_session_token),
            "siswa_1": generate_token(siswa_1.id, "siswa", siswa_1.nis, session_token=siswa_1.active_session_token),
            "siswa_2": generate_token(siswa_2.id, "siswa", siswa_2.nis, session_token=siswa_2.active_session_token),
        }

        return {
            "admin_id": admin.id,
            "piket_id": piket.id,
            "perpus_id": perpus.id,
            "siswa_1_id": siswa_1.id,
            "siswa_2_id": siswa_2.id,
            "siswa_alumni_id": siswa_alumni.id,
            "tokens": tokens,
            "headers": {
                k: {"Authorization": f"Bearer {v}"} for k, v in tokens.items()
            },
        }
