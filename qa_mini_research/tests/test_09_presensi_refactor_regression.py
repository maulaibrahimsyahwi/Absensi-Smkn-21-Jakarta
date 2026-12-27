"""
Isolated Regression Suite for Refactored Presensi Service Layer
===============================================================
Memverifikasi seluruh kontrak API, binding Flask-Limiter, RBAC, gerbang keamanan
(Anti-NTP, Anti-Fake GPS, Geofence, Disambiguasi Kembar, Tiket Perpus 2-Tahap,
Sanitasi Tanda Tangan OpenCV AUD-09, AUTH-02/AUD-08 Mode Darurat, dan
Earliest-Verified-Timestamp-Wins) pada backend/routes/presensi_routes.py dan
backend/services/presensi/* menggunakan harness SQLite sementara (0% kontak DB produksi).
"""

import base64
import time as time_module
from datetime import datetime, timedelta

from conftest import make_valid_png_data_uri
from config import SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE
from models import (
    db,
    Siswa,
    AbsensiHarian,
    AbsensiPerpustakaan,
    PelanggaranSiswa,
    AuditLog,
)
import routes.presensi_routes as presensi_routes
import services.presensi.tickets as tickets
import services.presensi.harian_service as harian_service
import services.presensi.perpus_service as perpus_service
import services.presensi.offline_sync_service as offline_sync_service


# Hari sekolah deterministik (Senin, 28 Des 2026 — bukan akhir pekan & bukan libur nasional)
SCHOOL_MONDAY_ONTIME = datetime(2026, 12, 28, 6, 15, 0)
SCHOOL_MONDAY_LATE = datetime(2026, 12, 28, 6, 45, 0)
DUMMY_JPEG = (
    "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////"
    "////////////////////////////////////////////////////////////////wgALCAABAAEBAREA"
    "/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA="
)


class TestPresensiRefactorRegression:
    """Regresi menyeluruh setelah ekstraksi presensi_routes -> services/presensi/*."""

    def test_pr_01_blueprint_routes_limiter_bindings_and_shared_stores(self, app):
        rules = {rule.rule: rule.methods for rule in app.url_map.iter_rules()}
        expected_routes = {
            "/api/presensi/status_today": "GET",
            "/api/verify_harian": "POST",
            "/api/verify_perpus": "POST",
            "/api/perpustakaan/verify": "POST",
            "/api/absensi_perpus/tamu": "POST",
            "/api/absensi_perpus/<int:visit_id>/signature": "GET",
            "/api/sekolah/lokasi": "GET",
            "/api/presensi/sync_offline": "POST",
        }
        for path, method in expected_routes.items():
            assert path in rules, f"Route {path} tidak terdaftar pada app.url_map"
            assert method in rules[path], f"Method {method} tidak aktif pada {path}"

        # Nama endpoint blueprint wajib identik agar binding Flask-Limiter di app.py tetap menempel
        for endpoint_name in [
            "presensi.get_status_today",
            "presensi.verify_harian",
            "presensi.verify_perpus",
            "presensi.submit_perpus_tamu",
            "presensi.get_perpus_signature",
            "presensi.get_sekolah_lokasi",
            "presensi.sync_offline",
        ]:
            assert endpoint_name in app.view_functions, f"Missing view_function {endpoint_name}"

        # Re-export kompatibilitas menunjuk ke singleton store & lock yang sama
        assert presensi_routes._disambig is tickets._disambig
        assert presensi_routes._disambig_lock is tickets._disambig_lock
        assert presensi_routes._perpus_confirm is tickets._perpus_confirm
        assert presensi_routes._perpus_confirm_lock is tickets._perpus_confirm_lock

    def test_pr_02_sekolah_lokasi_and_status_today_rbac(self, app, client, seeded_data, monkeypatch):
        monkeypatch.setattr(harian_service, "now_wib", lambda: SCHOOL_MONDAY_ONTIME)

        # Public endpoint lokasi sekolah
        res_loc = client.get("/api/sekolah/lokasi")
        assert res_loc.status_code == 200
        loc_data = res_loc.get_json()
        assert "latitude" in loc_data and "longitude" in loc_data

        # Catat kehadiran hanya untuk siswa_2
        with app.app_context():
            db.session.add(
                AbsensiHarian(
                    siswa_id=seeded_data["siswa_2_id"],
                    kelas="XII AKL 2",
                    status="Tepat Waktu",
                    waktu=SCHOOL_MONDAY_ONTIME,
                    sumber="online",
                )
            )
            db.session.commit()

        # Siswa 1 mencoba mengintip status_today siswa_2 via query param -> harus tetap terkunci ke dirinya sendiri
        res_s1 = client.get(
            f"/api/presensi/status_today?siswa_id={seeded_data['siswa_2_id']}",
            headers=seeded_data["headers"]["siswa_1"],
        )
        assert res_s1.status_code == 200
        body_s1 = res_s1.get_json()
        assert body_s1["success"] is True
        assert body_s1["already_attended"] is False
        assert body_s1["is_presensi_open"] is True
        assert isinstance(body_s1["server_epoch_ms"], int)
        assert body_s1["tahun_ajaran"] == "2026/2027"
        assert body_s1["semester"] == "Ganjil"

        # Admin melihat status_today siswa_2 -> terlihat sudah hadir
        res_adm = client.get(
            f"/api/presensi/status_today?siswa_id={seeded_data['siswa_2_id']}",
            headers=seeded_data["headers"]["admin"],
        )
        assert res_adm.status_code == 200
        body_adm = res_adm.get_json()
        assert body_adm["already_attended"] is True
        assert body_adm["data"]["nama"] == "Siti Rahmawati"

    def test_pr_03_verify_harian_anti_ntp_mock_gps_and_geofence(self, app, client, seeded_data, monkeypatch):
        monkeypatch.setattr(harian_service, "now_wib", lambda: SCHOOL_MONDAY_ONTIME)

        # Aktifkan dispensasi medis untuk siswa_1 agar bisa menguji geofence tanpa tergantung liveness token
        with app.app_context():
            s1 = Siswa.query.get(seeded_data["siswa_1_id"])
            s1.medical_exemption_until = SCHOOL_MONDAY_ONTIME.date() + timedelta(days=3)
            s1.medical_exemption_alasan = "Uji Medis QA"
            db.session.commit()

        # 1. Anti-NTP clock tampering (> 120 detik)
        skewed_ms = int((time_module.time() + 500) * 1000)
        res_ntp = client.post(
            "/api/verify_harian",
            json={"client_timestamp": skewed_ms, "latitude": SEKOLAH_LATITUDE, "longitude": SEKOLAH_LONGITUDE},
            headers=seeded_data["headers"]["siswa_1"],
        )
        assert res_ntp.status_code == 403
        assert res_ntp.get_json().get("time_tampered") is True

        # 2. Anti-Fake GPS (is_mock = True)
        res_mock = client.post(
            "/api/verify_harian",
            json={"is_mock": True, "latitude": SEKOLAH_LATITUDE, "longitude": SEKOLAH_LONGITUDE},
            headers=seeded_data["headers"]["siswa_1"],
        )
        assert res_mock.status_code == 403
        assert "lokasi palsu" in res_mock.get_json()["message"].lower()

        # 3. Akurasi mustahil (<= 0)
        res_acc = client.post(
            "/api/verify_harian",
            json={"accuracy": 0, "latitude": SEKOLAH_LATITUDE, "longitude": SEKOLAH_LONGITUDE},
            headers=seeded_data["headers"]["siswa_1"],
        )
        assert res_acc.status_code == 403

        # 4. Luar poligon/radius sekolah (0.0, 0.0)
        res_geo = client.post(
            "/api/verify_harian",
            json={"latitude": 0.0, "longitude": 0.0, "accuracy": 15},
            headers=seeded_data["headers"]["siswa_1"],
        )
        assert res_geo.status_code == 403
        assert "luar area" in res_geo.get_json()["message"].lower()

        # 5. Jauh di luar sekolah dengan akurasi Wi-Fi kasar (±300m) tetap dilaporkan di luar area, bukan sinyal lemah
        res_far_coarse = client.post(
            "/api/verify_harian",
            json={"latitude": -6.21, "longitude": 106.80, "accuracy": 300},
            headers=seeded_data["headers"]["siswa_1"],
        )
        assert res_far_coarse.status_code == 403
        assert "luar area" in res_far_coarse.get_json()["message"].lower()

        # 6. Di dekat/dalam sekolah dengan akurasi lemah (±300m) tetap ditolak sebagai sinyal GPS terlalu lemah
        res_near_weak = client.post(
            "/api/verify_harian",
            json={
                "latitude": SEKOLAH_LATITUDE + 0.00012,
                "longitude": SEKOLAH_LONGITUDE + 0.00009,
                "accuracy": 300,
            },
            headers=seeded_data["headers"]["siswa_1"],
        )
        assert res_near_weak.status_code == 403
        assert "sinyal gps terlalu lemah" in res_near_weak.get_json()["message"].lower()

    def test_pr_04_verify_harian_medical_exemption_late_and_duplicate(self, app, client, seeded_data, monkeypatch):
        monkeypatch.setattr(harian_service, "now_wib", lambda: SCHOOL_MONDAY_LATE)
        monkeypatch.setattr(
            harian_service,
            "verify_face",
            lambda *args, **kwargs: {"success": False, "message": "Wajah tertutup perban"},
        )
        monkeypatch.setattr(harian_service, "_send_harian_push_nonblocking", lambda *args, **kwargs: None)

        with app.app_context():
            s1 = Siswa.query.get(seeded_data["siswa_1_id"])
            s1.medical_exemption_until = SCHOOL_MONDAY_LATE.date() + timedelta(days=5)
            s1.medical_exemption_alasan = "Cedera Wajah"
            db.session.commit()

        payload = {
            "image": DUMMY_JPEG,
            "latitude": SEKOLAH_LATITUDE + 0.00012,
            "longitude": SEKOLAH_LONGITUDE + 0.00009,
            "accuracy": 12,
        }
        res_ok = client.post("/api/verify_harian", json=payload, headers=seeded_data["headers"]["siswa_1"])
        assert res_ok.status_code == 200, res_ok.get_json()
        body = res_ok.get_json()
        assert body["success"] is True
        assert body["is_medical_exempt"] is True
        assert "Terlambat" in body["status"]
        assert "Dispensasi Medis" in body["status"]

        # Pastikan pelanggaran terlambat otomatis tercatat
        with app.app_context():
            pel = PelanggaranSiswa.query.filter_by(siswa_id=seeded_data["siswa_1_id"]).all()
            assert len(pel) == 1
            assert "Terlambat" in pel[0].jenis_pelanggaran

        # Kirim ulang hari yang sama -> ditolak sebagai already_attended
        res_dup = client.post("/api/verify_harian", json=payload, headers=seeded_data["headers"]["siswa_1"])
        assert res_dup.status_code == 400
        assert res_dup.get_json().get("already_attended") is True

    def test_pr_05_verify_harian_kiosk_disambiguation_ticket_lifecycle(self, app, client, seeded_data, monkeypatch):
        monkeypatch.setattr(harian_service, "now_wib", lambda: SCHOOL_MONDAY_ONTIME)
        monkeypatch.setattr(harian_service, "_send_harian_push_nonblocking", lambda *args, **kwargs: None)

        tickets._disambig.clear()
        piket_id = seeded_data["piket_id"]
        s1_id = seeded_data["siswa_1_id"]
        s2_id = seeded_data["siswa_2_id"]

        ticket = tickets._create_disambig_ticket(
            piket_id,
            [s1_id, s2_id],
            {s1_id: 0.72, s2_id: 0.71},
        )

        # 1. Percobaan PIN salah -> retry=True, sisa 2 percobaan
        res_wrong = client.post(
            "/api/verify_harian",
            json={"disambiguation_ticket": ticket, "second_factor": "999"},
            headers=seeded_data["headers"]["piket"],
        )
        assert res_wrong.status_code == 400
        wrong_body = res_wrong.get_json()
        assert wrong_body["needs_disambiguation"] is True
        assert wrong_body["retry"] is True

        # 2. Percobaan PIN benar ("001" -> cocok dengan NIS siswa_1 "20260001")
        res_ok = client.post(
            "/api/verify_harian",
            json={"disambiguation_ticket": ticket, "second_factor": "001"},
            headers=seeded_data["headers"]["piket"],
        )
        assert res_ok.status_code == 200, res_ok.get_json()
        ok_body = res_ok.get_json()
        assert ok_body["success"] is True
        assert ok_body["siswa"]["id"] == s1_id

        # 3. Tiket sekali pakai tidak bisa digunakan ulang
        res_replay = client.post(
            "/api/verify_harian",
            json={"disambiguation_ticket": ticket, "second_factor": "001"},
            headers=seeded_data["headers"]["piket"],
        )
        assert res_replay.status_code == 400
        assert "kedaluwarsa" in res_replay.get_json()["message"].lower()

    def test_pr_06_verify_perpus_rbac_confirm_ticket_and_cooldown(self, app, client, seeded_data, monkeypatch):
        monkeypatch.setattr(perpus_service, "now_wib", lambda: SCHOOL_MONDAY_ONTIME)
        tickets._perpus_confirm.clear()

        # Siswa dilarang mengakses endpoint presensi perpustakaan (kedua alias URL)
        for ep in ("/api/verify_perpus", "/api/perpustakaan/verify"):
            res_s = client.post(ep, json={"keperluan": "Membaca"}, headers=seeded_data["headers"]["siswa_1"])
            assert res_s.status_code == 403

        perpus_headers = {**seeded_data["headers"]["perpus"], "X-Device-Id": "DEV-PERPUS-QA-01"}

        # Tahap 2 konfirmasi tiket sekali pakai dari kiosk perpus
        c_ticket = tickets._create_perpus_confirm_ticket(
            seeded_data["perpus_id"], seeded_data["siswa_1_id"], 95.2
        )
        res_confirm = client.post(
            "/api/verify_perpus",
            json={"confirm_ticket": c_ticket, "keperluan": "Membaca Buku Pelajaran"},
            headers=perpus_headers,
        )
        assert res_confirm.status_code == 200, res_confirm.get_json()
        body_c = res_confirm.get_json()
        assert body_c["success"] is True
        assert body_c["siswa"]["id"] == seeded_data["siswa_1_id"]

        # Replay tiket yang sama -> ditolak (400)
        res_replay = client.post(
            "/api/verify_perpus",
            json={"confirm_ticket": c_ticket, "keperluan": "Membaca Buku Pelajaran"},
            headers=perpus_headers,
        )
        assert res_replay.status_code == 400

        # Selaraskan timestamp kunjungan ke waktu deterministik pengujian agar jendela cooldown 5 menit teruji akurat
        with app.app_context():
            first_visit = AbsensiPerpustakaan.query.filter_by(siswa_id=seeded_data["siswa_1_id"]).first()
            assert first_visit is not None
            first_visit.waktu = SCHOOL_MONDAY_ONTIME
            db.session.commit()

        # Tiket baru dalam jendela cooldown 5 menit via /api/verify_perpus (role perpus) -> already_recorded=True
        c_ticket_2 = tickets._create_perpus_confirm_ticket(
            seeded_data["perpus_id"], seeded_data["siswa_1_id"], 95.2
        )
        res_cd = client.post(
            "/api/verify_perpus",
            json={"confirm_ticket": c_ticket_2, "keperluan": "Meminjam Buku"},
            headers=perpus_headers,
        )
        assert res_cd.status_code == 200, res_cd.get_json()
        assert res_cd.get_json().get("already_recorded") is True

        # Verifikasi alias route /api/perpustakaan/verify tetap aktif untuk admin & menghormati cooldown
        c_ticket_adm = tickets._create_perpus_confirm_ticket(
            seeded_data["admin_id"], seeded_data["siswa_1_id"], 95.2
        )
        res_alias = client.post(
            "/api/perpustakaan/verify",
            json={"confirm_ticket": c_ticket_adm, "keperluan": "Meminjam Buku"},
            headers=seeded_data["headers"]["admin"],
        )
        assert res_alias.status_code == 200, res_alias.get_json()
        assert res_alias.get_json().get("already_recorded") is True

        with app.app_context():
            assert AbsensiPerpustakaan.query.filter_by(siswa_id=seeded_data["siswa_1_id"]).count() == 1

    def test_pr_07_perpus_tamu_signature_sanitization_dedup_and_fetch(self, app, client, seeded_data, monkeypatch):
        monkeypatch.setattr(perpus_service, "now_wib", lambda: SCHOOL_MONDAY_ONTIME)

        # Role siswa ditolak (403)
        res_forbid = client.post(
            "/api/absensi_perpus/tamu",
            json={"nama_tamu": "Tamu Uji"},
            headers=seeded_data["headers"]["siswa_1"],
        )
        assert res_forbid.status_code == 403

        perpus_headers = {**seeded_data["headers"]["perpus"], "X-Device-Id": "DEV-PERPUS-QA-01"}

        # Payload poliglot / bukan magic bytes PNG asli ditolak (AUD-09)
        fake_b64 = base64.b64encode(b"<html><script>alert(1)</script>" + b"X" * 100).decode("ascii")
        res_poly = client.post(
            "/api/absensi_perpus/tamu",
            json={
                "nama_tamu": "Bapak Pengawas",
                "status_instansi": "Suku Dinas Pendidikan",
                "keperluan": "Kunjungan Monitoring",
                "tanda_tangan_tamu": f"data:image/png;base64,{fake_b64}",
            },
            headers=perpus_headers,
        )
        assert res_poly.status_code == 400
        assert "header biner" in res_poly.get_json()["message"].lower()

        # Tanda tangan PNG asli valid -> 201 + enkripsi + audit log
        valid_sig = make_valid_png_data_uri()
        payload = {
            "nama_tamu": "Bapak Pengawas Dinas",
            "status_instansi": "Sudin Pendidikan Jakpus",
            "kontak_tamu": "081234567890",
            "keperluan": "Monitoring Perpustakaan Sekolah",
            "tanda_tangan_tamu": valid_sig,
        }
        res_ok = client.post("/api/absensi_perpus/tamu", json=payload, headers=perpus_headers)
        assert res_ok.status_code == 201, res_ok.get_json()
        visit_id = res_ok.get_json()["data"]["id"]

        # Double-tap dalam 2 menit -> 200 already_recorded
        res_dup = client.post("/api/absensi_perpus/tamu", json=payload, headers=perpus_headers)
        assert res_dup.status_code == 200
        assert res_dup.get_json().get("already_recorded") is True

        # Fetch signature terdekripsi via GET /api/absensi_perpus/<visit_id>/signature
        res_sig = client.get(
            f"/api/absensi_perpus/{visit_id}/signature",
            headers=perpus_headers,
        )
        assert res_sig.status_code == 200
        sig_data = res_sig.get_json()["data"]
        assert sig_data["tanda_tangan_tamu"].startswith("data:image/png;base64,")

        # Pastikan audit log TAMU_PERPUSTAKAAN tercatat
        with app.app_context():
            audit = AuditLog.query.filter_by(action="TAMU_PERPUSTAKAAN", target_id=str(visit_id)).first()
            assert audit is not None

    def test_pr_08_sync_offline_limits_guards_and_earliest_timestamp_wins(
        self, app, client, seeded_data, monkeypatch
    ):
        monkeypatch.setattr(offline_sync_service, "now_wib", lambda: SCHOOL_MONDAY_LATE)
        monkeypatch.setattr(
            offline_sync_service,
            "verify_face",
            lambda *args, **kwargs: {"success": False, "message": "Mock non-match"},
        )

        # 1. Batch kosong & batch > 10 ditolak (HTTP 400)
        res_empty = client.post(
            "/api/presensi/sync_offline",
            json={"records": []},
            headers=seeded_data["headers"]["piket"],
        )
        assert res_empty.status_code == 400

        res_over = client.post(
            "/api/presensi/sync_offline",
            json={"records": [{"id": f"r-{i}"} for i in range(11)]},
            headers=seeded_data["headers"]["piket"],
        )
        assert res_over.status_code == 400

        # 2. Timestamp masa depan (>5 menit) & kedaluwarsa (>48 jam) ditolak per-item
        res_time_guards = client.post(
            "/api/presensi/sync_offline",
            json={
                "records": [
                    {
                        "id": "future-1",
                        "mode": "kiosk",
                        "image": DUMMY_JPEG,
                        "captured_at": (SCHOOL_MONDAY_LATE + timedelta(minutes=20)).isoformat(),
                    },
                    {
                        "id": "expired-1",
                        "mode": "kiosk",
                        "image": DUMMY_JPEG,
                        "captured_at": (SCHOOL_MONDAY_LATE - timedelta(hours=72)).isoformat(),
                    },
                ]
            },
            headers=seeded_data["headers"]["piket"],
        )
        assert res_time_guards.status_code == 200
        tg_body = res_time_guards.get_json()
        assert tg_body["failed"] == 2
        assert all(r["status"] == "rejected" for r in tg_body["results"])

        # 3. AUTH-02/AUD-08: Siswa mandiri di luar Mode Darurat Jaringan ditolak
        res_non_darurat = client.post(
            "/api/presensi/sync_offline",
            json={
                "records": [
                    {
                        "id": "siswa-offline-1",
                        "mode": "mandiri",
                        "expected_siswa_id": seeded_data["siswa_1_id"],
                        "image": DUMMY_JPEG,
                        "captured_at": SCHOOL_MONDAY_ONTIME.isoformat(),
                        "latitude": SEKOLAH_LATITUDE,
                        "longitude": SEKOLAH_LONGITUDE,
                    }
                ]
            },
            headers=seeded_data["headers"]["siswa_1"],
        )
        assert res_non_darurat.status_code == 200
        nd_body = res_non_darurat.get_json()
        assert nd_body["failed"] == 1
        assert "mode darurat" in nd_body["results"][0]["reason"].lower()

        # 4. Kiosk Earliest-Verified-Timestamp-Wins + penghapusan penalti Terlambat
        with app.app_context():
            s1 = Siswa.query.get(seeded_data["siswa_1_id"])
            s1.medical_exemption_until = SCHOOL_MONDAY_LATE.date() + timedelta(days=5)
            db.session.add(
                AbsensiHarian(
                    siswa_id=s1.id,
                    kelas=s1.kelas,
                    status="Terlambat",
                    waktu=SCHOOL_MONDAY_LATE,
                    sumber="kiosk",
                )
            )
            db.session.add(
                PelanggaranSiswa(
                    siswa_id=s1.id,
                    nis=s1.nis,
                    nama_siswa=s1.nama,
                    kelas=s1.kelas,
                    tanggal_waktu=SCHOOL_MONDAY_LATE,
                    jenis_pelanggaran="Terlambat Masuk Sekolah (Tercatat Kiosk)",
                    poin=5,
                    nama_penanggung_jawab="Guru Piket",
                    keterangan="Presensi pukul 06:45 WIB",
                )
            )
            db.session.commit()

        # Sinkronkan bukti offline kiosk 06:15 WIB -> harus menang & hapus pelanggaran terlambat
        res_win = client.post(
            "/api/presensi/sync_offline",
            json={
                "records": [
                    {
                        "id": "kiosk-early-1",
                        "mode": "kiosk",
                        "image": DUMMY_JPEG,
                        "expected_siswa_id": seeded_data["siswa_1_id"],
                        "captured_at": SCHOOL_MONDAY_ONTIME.isoformat(),
                    }
                ]
            },
            headers=seeded_data["headers"]["piket"],
        )
        assert res_win.status_code == 200, res_win.get_json()
        win_body = res_win.get_json()
        assert win_body["synced"] == 1
        assert win_body["updated_earlier"] == 1

        with app.app_context():
            absen_after = AbsensiHarian.query.filter_by(siswa_id=seeded_data["siswa_1_id"]).first()
            assert absen_after.waktu == SCHOOL_MONDAY_ONTIME
            assert absen_after.status == "Tepat Waktu"
            assert PelanggaranSiswa.query.filter_by(siswa_id=seeded_data["siswa_1_id"]).count() == 0

        # Sinkronkan bukti lebih lambat (06:45 WIB) -> ditolak sebagai duplikat tanpa degradasi
        res_later = client.post(
            "/api/presensi/sync_offline",
            json={
                "records": [
                    {
                        "id": "kiosk-late-2",
                        "mode": "kiosk",
                        "image": DUMMY_JPEG,
                        "expected_siswa_id": seeded_data["siswa_1_id"],
                        "captured_at": SCHOOL_MONDAY_LATE.isoformat(),
                    }
                ]
            },
            headers=seeded_data["headers"]["piket"],
        )
        assert res_later.status_code == 200
        assert res_later.get_json()["duplicates"] == 1
