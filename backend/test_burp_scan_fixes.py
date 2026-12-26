"""
Unit Test Verifikasi Perbaikan Celah Keamanan Temuan Burp Suite:
1. HIGH-1: Case sensitivity bypass proteksi berkas medis & tanda tangan (/static/uploads/surAT/...)
2. HIGH-2: Bypass lockout & rate limit via spoofing X-Forwarded-For
3. LOW: Username enumeration pada login route
"""

import unittest
import time
import os
import sys

# Pastikan path import terarah ke backend
sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))

from app import app
from models import db, Siswa, User
from utils.auth_security import (
    check_account_locked,
    record_failed_attempt,
    clear_login_attempts,
    _login_attempts,
    MAX_LOGIN_ATTEMPTS_PER_IP,
    MAX_LOGIN_ATTEMPTS_GLOBAL,
    MAX_LOGIN_ATTEMPTS_IP_ONLY
)


class TestBurpScanFixes(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        app.config['TESTING'] = True
        cls.app = app
        cls.client = app.test_client()

    def setUp(self):
        self.app_context = self.app.app_context()
        self.app_context.push()
        _login_attempts.clear()

    def tearDown(self):
        _login_attempts.clear()
        db.session.rollback()
        self.app_context.pop()

    # ================= 1. HIGH-1: CASE SENSITIVITY BYPASS =================
    def test_01_static_sensitive_case_variation_blocked(self):
        """Memastikan semua variasi huruf besar-kecil pada berkas sensitif ditolak dengan 401 jika tanpa token."""
        test_paths = [
            "/static/uploads/surat/surat_test_123.jpg",
            "/static/uploads/surAT/surat_test_123.jpg",
            "/static/uploads/SURAT/surat_test_123.jpg",
            "/static/uploads/signatures/sig_test_123.png",
            "/static/uploads/signatureS/sig_test_123.png",
            "/static/uploads/SIGNATURES/sig_test_123.png",
            "/Static/Uploads/Surat/surat_test_123.jpg",
        ]

        for p in test_paths:
            res = self.client.get(p)
            self.assertEqual(
                res.status_code, 401,
                f"Path {p} harus mengembalikan 401 Unauthorized, tetapi mendapat {res.status_code}"
            )
            data = res.get_json() or {}
            self.assertFalse(data.get("success"))

    # ================= 2. HIGH-2: HARDENED ACCOUNT LOCKOUT =================
    def test_02_lockout_per_ip_and_user(self):
        """Memverifikasi batas 5 percobaan gagal per (user + IP)."""
        target = "testuser_lockout"
        ip = "192.168.1.10"

        for i in range(MAX_LOGIN_ATTEMPTS_PER_IP - 1):
            record_failed_attempt(target, ip_address=ip)
            is_locked, _ = check_account_locked(target, ip_address=ip)
            self.assertFalse(is_locked, f"Percobaan ke-{i+1} belum boleh mengunci akun.")

        # Percobaan ke-5 harus mengunci
        record_failed_attempt(target, ip_address=ip)
        is_locked, remaining = check_account_locked(target, ip_address=ip)
        self.assertTrue(is_locked, "Percobaan ke-5 harus mengunci akun.")
        self.assertGreater(remaining, 0)

    def test_03_lockout_global_rotating_ip_protection(self):
        """Memverifikasi perlindungan anti rotasi-IP (XFF spoofing / botnet): 10 percobaan lintas IP mengunci akun target."""
        target = "testuser_rotating"

        for i in range(MAX_LOGIN_ATTEMPTS_GLOBAL - 1):
            fake_ip = f"10.0.0.{i+1}"
            record_failed_attempt(target, ip_address=fake_ip)
            is_locked, _ = check_account_locked(target, ip_address=fake_ip)
            self.assertFalse(is_locked, f"Percobaan lintas IP ke-{i+1} belum mencapai batas global 10.")

        # Percobaan ke-10 dari IP baru yang berbeda
        record_failed_attempt(target, ip_address="10.0.0.99")
        is_locked, remaining = check_account_locked(target, ip_address="10.0.0.100")
        self.assertTrue(is_locked, "Percobaan ke-10 lintas IP harus mengunci akun target secara global.")
        self.assertGreater(remaining, 0)

    def test_04_lockout_ip_credential_spraying_protection(self):
        """Memverifikasi perlindungan anti credential spraying dari 1 IP ke 25 akun berbeda."""
        attacker_ip = "192.168.100.50"

        for i in range(MAX_LOGIN_ATTEMPTS_IP_ONLY - 1):
            random_user = f"victim_user_{i+1}"
            record_failed_attempt(random_user, ip_address=attacker_ip)
            is_locked, _ = check_account_locked("new_user", ip_address=attacker_ip)
            self.assertFalse(is_locked)

        # Percobaan ke-25 dari IP penyerang
        record_failed_attempt("victim_user_25", ip_address=attacker_ip)
        is_locked, remaining = check_account_locked("any_user", ip_address=attacker_ip)
        self.assertTrue(is_locked, "IP penyerang harus terkunci setelah 25 kali percobaan gagal.")
        self.assertGreater(remaining, 0)

    # ================= 3. LOW: USERNAME ENUMERATION =================
    def test_05_username_enumeration_prevented(self):
        """Memastikan username yang tidak ada mengembalikan 401 generik, bukan 404 atau pesan bocor."""
        # Test tab siswa
        res_siswa = self.client.post('/api/auth/login', json={
            "username": "999999999_nonexistent",
            "password": "wrong_password",
            "role": "siswa"
        })
        self.assertEqual(res_siswa.status_code, 401)
        data_s = res_siswa.get_json() or {}
        self.assertEqual(data_s.get("message"), "NIS atau kata sandi yang Anda masukkan salah.")

        # Test tab staf
        res_staf = self.client.post('/api/auth/login', json={
            "username": "nonexistent_staf_admin",
            "password": "wrong_password",
            "role": "staf"
        })
        self.assertEqual(res_staf.status_code, 401)
        data_staf = res_staf.get_json() or {}
        self.assertEqual(data_staf.get("message"), "Username atau kata sandi yang Anda masukkan salah.")

    # ================= 4. MEDIUM: AVATAR PROTECTION & SIGNED URL =================
    def test_06_avatar_protection_and_signed_url(self):
        """Memastikan avatar diproteksi dari akses langsung tanpa auth/sig, dan dapat diakses dengan signature sah."""
        from utils.file_storage import generate_signed_file_url

        avatar_path = "/static/uploads/avatars/avatar_test_sample.jpg"

        # 1. Akses langsung tanpa token & tanpa sig -> 401
        res_no_auth = self.client.get(avatar_path)
        self.assertEqual(res_no_auth.status_code, 401, "Akses avatar tanpa auth harus ditolak 401.")

        # 2. Akses dengan signature palsu -> 401
        res_fake_sig = self.client.get(f"{avatar_path}?sig=fake_invalid_sig_12345")
        self.assertEqual(res_fake_sig.status_code, 401, "Akses avatar dengan fake sig harus ditolak 401.")

        # 3. Akses dengan signature sah yang dihasilkan server -> lolos middleware (bisa 200 atau 404 jika file fisik tidak ada di disk lab, tapi BUKAN 401)
        signed_url = generate_signed_file_url(avatar_path)
        self.assertIn("?sig=", signed_url)
        res_signed = self.client.get(signed_url)
        self.assertNotEqual(res_signed.status_code, 401, f"Akses avatar dengan signed URL sah tidak boleh 401, got {res_signed.status_code}")

    # ================= 5. LOW: DEPRECATION OF ?token= IN QUERY =================
    def test_07_token_query_param_rejected(self):
        """Memastikan parameter query ?token= ditolak dan tidak lagi digunakan untuk autentikasi berkas."""
        from utils.auth_middleware import generate_token
        dummy_token = generate_token(1, 'admin', 'admin')

        # Mencoba akses berkas sensitif dengan ?token= tetapi tanpa header Authorization Bearer
        res = self.client.get(f"/static/uploads/surat/test.jpg?token={dummy_token}")
        self.assertEqual(
            res.status_code, 401,
            "Query parameter ?token= harus diabaikan/ditolak, berkas sensitif wajib menggunakan header Bearer atau ?sig="
        )


if __name__ == '__main__':
    unittest.main()

