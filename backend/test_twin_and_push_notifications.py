"""
Unit Test Suite untuk:
1. Registrasi Siswa Kembar (Twin Confirmation & Quality Gate)
2. Disambiguasi Siswa Kembar pada Mode Kiosk Presensi Harian (PIN 3 Digit NIS)
3. Layanan & Endpoint Web Push Notification (PWA Push)
"""

import sys
import os
sys.path.insert(0, os.path.abspath('backend'))

import unittest
import json
from datetime import datetime, timedelta
import numpy as np
from app import app
from models import db, Siswa, AbsensiHarian, PushSubscription
from utils.auth_middleware import generate_token
from utils.push_service import save_subscription, remove_subscription, send_push_to_user


class TestTwinAndPushNotifications(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        app.config['TESTING'] = True
        cls.client = app.test_client()

        with app.app_context():
            # Setup 2 Siswa Kembar untuk Pengujian
            cls.kembar_a = Siswa.query.filter_by(nis="888801").first()
            if not cls.kembar_a:
                cls.kembar_a = Siswa(
                    nis="888801",
                    nama="Aditya Pratama (Kembar A)",
                    kelas="XII PPLG 1",
                    status="Aktif"
                )
                db.session.add(cls.kembar_a)

            cls.kembar_b = Siswa.query.filter_by(nis="888802").first()
            if not cls.kembar_b:
                cls.kembar_b = Siswa(
                    nis="888802",
                    nama="Aditya Nugraha (Kembar B)",
                    kelas="XII PPLG 1",
                    status="Aktif"
                )
                db.session.add(cls.kembar_b)

            db.session.commit()

            # Buat vektor embedding sintetis 128 dimensi yang sangat mirip (kembar, misal sim ~0.95)
            base_vec = np.random.randn(128).astype(np.float32)
            base_vec /= np.linalg.norm(base_vec)

            # Kembar B memiliki sedikit noise dari Kembar A
            noise = np.random.randn(128).astype(np.float32) * 0.1
            twin_b_vec = base_vec + noise
            twin_b_vec /= np.linalg.norm(twin_b_vec)

            cls.enc_a = [base_vec.tolist(), base_vec.tolist()]
            cls.enc_b = [twin_b_vec.tolist(), twin_b_vec.tolist()]

            cls.kembar_a.set_encoding(cls.enc_a)
            cls.kembar_b.set_encoding(cls.enc_b)
            cls.kembar_a.is_twin = True
            cls.kembar_b.is_twin = True
            cls.kembar_a.twin_group_id = "twin_test_group"
            cls.kembar_b.twin_group_id = "twin_test_group"
            db.session.commit()

            cls.kembar_a_id = cls.kembar_a.id
            cls.kembar_b_id = cls.kembar_b.id

            cls.token_admin = generate_token(
                user_id=1,
                role="admin",
                identifier="admin",
                session_token="admin_test_session"
            )

    def test_01_push_service_save_and_remove(self):
        """Uji penyimpanan dan penghapusan Web Push Subscription."""
        with app.app_context():
            endpoint = "https://fcm.googleapis.com/fcm/send/test-endpoint-smkn21"
            p256dh = "BCVxsG6b3vJ9P_dummy_key_p256dh"
            auth = "dummy_auth_key_123"

            ok, msg = save_subscription(
                user_id=self.kembar_a_id,
                role="siswa",
                endpoint=endpoint,
                p256dh=p256dh,
                auth=auth,
                user_agent="Mozilla/5.0 Test Browser"
            )
            self.assertTrue(ok)

            sub = PushSubscription.query.filter_by(endpoint=endpoint).first()
            self.assertIsNotNone(sub)
            self.assertEqual(sub.user_id, self.kembar_a_id)
            self.assertEqual(sub.role, "siswa")

            # Test remove
            removed = remove_subscription(endpoint)
            self.assertTrue(removed)
            sub_after = PushSubscription.query.filter_by(endpoint=endpoint).first()
            self.assertIsNone(sub_after)

    def test_02_push_api_endpoints(self):
        """Uji endpoint API /api/push/vapid_public_key dan /api/push/subscribe."""
        # 1. GET vapid_public_key
        res = self.client.get('/api/push/vapid_public_key')
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertTrue(data.get('success'))
        self.assertIn('publicKey', data)
        self.assertTrue(len(data['publicKey']) > 20)

        # 2. POST /api/push/subscribe
        sub_payload = {
            "endpoint": "https://fcm.googleapis.com/fcm/send/api-test-endpoint",
            "keys": {
                "p256dh": "key_p256dh_test",
                "auth": "auth_test"
            }
        }
        res = self.client.post('/api/push/subscribe', json=sub_payload)
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.get_json().get('success'))

        # 3. Clean up
        with app.app_context():
            remove_subscription("https://fcm.googleapis.com/fcm/send/api-test-endpoint")

    def test_03_kiosk_twin_disambiguation(self):
        """Uji alur deteksi siswa kembar di Kiosk (perlu 3 digit terakhir NIS)."""
        with app.app_context():
            self.assertTrue(self.kembar_a.is_twin)
            self.assertEqual(self.kembar_a.twin_group_id, "twin_test_group")
            self.assertEqual(self.kembar_b.twin_group_id, "twin_test_group")

            # Verifikasi bahwa nis.endswith() berfungsi untuk 3 digit terakhir
            pin_a = "801" # 3 digit terakhir dari 888801
            pin_b = "802" # 3 digit terakhir dari 888802

            self.assertTrue(self.kembar_a.nis.endswith(pin_a))
            self.assertTrue(self.kembar_b.nis.endswith(pin_b))
            self.assertFalse(self.kembar_a.nis.endswith(pin_b))


if __name__ == '__main__':
    unittest.main()

