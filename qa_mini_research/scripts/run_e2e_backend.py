"""
Isolated Local E2E Backend Server (Port 5000) for Playwright System Testing
===========================================================================
Boots the REAL backend/app.py bound to a temporary local SQLite database
(NEVER touches production Supabase PostgreSQL), seeds realistic SMKN 21 QA accounts
and sample data, and serves HTTP on 127.0.0.1:5000 for Vite proxy + Playwright E2E.
"""

import os
import secrets
import sys
import tempfile
import atexit
import shutil
from datetime import datetime, date, timedelta
from werkzeug.security import generate_password_hash

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BACKEND_DIR = os.path.join(PROJECT_ROOT, "backend")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

# Placeholder skema PostgreSQL tanpa kredensial (sebelum dioverride ke SQLite lokal terisolasi di bawah)
os.environ.setdefault("DATABASE_URL", "postgresql://127.0.0.1:5432/qa_e2e")
os.environ["FLASK_ENV"] = "development"
os.environ.setdefault("SECRET_KEY", secrets.token_hex(32))
os.environ.setdefault("JWT_SECRET_KEY", secrets.token_hex(32))
os.environ["CORS_ORIGINS"] = "https://localhost:5173,https://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:5173"

TMP_DIR = tempfile.mkdtemp(prefix="smkn21_e2e_db_")
DB_PATH = os.path.join(TMP_DIR, "e2e_test.db")
atexit.register(lambda: shutil.rmtree(TMP_DIR, ignore_errors=True))

import config  # noqa: E402
config.SQLALCHEMY_DATABASE_URI = f"sqlite:///{DB_PATH}"
config.SQLALCHEMY_ENGINE_OPTIONS = {}

import utils.db_migrations as db_migrations  # noqa: E402
db_migrations.migrate_postgres_columns = lambda conn: None

from app import app  # noqa: E402
from models import (  # noqa: E402
    db,
    User,
    Siswa,
    AbsensiHarian,
    PengajuanIzin,
    PelanggaranSiswa,
    PengaturanJadwal,
    HariLibur,
)
from utils.helpers import now_wib, today_wib  # noqa: E402


def seed_e2e_database():
    with app.app_context():
        db.drop_all()
        db.create_all()

        admin = User(
            username="qa_admin",
            password=generate_password_hash("AdminPassword!21", method="scrypt"),
            nama="Administrator QA SMKN 21",
            role="admin",
            must_change_password=False,
        )
        piket = User(
            username="qa_piket",
            password=generate_password_hash("PiketPassword!21", method="scrypt"),
            nama="Ibu Sari Guru Piket",
            role="piket",
            must_change_password=False,
        )
        perpus = User(
            username="qa_perpus",
            password=generate_password_hash("PerpusPassword!21", method="scrypt"),
            nama="Petugas Perpustakaan QA",
            role="perpus",
            must_change_password=False,
        )

        siswa1 = Siswa(
            nis="20260001",
            nisn="0098765431",
            nama="Budi Santoso",
            kelas="XI PPLG 1",
            jenis_kelamin="Laki-laki",
            status="Aktif",
            password=generate_password_hash("SiswaPass!21", method="scrypt"),
            must_change_password=False,
            privacy_consent_at=now_wib(),
            is_deleted=False,
        )
        siswa1.set_encoding([[0.15] * 128])

        siswa2 = Siswa(
            nis="20260002",
            nisn="0098765432",
            nama="Siti Rahmawati",
            kelas="XII AKL 2",
            jenis_kelamin="Perempuan",
            status="Aktif",
            password=generate_password_hash("SiswaPass!22", method="scrypt"),
            must_change_password=False,
            privacy_consent_at=now_wib(),
            is_deleted=False,
        )
        siswa2.set_encoding([[0.25] * 128])

        jadwal = PengaturanJadwal(
            jam_mulai_masuk="05:00:00",
            jam_batas_masuk="06:30:00",
            jam_batas_jumat="06:30:00",
            mode_darurat_jaringan=False,
            toleransi_darurat_menit=15,
            keterangan="Jadwal Normal SMKN 21 (E2E QA)",
            tahun_ajaran="2026/2027",
            semester="Ganjil",
            updated_by="qa_admin",
        )

        # Pastikan hari ini dianggap hari sekolah aktif (override jika kebetulan tanggal merah/weekend)
        today = today_wib()
        special_day = HariLibur(
            nama="Hari Operasional QA E2E",
            kategori="khusus",
            tanggal_mulai=today,
            tanggal_selesai=today,
            tipe_hari="masuk_khusus",
            keterangan="Override khusus pengujian E2E",
            is_active=True,
            created_by="qa_admin",
        )

        db.session.add_all([admin, piket, perpus, siswa1, siswa2, jadwal, special_day])
        db.session.commit()

        # Tambah 1 rekaman absensi & 1 pelanggaran awal agar dashboard menampilkan data nyata
        absen1 = AbsensiHarian(
            siswa_id=siswa1.id,
            kelas=siswa1.kelas,
            waktu=now_wib().replace(hour=6, minute=15, second=0),
            status="Tepat Waktu",
            tahun_ajaran="2026/2027",
            semester="Ganjil",
            latitude=-6.1586,
            longitude=106.8550,
            sumber="online",
        )
        pel1 = PelanggaranSiswa(
            siswa_id=siswa2.id,
            nis=siswa2.nis,
            nama_siswa=siswa2.nama,
            kelas=siswa2.kelas,
            tanggal_waktu=now_wib(),
            jenis_pelanggaran="Terlambat masuk sekolah",
            poin=5,
            kategori="Pelanggaran",
            tahun_ajaran="2026/2027",
            semester="Ganjil",
            nama_penanggung_jawab="Ibu Sari Guru Piket",
            status_verifikasi="Disetujui",
            keterangan="Simulasi data awal QA E2E",
        )
        db.session.add_all([absen1, pel1])
        db.session.commit()
        print(f"[E2E SERVER] Seeded isolated SQLite DB at {DB_PATH}", flush=True)


if __name__ == "__main__":
    seed_e2e_database()
    if hasattr(app, "limiter"):
        app.limiter.enabled = False
    port = int(os.environ.get("PORT", 5000))
    print(f"[E2E SERVER] Listening on http://127.0.0.1:{port}", flush=True)
    app.run(host="127.0.0.1", port=port, debug=False, use_reloader=False, threaded=True)
