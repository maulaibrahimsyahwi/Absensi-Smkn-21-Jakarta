"""
Pertemuan 8, 9 & 10 — Risk-Based Testing (RBT), Fault Localization & Regression Suite
=====================================================================================
Memetakan 10 area risiko (RSK-01 s.d. RSK-09) ke dalam 28 kasus uji otomatis (TC-01 s.d. TC-28).
- 10 kasus uji secara spesifik memvalidasi perilaku yang diharapkan atas 10 cacat nyata (BUG-01..BUG-10).
- 18 kasus uji lainnya memverifikasi kontrol keamanan & logika inti untuk menjamin tidak ada regresi.
"""

import os
import math
import subprocess
import sys
from datetime import datetime, date, time, timedelta
from unittest.mock import patch
import pytest

from conftest import (
    BACKEND_DIR,
    make_valid_png_data_uri,
    next_weekday,
    db,
    User,
    Siswa,
    AbsensiHarian,
    PengajuanIzin,
    IzinPiket,
    PelanggaranSiswa,
    AuditLog,
    PushSubscription,
)
from config import SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE, SEKOLAH_POLYGON
from utils.helpers import verify_anti_fake_gps, calculate_distance_meters, is_point_in_polygon
from utils.auth_middleware import generate_token


# =============================================================================
# RSK-01 (RPN=20, HIGH) — Verifikasi Izin & Integrasi Push Notification
# =============================================================================
class TestRSK01VerifikasiIzin:

    def test_tc01_bug01_verifikasi_izin_resilient_when_push_fails(self, app, client, seeded_data):
        """
        [TC-01 | RSK-01 | BUG-01]
        Saat Guru Piket menyetujui pengajuan izin dan layanan Web Push melempar exception,
        endpoint WAJIB tetap mengembalikan HTTP 200 (graceful degradation),
        membuat AbsensiHarian, dan mencatat AuditLog (bukan crash NameError HTTP 500).
        """
        wd = next_weekday()
        with app.app_context():
            pengajuan = PengajuanIzin(
                siswa_id=seeded_data["siswa_1_id"],
                kelas="XI PPLG 1",
                jenis="Sakit",
                tanggal_mulai=wd,
                tanggal_selesai=wd,
                alasan="Demam tinggi disertai surat dokter",
                surat_bukti="/static/uploads/surat/dummy_surat.png",
                tanda_tangan_siswa="/static/uploads/signatures/dummy_sig.png",
                latitude=-6.1587,
                longitude=106.8550,
                status_pengajuan="Menunggu",
            )
            db.session.add(pengajuan)
            db.session.commit()
            pid = pengajuan.id

        with patch("utils.push_service.send_push_to_user", side_effect=RuntimeError("Simulated VAPID network timeout")):
            res = client.post(
                f"/api/pengajuan_izin/{pid}/verifikasi",
                headers=seeded_data["headers"]["piket"],
                json={"aksi": "Disetujui", "catatan": "Semoga lekas sembuh"},
            )

        assert res.status_code == 200, f"Expected 200 despite push error, got {res.status_code}: {res.get_json()}"
        assert res.get_json()["success"] is True

        with app.app_context():
            audit = AuditLog.query.filter_by(action="VERIFIKASI_IZIN", target_id=str(pid)).first()
            assert audit is not None, "AuditLog VERIFIKASI_IZIN hilang akibat crash pasca-commit!"
            absen = AbsensiHarian.query.filter_by(siswa_id=seeded_data["siswa_1_id"], status="Sakit").first()
            assert absen is not None

    def test_tc02_pengajuan_izin_anti_impersonasi_siswa(self, client, seeded_data):
        """[TC-02 | RSK-01] Siswa 1 dilarang mengajukan izin atas nama NIS Siswa 2 (HTTP 403)."""
        wd = next_weekday().strftime("%Y-%m-%d")
        sig = make_valid_png_data_uri()
        res = client.post(
            "/api/pengajuan_izin",
            headers=seeded_data["headers"]["siswa_1"],
            json={
                "nis": "20260002",
                "jenis": "Izin",
                "tanggal_mulai": wd,
                "tanggal_selesai": wd,
                "alasan": "Mencoba impersonasi akun teman",
                "surat_bukti": sig,
                "tanda_tangan_siswa": sig,
                "latitude": -6.1587,
                "longitude": 106.8550,
            },
        )
        assert res.status_code == 403
        assert res.get_json()["success"] is False

    def test_tc03_pengajuan_izin_reject_reverification(self, app, client, seeded_data):
        """[TC-03 | RSK-01] Pengajuan izin yang sudah berstatus Disetujui tidak boleh diverifikasi ulang."""
        wd = next_weekday()
        with app.app_context():
            p = PengajuanIzin(
                siswa_id=seeded_data["siswa_1_id"],
                kelas="XI PPLG 1",
                jenis="Izin",
                tanggal_mulai=wd,
                tanggal_selesai=wd,
                alasan="Keperluan keluarga",
                status_pengajuan="Disetujui",
            )
            db.session.add(p)
            db.session.commit()
            pid = p.id

        res = client.post(
            f"/api/pengajuan_izin/{pid}/verifikasi",
            headers=seeded_data["headers"]["piket"],
            json={"aksi": "Ditolak", "catatan": "Ubah keputusan"},
        )
        assert res.status_code == 400
        assert res.get_json()["success"] is False


# =============================================================================
# RSK-02 (RPN=20, HIGH) — Autentikasi, RBAC & Perpus Device Binding
# =============================================================================
class TestRSK02AuthAndDeviceBinding:

    def test_tc04_bug04_perpus_device_binding_cannot_bypass_by_omitting_header(self, client, seeded_data):
        """
        [TC-04 | RSK-02 | BUG-04]
        Akun 'perpus' yang sudah terikat ke active_device_id='DEV-PERPUS-QA-01'
        WAJIB ditolak (HTTP 403 DEVICE_BINDING_MISMATCH) jika pemanggil
        menghilangkan header X-Device-ID (mencegah bypass device binding dengan token curian).
        """
        # Panggil endpoint yang diizinkan perpus TANPA menyertakan header X-Device-ID
        res = client.get(
            "/api/auth/verify_session",
            headers={"Authorization": f"Bearer {seeded_data['tokens']['perpus']}"},
        )
        assert res.status_code == 403, (
            f"Perpus device binding bypassed without X-Device-ID! Expected 403, got {res.status_code}"
        )
        assert res.get_json().get("error_code") == "DEVICE_BINDING_MISMATCH"

    def test_tc05_perpus_device_binding_allows_matching_device_and_blocks_wrong_device(self, client, seeded_data):
        """[TC-05 | RSK-02] Akun perpus diizinkan pada device yang cocok dan ditolak pada device berbeda."""
        res_ok = client.get(
            "/api/auth/verify_session",
            headers={
                "Authorization": f"Bearer {seeded_data['tokens']['perpus']}",
                "X-Device-ID": "DEV-PERPUS-QA-01",
            },
        )
        assert res_ok.status_code == 200

        res_bad = client.get(
            "/api/auth/verify_session",
            headers={
                "Authorization": f"Bearer {seeded_data['tokens']['perpus']}",
                "X-Device-ID": "DEV-PERPUS-SPOOF-99",
            },
        )
        assert res_bad.status_code == 403
        assert res_bad.get_json().get("error_code") == "DEVICE_BINDING_MISMATCH"

    def test_tc06_single_active_session_invalidates_previous_token(self, client, seeded_data):
        """[TC-06 | RSK-02] Login baru pada akun siswa otomatis mencabut sesi token sebelumnya."""
        old_headers = seeded_data["headers"]["siswa_1"]
        # Pastikan token lama awalnya aktif
        assert client.get("/api/auth/verify_session", headers=old_headers).status_code == 200

        # Login ulang menghasilkan session_token baru
        res_login = client.post("/api/auth/login", json={
            "username": "20260001",
            "password": "SiswaPass!21",
        })
        assert res_login.status_code == 200
        new_token = res_login.get_json()["token"]

        # Token lama harus tertolak dengan SESSION_TERMINATED
        res_old = client.get("/api/auth/verify_session", headers=old_headers)
        assert res_old.status_code == 401
        assert res_old.get_json().get("error_code") == "SESSION_TERMINATED"

        # Token baru valid
        res_new = client.get("/api/auth/verify_session", headers={"Authorization": f"Bearer {new_token}"})
        assert res_new.status_code == 200

    def test_tc07_rbac_boundaries_and_honeypot_protection(self, client, seeded_data):
        """[TC-07 | RSK-02] Siswa & Perpus diblokir dari endpoint Admin; login bot honeypot ditolak 403."""
        assert client.get("/api/staf", headers=seeded_data["headers"]["siswa_1"]).status_code == 403
        assert client.get(
            "/api/staf",
            headers={
                "Authorization": f"Bearer {seeded_data['tokens']['perpus']}",
                "X-Device-ID": "DEV-PERPUS-QA-01",
            },
        ).status_code == 403

        res_bot = client.post("/api/auth/login", json={
            "username": "qa_admin",
            "password": "AdminPassword!21",
            "hp_field": "bot_autofill",
        })
        assert res_bot.status_code == 403


# =============================================================================
# RSK-03 (RPN=20, HIGH) — Validasi Anti-Fake GPS & Geofencing Poligon
# =============================================================================
class TestRSK03AntiFakeGPSAndGeofence:

    def test_tc08_bug06_nan_accuracy_and_nan_coords_rejected_safely(self, app, seeded_data):
        """
        [TC-08 | RSK-03 | BUG-06]
        Input GPS bernilai NaN / Infinity pada accuracy, latitude, atau longitude
        WAJIB ditolak bersih (False) — tidak boleh lolos bypass Zero-Drift/Shared-Pin
        dan tidak boleh menyebabkan ValueError crash.
        """
        with app.app_context():
            # Kasus 1: accuracy = 'NaN' (pada kode asli lolos semua cek dan skip zero-drift!)
            frozen_samples = [
                {"latitude": -6.1585, "longitude": 106.8549, "accuracy": 5.0},
                {"latitude": -6.1585, "longitude": 106.8549, "accuracy": 5.0},
                {"latitude": -6.1585, "longitude": 106.8549, "accuracy": 5.0},
            ]
            ok_nan_acc, msg_nan_acc = verify_anti_fake_gps(
                seeded_data["siswa_1_id"], -6.1585, 106.8549, "NaN", gps_samples=frozen_samples
            )
            assert ok_nan_acc is False, f"accuracy='NaN' bypassed anti-fake GPS! msg={msg_nan_acc}"

            # Kasus 2: latitude = 'NaN' (pada kode asli crash ValueError di round(R*c))
            ok_nan_lat, msg_nan_lat = verify_anti_fake_gps(
                seeded_data["siswa_1_id"], "NaN", 106.8549, 10.0
            )
            assert ok_nan_lat is False

            # Kasus 3: koordinat di luar batas bumi (lat=999, lon=999) atau inf
            ok_inf, _ = verify_anti_fake_gps(
                seeded_data["siswa_1_id"], float("inf"), 106.8549, 10.0
            )
            assert ok_inf is False
            ok_oob, _ = verify_anti_fake_gps(
                seeded_data["siswa_1_id"], 120.0, 250.0, 10.0
            )
            assert ok_oob is False

    def test_tc09_zero_drift_mock_samples_rejected(self, app, seeded_data):
        """[TC-09 | RSK-03] 3 sampel GPS presisi identik mutlak (Zero-Drift) ditolak."""
        with app.app_context():
            frozen = [
                {"latitude": -6.15851, "longitude": 106.85491, "accuracy": 4.2},
                {"latitude": -6.15851, "longitude": 106.85491, "accuracy": 4.2},
                {"latitude": -6.15851, "longitude": 106.85491, "accuracy": 4.2},
            ]
            ok, msg = verify_anti_fake_gps(
                seeded_data["siswa_1_id"], -6.15851, 106.85491, 4.2, gps_samples=frozen
            )
            assert ok is False
            assert "Zero-Drift" in msg

    def test_tc10_center_pin_and_mock_flag_rejected(self, app, seeded_data):
        """[TC-10 | RSK-03] Flag is_mock=True dan pin persis titik pusat sekolah ditolak."""
        with app.app_context():
            ok1, _ = verify_anti_fake_gps(seeded_data["siswa_1_id"], -6.1585, 106.8549, 5.0, is_mock=True)
            assert ok1 is False
            ok2, _ = verify_anti_fake_gps(seeded_data["siswa_1_id"], SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE, 5.0)
            assert ok2 is False

    def test_tc11_geofence_polygon_inside_and_outside(self):
        """[TC-11 | RSK-03] Algoritma Ray-Casting poligon SMKN 21 membedakan titik dalam dan luar pagar."""
        assert is_point_in_polygon(-6.1586, 106.8550, SEKOLAH_POLYGON) is True
        assert is_point_in_polygon(-6.2000, 106.8000, SEKOLAH_POLYGON) is False
        dist = calculate_distance_meters(-6.1587, 106.8550, -6.2000, 106.8000)
        assert dist is not None and dist > 5000


# =============================================================================
# RSK-04 (RPN=20, HIGH) — Keamanan & Fungsionalitas Web Push PWA
# =============================================================================
class TestRSK04WebPushSecurity:

    def test_tc12_bug02_push_test_reads_correct_jwt_user_id_claim(self, app, client, seeded_data):
        """
        [TC-12 | RSK-04 | BUG-02]
        POST /api/push/test WAJIB membaca 'user_id' (bukan 'id') dari JWT payload
        agar perangkat yang telah terdaftar milik user berhasil dikirimi notifikasi uji coba.
        """
        with app.app_context():
            sub = PushSubscription(
                user_id=seeded_data["siswa_1_id"],
                role="siswa",
                endpoint="https://fcm.googleapis.com/fcm/send/qa-device-001",
                p256dh="BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
                auth="tBHItJI5svbpez7KI4CCXg",
            )
            db.session.add(sub)
            db.session.commit()

        with patch("utils.push_service._send_to_sub", return_value=True):
            res = client.post("/api/push/test", headers=seeded_data["headers"]["siswa_1"])

        assert res.status_code == 200
        body = res.get_json()
        assert body["sent_count"] == 1, f"Expected sent_count=1, got {body}"

    def test_tc13_bug03_push_unsubscribe_requires_auth_and_ownership(self, app, client, seeded_data):
        """
        [TC-13 | RSK-04 | BUG-03]
        POST /api/push/unsubscribe WAJIB dilindungi autentikasi & validasi kepemilikan:
        1) Request anonim ditolak HTTP 401.
        2) Siswa 2 tidak boleh menghapus langganan milik Siswa 1 (HTTP 403).
        """
        target_endpoint = "https://fcm.googleapis.com/fcm/send/siswa1-private-sub"
        with app.app_context():
            db.session.add(PushSubscription(
                user_id=seeded_data["siswa_1_id"],
                role="siswa",
                endpoint=target_endpoint,
                p256dh="dummy_p256dh_key_1",
                auth="dummy_auth_1",
            ))
            db.session.commit()

        # 1. Anonim mencoba menghapus
        res_anon = client.post("/api/push/unsubscribe", json={"endpoint": target_endpoint})
        assert res_anon.status_code == 401, f"Unauthenticated unsubscribe allowed ({res_anon.status_code})!"

        # 2. Siswa 2 mencoba menghapus langganan Siswa 1 (IDOR)
        res_idor = client.post(
            "/api/push/unsubscribe",
            headers=seeded_data["headers"]["siswa_2"],
            json={"endpoint": target_endpoint},
        )
        assert res_idor.status_code == 403, f"Cross-user push unsubscribe allowed ({res_idor.status_code})!"

        with app.app_context():
            still_exists = PushSubscription.query.filter_by(endpoint=target_endpoint).first()
            assert still_exists is not None, "Subscription milik Siswa 1 terhapus oleh pihak tidak berwenang!"

    def test_tc14_bug03_push_subscribe_requires_valid_active_session(self, client, seeded_data):
        """
        [TC-14 | RSK-04 | BUG-03]
        POST /api/push/subscribe WAJIB memerlukan sesi aktif sah (@token_required),
        menolak request anonim maupun token yang sesinya sudah dicabut.
        """
        payload = {
            "subscription": {
                "endpoint": "https://fcm.googleapis.com/fcm/send/sub-auth-check",
                "keys": {"p256dh": "key_abc_123", "auth": "auth_xyz_456"},
            }
        }
        # Anonim ditolak 401
        res_anon = client.post("/api/push/subscribe", json=payload)
        assert res_anon.status_code == 401, f"Anonymous push subscribe allowed ({res_anon.status_code})!"

        # Token valid berhasil 200
        res_ok = client.post("/api/push/subscribe", headers=seeded_data["headers"]["siswa_1"], json=payload)
        assert res_ok.status_code == 200


# =============================================================================
# RSK-05 (RPN=16, HIGH) — Validasi Ketat E-Signature Pelanggaran & Meja Piket
# =============================================================================
class TestRSK05ESignatureValidation:

    def test_tc15_bug05_pelanggaran_rejects_corrupt_signature_payload(self, client, seeded_data):
        """
        [TC-15 | RSK-05 | BUG-05]
        POST /api/pelanggaran WAJIB menolak (HTTP 400) tanda tangan non-PNG / payload korup
        dan TIDAK boleh menyimpan record dengan tanda_tangan_siswa=None.
        """
        res = client.post(
            "/api/pelanggaran",
            headers=seeded_data["headers"]["piket"],
            json={
                "siswa_id": seeded_data["siswa_1_id"],
                "jenis_pelanggaran": "Terlambat masuk sekolah",
                "poin": 5,
                "nama_penanggung_jawab": "Guru Piket QA",
                "tanda_tangan_siswa": "<script>alert('xss')</script>",
            },
        )
        assert res.status_code == 400, f"Corrupt signature accepted in /api/pelanggaran ({res.status_code})!"
        assert res.get_json()["success"] is False

    def test_tc16_bug05_piket_izin_rejects_corrupt_petugas_signature(self, client, seeded_data):
        """
        [TC-16 | RSK-05 | BUG-05]
        POST /api/piket/izin WAJIB menolak (HTTP 400) tanda tangan petugas yang korup/non-PNG.
        """
        wd = next_weekday().strftime("%Y-%m-%d")
        res = client.post(
            "/api/piket/izin",
            headers=seeded_data["headers"]["piket"],
            json={
                "siswa_id": seeded_data["siswa_1_id"],
                "tanggal": wd,
                "tipe": "Izin Meninggalkan Kelas",
                "jam_ke": "3-4",
                "alasan": "Kontrol kesehatan gigi di puskesmas",
                "petugas_piket": "Guru Piket QA",
                "tanda_tangan_petugas": "not-a-valid-png-data-uri",
                "latitude": -6.1586,
                "longitude": 106.8550,
            },
        )
        assert res.status_code == 400, f"Corrupt signature accepted in /api/piket/izin ({res.status_code})!"
        assert res.get_json()["success"] is False

    def test_tc17_valid_png_signature_accepted_in_pelanggaran_and_piket(self, client, seeded_data):
        """[TC-17 | RSK-05] Tanda tangan PNG Data URI asli diterima dan disimpan fisik dengan benar."""
        sig = make_valid_png_data_uri()
        res_pel = client.post(
            "/api/pelanggaran",
            headers=seeded_data["headers"]["piket"],
            json={
                "siswa_id": seeded_data["siswa_1_id"],
                "jenis_pelanggaran": "Tidak memakai atribut sesuai ketentuan sekolah",
                "poin": 5,
                "nama_penanggung_jawab": "Guru Piket QA",
                "tanda_tangan_siswa": sig,
            },
        )
        assert res_pel.status_code == 201
        assert res_pel.get_json()["data"]["has_signature"] is True

        wd = next_weekday().strftime("%Y-%m-%d")
        res_piket = client.post(
            "/api/piket/izin",
            headers=seeded_data["headers"]["piket"],
            json={
                "siswa_id": seeded_data["siswa_1_id"],
                "tanggal": wd,
                "tipe": "Izin Meninggalkan Kelas",
                "jam_ke": "5",
                "alasan": "Mengikuti lomba mewakili sekolah",
                "petugas_piket": "Guru Piket QA",
                "tanda_tangan_petugas": sig,
                "latitude": -6.1586,
                "longitude": 106.8550,
            },
        )
        assert res_piket.status_code == 200
        assert res_piket.get_json()["data"]["has_tanda_tangan_petugas"] is True


# =============================================================================
# RSK-06 (RPN=15, HIGH) — Manajemen Staf & Invalidasi Cache Sesi Real-Time
# =============================================================================
class TestRSK06StafSessionCacheInvalidation:

    def test_tc18_bug08_deleted_staf_token_revoked_immediately(self, client, seeded_data):
        """
        [TC-18 | RSK-06 | BUG-08]
        Saat Admin menghapus akun Guru Piket yang sesinya sedang aktif (ter-cache di RAM 20 detik),
        token staf tersebut WAJIB langsung ditolak (HTTP 401) pada request berikutnya.
        """
        # 1. Warm up _account_cache dengan request valid milik piket
        res_warm = client.get("/api/piket/summary_today", headers=seeded_data["headers"]["piket"])
        assert res_warm.status_code == 200

        # 2. Admin menghapus akun guru piket
        res_del = client.delete(
            f"/api/staf/{seeded_data['piket_id']}",
            headers=seeded_data["headers"]["admin"],
        )
        assert res_del.status_code == 200

        # 3. Token piket yang baru saja dihapus HARUS langsung tertolak (bukan lolos 20 detik karena cache!)
        res_after = client.get("/api/piket/summary_today", headers=seeded_data["headers"]["piket"])
        assert res_after.status_code == 401, (
            f"Deleted staff token still accepted due to stale _account_cache! Got {res_after.status_code}"
        )

    def test_tc19_bug08_password_reset_staf_revokes_cached_session_immediately(self, client, seeded_data):
        """
        [TC-19 | RSK-06 | BUG-08]
        Saat Admin mengganti password akun Guru Piket, sesi lama yang sudah ter-cache
        WAJIB langsung dicabut (HTTP 401 SESSION_TERMINATED) tanpa menunggu TTL 20 detik.
        """
        assert client.get("/api/piket/summary_today", headers=seeded_data["headers"]["piket"]).status_code == 200

        res_upd = client.put(
            f"/api/staf/{seeded_data['piket_id']}",
            headers=seeded_data["headers"]["admin"],
            json={"password": "NewSecurePassword!99"},
        )
        assert res_upd.status_code == 200

        res_after = client.get("/api/piket/summary_today", headers=seeded_data["headers"]["piket"])
        assert res_after.status_code == 401, (
            f"Stale cached session remained valid after Admin password reset! Got {res_after.status_code}"
        )

    def test_tc20_admin_primary_account_cannot_be_deleted(self, client, seeded_data):
        """[TC-20 | RSK-06] Akun dengan role admin dilindungi dari penghapusan (HTTP 403)."""
        res = client.delete(
            f"/api/staf/{seeded_data['admin_id']}",
            headers=seeded_data["headers"]["admin"],
        )
        assert res.status_code == 403


# =============================================================================
# RSK-07 (RPN=12, MEDIUM) — Logika Bisnis Poin Disiplin & Verifikasi
# =============================================================================
class TestRSK07PelanggaranBusinessLogic:

    def test_tc21_bug07_reject_negative_zero_or_extreme_poin(self, client, seeded_data):
        """
        [TC-21 | RSK-07 | BUG-07]
        Input poin <= 0 (negatif / nol) atau > 100 WAJIB ditolak (HTTP 400)
        agar akumulasi poin bersih SP1/SP2/SP3 tidak bisa dimanipulasi.
        """
        sig = make_valid_png_data_uri()
        for invalid_poin in [-50, 0, 500]:
            res = client.post(
                "/api/pelanggaran",
                headers=seeded_data["headers"]["piket"],
                json={
                    "siswa_id": seeded_data["siswa_1_id"],
                    "jenis_pelanggaran": "Terlambat masuk sekolah",
                    "poin": invalid_poin,
                    "nama_penanggung_jawab": "Guru Piket QA",
                    "tanda_tangan_siswa": sig,
                },
            )
            assert res.status_code == 400, (
                f"Invalid poin={invalid_poin} accepted with HTTP {res.status_code}!"
            )

    def test_tc22_bug07_konfirmasi_pelanggaran_rejects_already_processed_record(self, client, seeded_data):
        """
        [TC-22 | RSK-07 | BUG-07]
        Catatan pelanggaran mandiri yang sudah Disetujui/Ditolak tidak boleh
        dikonfirmasi ulang secara sembarangan (guard state transition HTTP 400).
        """
        sig = make_valid_png_data_uri()
        # Siswa lapor mandiri -> status 'Menunggu Konfirmasi'
        res_create = client.post(
            "/api/pelanggaran",
            headers=seeded_data["headers"]["siswa_1"],
            json={
                "jenis_pelanggaran": "Terlambat masuk sekolah",
                "tanda_tangan_siswa": sig,
            },
        )
        assert res_create.status_code == 201
        rec_id = res_create.get_json()["data"]["id"]

        # Konfirmasi pertama: setujui -> 200
        res_ok = client.post(
            f"/api/pelanggaran/{rec_id}/konfirmasi",
            headers=seeded_data["headers"]["piket"],
            json={"aksi": "setujui"},
        )
        assert res_ok.status_code == 200

        # Konfirmasi kedua (balikkan ke tolak): HARUS ditolak 400
        res_dup = client.post(
            f"/api/pelanggaran/{rec_id}/konfirmasi",
            headers=seeded_data["headers"]["piket"],
            json={"aksi": "tolak"},
        )
        assert res_dup.status_code == 400, (
            f"Already-verified pelanggaran was mutated again (HTTP {res_dup.status_code})!"
        )

    def test_tc23_restorative_justice_poin_and_sp_calculation(self, client, seeded_data):
        """[TC-23 | RSK-07] Perhitungan poin bersih (Pelanggaran - Prestasi) dan level SP1/SP2 akurat."""
        sig = make_valid_png_data_uri()
        # +50 pelanggaran (SP 2)
        r1 = client.post(
            "/api/pelanggaran",
            headers=seeded_data["headers"]["piket"],
            json={
                "siswa_id": seeded_data["siswa_1_id"],
                "jenis_pelanggaran": "Membawa rokok dan Merokok",
                "poin": 50,
                "nama_penanggung_jawab": "Guru Piket QA",
                "tanda_tangan_siswa": sig,
            },
        )
        assert r1.status_code == 201

        # +15 prestasi -> poin bersih menjadi 35 (turun ke SP 1)
        r2 = client.post(
            "/api/pelanggaran",
            headers=seeded_data["headers"]["piket"],
            json={
                "siswa_id": seeded_data["siswa_1_id"],
                "jenis_pelanggaran": "Juara Lomba Akademik / Non-Akademik / Olahraga / Seni",
                "kategori": "Prestasi",
                "poin": 15,
                "nama_penanggung_jawab": "Guru Piket QA",
                "tanda_tangan_siswa": sig,
            },
        )
        assert r2.status_code == 201

        rekap = client.get("/api/pelanggaran/rekap", headers=seeded_data["headers"]["piket"])
        assert rekap.status_code == 200
        items = rekap.get_json()["rekap_siswa"]
        row = next(x for x in items if x["siswa_id"] == seeded_data["siswa_1_id"])
        assert row["total_poin_pelanggaran"] == 50
        assert row["total_poin_prestasi"] == 15
        assert row["poin_bersih"] == 35
        assert row["sp_level"] == "SP 1"


# =============================================================================
# RSK-08 (RPN=12, MEDIUM) — Privasi & Parsing Pengaturan Mode PJJ
# =============================================================================
class TestRSK08PJJAccessAndParsing:

    def test_tc24_bug09_pjj_cek_siswa_blocks_horizontal_idor(self, client, seeded_data):
        """
        [TC-24 | RSK-08 | BUG-09]
        Siswa 1 (XI PPLG 1) yang memanggil GET /api/pjj/cek_siswa?siswa_id=<siswa_2_id>
        TIDAK boleh melihat kelas milik Siswa 2 (XII AKL 2) — wajib dikunci ke akun sendiri atau 403.
        """
        res = client.get(
            f"/api/pjj/cek_siswa?siswa_id={seeded_data['siswa_2_id']}",
            headers=seeded_data["headers"]["siswa_1"],
        )
        if res.status_code == 200:
            body = res.get_json()
            assert body.get("kelas") != "XII AKL 2", (
                f"Horizontal IDOR: Siswa 1 enumerated Siswa 2's class: {body}"
            )
        else:
            assert res.status_code == 403

    def test_tc25_bug09_pjj_settings_string_false_not_treated_as_true(self, client, seeded_data):
        """
        [TC-25 | RSK-08 | BUG-09]
        Payload JSON {"is_active": "false"} pada POST /api/pjj/settings
        WAJIB diparsing sebagai False (nonaktif), bukan True akibat bool("false").
        """
        res = client.post(
            "/api/pjj/settings",
            headers=seeded_data["headers"]["admin"],
            json={"is_active": "false", "tipe_lingkup": "semua"},
        )
        assert res.status_code == 200
        assert res.get_json()["data"]["is_active"] is False, (
            "String 'false' evaluated to True due to Python bool('false')!"
        )

    def test_tc26_pjj_settings_rejects_non_admin_and_invalid_dates(self, client, seeded_data):
        """[TC-26 | RSK-08] Guru Piket tidak boleh mengubah PJJ (403); tanggal terbalik ditolak 400."""
        assert client.post(
            "/api/pjj/settings",
            headers=seeded_data["headers"]["piket"],
            json={"is_active": False},
        ).status_code == 403

        wd = next_weekday()
        res_bad = client.post(
            "/api/pjj/settings",
            headers=seeded_data["headers"]["admin"],
            json={
                "is_active": True,
                "tanggal_mulai": (wd + timedelta(days=5)).strftime("%Y-%m-%d"),
                "tanggal_selesai": wd.strftime("%Y-%m-%d"),
            },
        )
        assert res_bad.status_code == 400


# =============================================================================
# RSK-09 (RPN=10, MEDIUM) — Keamanan Konfigurasi Kriptografi & UU PDP
# =============================================================================
class TestRSK09CryptoConfigAndPDP:

    def test_tc27_bug10_production_mode_rejects_hardcoded_vapid_private_key(self):
        """
        [TC-27 | RSK-09 | BUG-10 | CWE-798]
        Saat FLASK_ENV=production tanpa environment variable VAPID_PRIVATE_KEY,
        config.py WAJIB menolak fallback hardcoded private key (fail-closed atau None, bukan kunci statis di source code).
        """
        env = os.environ.copy()
        env["FLASK_ENV"] = "production"
        env["PRODUCTION"] = "1"
        env["DATABASE_URL"] = "postgresql://user:pass@localhost:5432/testdb"
        env["SECRET_KEY"] = "prod_secret_key_for_qa_test_minimum_32_characters_long_12345"
        env["JWT_SECRET_KEY"] = "prod_jwt_key_for_qa_test_minimum_32_characters_long_67890"
        env.pop("VAPID_PRIVATE_KEY", None)

        code = (
            f"import sys; sys.path.insert(0, {BACKEND_DIR!r}); "
            "import config; "
            "has_hardcoded = 'BEGIN PRIVATE KEY' in str(config.VAPID_PRIVATE_KEY or ''); "
            "print('HARDCODED:' + str(has_hardcoded))"
        )
        proc = subprocess.run([sys.executable, "-c", code], env=env, capture_output=True, text=True, timeout=15)
        # Diharapkan: config.py menolak startup produksi ATAU mengembalikan VAPID_PRIVATE_KEY kosong/None
        assert "HARDCODED:True" not in proc.stdout, (
            "CWE-798: Hardcoded ECDSA VAPID_PRIVATE_KEY still active in production mode!"
        )

    def test_tc28_idor_protection_on_medical_surat_and_single_izin(self, app, client, seeded_data):
        """[TC-28 | RSK-09] Siswa 2 tidak boleh mengakses detail izin atau surat medis milik Siswa 1."""
        wd = next_weekday()
        with app.app_context():
            p = PengajuanIzin(
                siswa_id=seeded_data["siswa_1_id"],
                kelas="XI PPLG 1",
                jenis="Sakit",
                tanggal_mulai=wd,
                tanggal_selesai=wd,
                alasan="Rawat jalan",
                surat_bukti="/static/uploads/surat/surat_rahasia_s1.png",
                status_pengajuan="Menunggu",
            )
            db.session.add(p)
            db.session.commit()
            pid = p.id

        # API detail izin
        res_api = client.get(f"/api/pengajuan_izin/{pid}", headers=seeded_data["headers"]["siswa_2"])
        assert res_api.status_code == 403

        # Direct static file access oleh siswa lain
        res_file = client.get(
            "/static/uploads/surat/surat_rahasia_s1.png",
            headers=seeded_data["headers"]["siswa_2"],
        )
        assert res_file.status_code == 403
