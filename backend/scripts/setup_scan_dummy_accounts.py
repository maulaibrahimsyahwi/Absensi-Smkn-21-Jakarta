"""
Setup Script: Akun Dummy Khusus Audit Keamanan Fase 2 (Burp Suite MCP Lab)
Membuat / mereset 4 akun pengujian terisolasi:
1. scan-admin    (Role: admin)
2. scan-piket    (Role: piket)
3. scan-siswa-a  (Role: siswa, NIS: 99901) - Pemilik Data
4. scan-siswa-b  (Role: siswa, NIS: 99902) - Target / Korban IDOR (dilengkapi data izin & surat medis)
"""

import os
import secrets
import sys
from datetime import date

# Pastikan path import terarah ke backend
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from config import _IS_PROD
from app import app
from models import db, User, Siswa, PengajuanIzin
from werkzeug.security import generate_password_hash
from utils.auth_security import clear_login_attempts
from utils.crypto_utils import encrypt_field


def _get_dummy_password(env_name: str) -> str:
    """Ambil password akun lab dari environment variable atau buat acak per sesi."""
    val = os.environ.get(env_name, "").strip()
    return val if val else secrets.token_urlsafe(16)


def setup_scan_accounts():
    if _IS_PROD or os.environ.get("ALLOW_DUMMY_ACCOUNTS") != "1":
        raise SystemExit(
            "BLOCKED: Skrip akun dummy dilarang berjalan di lingkungan produksi atau tanpa ALLOW_DUMMY_ACCOUNTS=1."
        )
    admin_pw = _get_dummy_password("SCAN_ADMIN_PASSWORD")
    piket_pw = _get_dummy_password("SCAN_PIKET_PASSWORD")
    siswa_a_pw = _get_dummy_password("SCAN_SISWA_A_PASSWORD")
    siswa_b_pw = _get_dummy_password("SCAN_SISWA_B_PASSWORD")

    with app.app_context():
        print("==================================================")
        print("[SETUP] MENYIAPKAN AKUN DUMMY UNTUK AUDIT FASE 2")
        print("==================================================")

        # 1. Akun Admin: scan-admin
        admin_user = User.query.filter_by(username='scan-admin').first()
        if not admin_user:
            admin_user = User(
                username='scan-admin',
                nama='Scan Admin Lab',
                role='admin',
                password=generate_password_hash(admin_pw, method='scrypt'),
                must_change_password=False
            )
            db.session.add(admin_user)
            print("[+] Akun scan-admin dibuat.")
        else:
            admin_user.password = generate_password_hash(admin_pw, method='scrypt')
            admin_user.must_change_password = False
            print("[*] Akun scan-admin diperbarui (password direset).")

        # 2. Akun Guru Piket: scan-piket
        piket_user = User.query.filter_by(username='scan-piket').first()
        if not piket_user:
            piket_user = User(
                username='scan-piket',
                nama='Scan Guru Piket Lab',
                role='piket',
                password=generate_password_hash(piket_pw, method='scrypt'),
                must_change_password=False
            )
            db.session.add(piket_user)
            print("[+] Akun scan-piket dibuat.")
        else:
            piket_user.password = generate_password_hash(piket_pw, method='scrypt')
            piket_user.must_change_password = False
            print("[*] Akun scan-piket diperbarui (password direset).")

        # 3. Akun Siswa A (Pemilik Data / Attacker IDOR): NIS 99901
        siswa_a = Siswa.query.filter_by(nis='99901').first()
        if not siswa_a:
            siswa_a = Siswa(
                nis='99901',
                nama='Scan Siswa A Lab',
                kelas='XII PPLG 1',
                status='Aktif',
                password=generate_password_hash(siswa_a_pw, method='scrypt'),
                must_change_password=False,
                foto_profil='/static/uploads/avatars/avatar_siswa_scan_a.jpg'
            )
            db.session.add(siswa_a)
            print("[+] Akun Siswa A (NIS: 99901) dibuat.")
        else:
            siswa_a.password = generate_password_hash(siswa_a_pw, method='scrypt')
            siswa_a.must_change_password = False
            print("[*] Akun Siswa A (NIS: 99901) diperbarui.")

        # 4. Akun Siswa B (Target IDOR / Korban): NIS 99902
        siswa_b = Siswa.query.filter_by(nis='99902').first()
        if not siswa_b:
            siswa_b = Siswa(
                nis='99902',
                nama='Scan Siswa B Lab',
                kelas='XII PPLG 2',
                status='Aktif',
                password=generate_password_hash(siswa_b_pw, method='scrypt'),
                must_change_password=False,
                foto_profil='/static/uploads/avatars/avatar_siswa_scan_b.jpg'
            )
            db.session.add(siswa_b)
            print("[+] Akun Siswa B (NIS: 99902) dibuat.")
        else:
            siswa_b.password = generate_password_hash(siswa_b_pw, method='scrypt')
            siswa_b.must_change_password = False
            print("[*] Akun Siswa B (NIS: 99902) diperbarui.")

        db.session.flush()

        # Tambahkan dummy pengajuan izin untuk Siswa B sebagai bahan uji coba IDOR dokumen medis
        izin_b = PengajuanIzin.query.filter_by(siswa_id=siswa_b.id).first()
        if not izin_b:
            izin_b = PengajuanIzin(
                siswa_id=siswa_b.id,
                kelas='XII PPLG 2',
                jenis='Sakit',
                tanggal_mulai=date.today(),
                tanggal_selesai=date.today(),
                alasan='Surat Keterangan Dokter Spesialis (Rahasia Medis)',
                surat_bukti='/static/uploads/surat/surat_99902_dummy_medical.jpg',
                tanda_tangan_siswa=encrypt_field('/static/uploads/signatures/sig_99902_dummy.png'),
                status_pengajuan='Menunggu'
            )
            db.session.add(izin_b)
            print("[+] Data pengajuan izin medis Siswa B dibuat (untuk target uji IDOR).")

        db.session.commit()

        # Bersihkan rekaman lockout rate-limiter jika username tersebut pernah terblokir
        clear_login_attempts('scan-admin')
        clear_login_attempts('scan-piket')
        clear_login_attempts('99901')
        clear_login_attempts('99902')

        print("==================================================")
        print("[SUCCESS] 4 AKUN DUMMY SIAP DIGUNAKAN UNTUK FASE 2")
        print("==================================================")


if __name__ == '__main__':
    setup_scan_accounts()

