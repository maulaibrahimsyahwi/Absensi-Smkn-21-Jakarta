import sys
import os

# Add backend directory to sys.path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from werkzeug.security import generate_password_hash
from app import app
from models import db, User
from utils.auth_middleware import generate_token

def run_tests():
    print("================================================================")
    print("   INTEGRATION TEST: SOLUSI 1 - ROLE & DEVICE BINDING PERPUS")
    print("================================================================\n")

    with app.app_context():
        # Ensure test account petugas_perpus exists
        perpus_user = User.query.filter_by(username='petugas_perpus').first()
        if not perpus_user:
            print("[INFO] Creating test user 'petugas_perpus'...")
            perpus_user = User(
                username='petugas_perpus',
                nama='Petugas Perpustakaan',
                role='perpus',
                must_change_password=False,
                password=generate_password_hash('perpus21', method='scrypt')
            )
            db.session.add(perpus_user)
            db.session.commit()
        else:
            perpus_user.role = 'perpus'
            perpus_user.must_change_password = False
            perpus_user.password = generate_password_hash('perpus21', method='scrypt')
            perpus_user.active_device_id = None
            db.session.commit()

    with app.test_client() as client:
        # TEST 1: Login Petugas Perpustakaan Perangkat 1 (Initial Binding)
        print(">>> TEST 1: Login Petugas Perpustakaan Perangkat 1 (DEV-PERPUS-01)...")
        login_res1 = client.post('/api/auth/login', json={
            'username': 'petugas_perpus',
            'password': 'perpus21',
            'role': 'perpus',
            'device_id': 'DEV-PERPUS-01'
        })
        assert login_res1.status_code == 200, f"Expected 200, got {login_res1.status_code}: {login_res1.data}"
        data1 = login_res1.get_json()
        assert data1.get('user', {}).get('role') == 'perpus', f"Expected role 'perpus', got {data1.get('user', {}).get('role')}"
        assert data1.get('user', {}).get('active_device_id') == 'DEV-PERPUS-01'
        token1 = data1.get('token')
        assert token1 is not None, "Token must be present in login response"
        print("    [PASS] Login berhasil. Akun perpustakaan resmi terkunci ke DEV-PERPUS-01.")

        headers_dev1 = {
            'Authorization': f'Bearer {token1}',
            'X-Device-ID': 'DEV-PERPUS-01'
        }

        # TEST 2: Sesi Verifikasi Kiosk
        print("\n>>> TEST 2: Verifikasi Sesi Kiosk...")
        verify_res = client.get('/api/auth/verify_session', headers=headers_dev1)
        assert verify_res.status_code == 200, f"Expected 200, got {verify_res.status_code}: {verify_res.data}"
        verify_data = verify_res.get_json()
        assert verify_data.get('success') is True
        assert verify_data.get('user', {}).get('role') == 'perpus'
        assert verify_data.get('user', {}).get('active_device_id') == 'DEV-PERPUS-01'
        print("    [PASS] Sesi valid dan terkonfirmasi role 'perpus' pada DEV-PERPUS-01.")

        # TEST 3: Allowed endpoints access
        print("\n>>> TEST 3: Menguji Akses ke Endpoint yang Diizinkan untuk Perpus...")
        res_rekap = client.get('/api/rekap/perpus', headers=headers_dev1)
        assert res_rekap.status_code == 200, f"Expected 200 for /api/rekap/perpus, got {res_rekap.status_code}"
        print("    [PASS] /api/rekap/perpus dapat diakses (HTTP 200).")

        res_libur = client.get('/api/hari_libur/status_today', headers=headers_dev1)
        assert res_libur.status_code == 200, f"Expected 200 for /api/hari_libur/status_today, got {res_libur.status_code}"
        print("    [PASS] /api/hari_libur/status_today dapat diakses (HTTP 200).")

        res_lokasi = client.get('/api/sekolah/lokasi', headers=headers_dev1)
        assert res_lokasi.status_code == 200, f"Expected 200 for /api/sekolah/lokasi, got {res_lokasi.status_code}"
        print("    [PASS] /api/sekolah/lokasi dapat diakses (HTTP 200).")

        # TEST 4: Boundary Middleware Memblokir Akses Rute Admin/Siswa
        print("\n>>> TEST 4: Boundary Middleware Memblokir Akses Admin/Guru/Siswa...")
        unauthorized_routes = [
            ('/api/siswa', 'GET'),
            ('/api/staf', 'GET'),
            ('/api/piket/jadwal', 'GET'),
            ('/api/kelas', 'GET'),
            ('/api/rekap/bulanan', 'GET'),
            ('/api/settings/umum', 'GET'),
        ]

        for endpoint, method in unauthorized_routes:
            if method == 'GET':
                res_blocked = client.get(endpoint, headers=headers_dev1)
            else:
                res_blocked = client.post(endpoint, headers=headers_dev1, json={})
            
            assert res_blocked.status_code == 403, (
                f"Endpoint {endpoint} should be blocked with 403, but returned {res_blocked.status_code}: {res_blocked.data}"
            )
            blocked_data = res_blocked.get_json() or {}
            assert blocked_data.get('error_code') == 'FORBIDDEN_ROLE_PERPUS', (
                f"Expected error_code 'FORBIDDEN_ROLE_PERPUS', got {blocked_data.get('error_code')}"
            )
            assert blocked_data.get('redirect') == '/perpus', (
                f"Expected redirect '/perpus', got {blocked_data.get('redirect')}"
            )
            print(f"    [PASS] {endpoint} diblokir -> 403 FORBIDDEN_ROLE_PERPUS (Redirect: /perpus)")

        # TEST 5: Device Binding Enforcement (Login Perangkat Lain DITOLAK)
        print("\n>>> TEST 5: Device Binding: Perangkat Lain (DEV-PERPUS-02) Mencoba Login...")
        login_res2 = client.post('/api/auth/login', json={
            'username': 'petugas_perpus',
            'password': 'perpus21',
            'role': 'perpus',
            'device_id': 'DEV-PERPUS-02'
        })
        assert login_res2.status_code == 403, f"Expected 403 for unauthorized device, got {login_res2.status_code}: {login_res2.data}"
        err_data = login_res2.get_json() or {}
        assert err_data.get('error_code') == 'DEVICE_LOCKED', f"Expected DEVICE_LOCKED, got {err_data.get('error_code')}"
        print("    [PASS] Login dari perangkat kedua DITOLAK (HTTP 403 DEVICE_LOCKED).")
        print(f"           Pesan: \"{err_data.get('message')}\"")

        # TEST 6: Admin Reset Kunci Perangkat
        print("\n>>> TEST 6: Admin Mereset Kunci Perangkat Perpustakaan...")
        with app.app_context():
            admin_user = User.query.filter_by(role='admin').first()
            if admin_user:
                admin_token = generate_token(admin_user.id, 'admin', 'admin')
            else:
                admin_token = generate_token(999, 'admin', 'admin')
        admin_headers = {'Authorization': f'Bearer {admin_token}'}

        res_reset = client.post('/api/admin/perpus/reset-device', headers=admin_headers)
        assert res_reset.status_code == 200, f"Expected 200 from reset-device, got {res_reset.status_code}: {res_reset.data}"
        print("    [PASS] Admin berhasil mereset kunci perangkat perpustakaan.")

        with app.app_context():
            u_check = User.query.filter_by(username='petugas_perpus').first()
            assert u_check.active_device_id is None, "active_device_id must be None after reset"
            print("    [PASS] Database mencatat active_device_id = NULL.")

        # TEST 7: Sekarang Perangkat Baru (DEV-PERPUS-02) Berhasil Login
        print("\n>>> TEST 7: Perangkat Baru (DEV-PERPUS-02) Login Pasca Reset...")
        login_res2_after = client.post('/api/auth/login', json={
            'username': 'petugas_perpus',
            'password': 'perpus21',
            'role': 'perpus',
            'device_id': 'DEV-PERPUS-02'
        })
        assert login_res2_after.status_code == 200, f"Expected 200 after reset, got {login_res2_after.status_code}: {login_res2_after.data}"
        token2 = login_res2_after.get_json().get('token')
        assert token2 is not None
        headers_dev2 = {
            'Authorization': f'Bearer {token2}',
            'X-Device-ID': 'DEV-PERPUS-02'
        }
        print("    [PASS] Perangkat baru (DEV-PERPUS-02) berhasil login dan mengunci sesi perpustakaan.")

        # TEST 8: Logout Melepaskan Kunci Perangkat
        print("\n>>> TEST 8: Logout Kiosk Melepaskan Kunci Perangkat...")
        logout_res = client.post('/api/auth/logout', headers=headers_dev2)
        assert logout_res.status_code == 200, f"Expected 200 on logout, got {logout_res.status_code}: {logout_res.data}"
        with app.app_context():
            u_after_logout = User.query.filter_by(username='petugas_perpus').first()
            assert u_after_logout.active_device_id is None, "active_device_id must be None after logout"
        print("    [PASS] Logout berhasil dan kunci perangkat otomatis dilepas (active_device_id = NULL).")

    print("\n================================================================")
    print("   SEMUA PENGUJIAN SOLUSI 1 (DEVICE BINDING): 100% SUKSES [PASSED]")
    print("================================================================\n")

if __name__ == '__main__':
    run_tests()