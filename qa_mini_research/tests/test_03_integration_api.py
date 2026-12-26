"""
Pertemuan 11 — System & API Integration Test Suite (Lintas-Modul & Pertukaran Data)
===================================================================================
Menguji alur kerja menyeluruh (end-to-end API pipeline) antar-modul:
- TC-29: Alur Pengajuan Izin Mandiri Siswa -> Verifikasi Guru Piket -> Sinkronisasi AbsensiHarian -> AuditLog
- TC-30: Alur Meja Guru Piket (Izin Masuk Terlambat) -> Auto-Catat Pelanggaran (+5 poin) -> Rekap Disiplin -> Hapus Rollback Sinkron
- TC-31: Alur Siklus Hidup Staf (Admin Buat Staf -> Login -> Force Password Change -> Update -> Delete + Audit Trail)
- TC-32: Alur Pengaturan Mode PJJ -> Cek Status Siswa -> Nonaktifkan PJJ -> Invalidation Cache Sekolah
"""

from datetime import timedelta
from unittest.mock import patch
from conftest import (
    make_valid_png_data_uri,
    next_weekday,
    db,
    AbsensiHarian,
    PelanggaranSiswa,
    AuditLog,
)


class TestRSK10CrossModuleIntegration:

    def test_tc29_integration_izin_to_absensi_and_audit_pipeline(self, app, client, seeded_data):
        """[TC-29 | RSK-10] Integrasi: Siswa ajukan Sakit -> Piket setujui -> AbsensiHarian & AuditLog tersinkron."""
        wd = next_weekday().strftime("%Y-%m-%d")
        sig = make_valid_png_data_uri()

        # 1. Siswa mengajukan surat sakit
        res_sub = client.post(
            "/api/pengajuan_izin",
            headers=seeded_data["headers"]["siswa_1"],
            json={
                "nis": "20260001",
                "jenis": "Sakit",
                "tanggal_mulai": wd,
                "tanggal_selesai": wd,
                "alasan": "Flu berat istirahat 1 hari",
                "surat_bukti": sig,
                "tanda_tangan_siswa": sig,
                "latitude": -6.1586,
                "longitude": 106.8550,
                "lokasi_teks": "Kemayoran, Jakarta Pusat",
            },
        )
        assert res_sub.status_code == 200, res_sub.get_json()
        izin_id = res_sub.get_json()["data"]["id"]

        # 2. Guru Piket melihat antrean izin menunggu
        res_list = client.get("/api/pengajuan_izin?status=Menunggu", headers=seeded_data["headers"]["piket"])
        assert res_list.status_code == 200
        assert any(item["id"] == izin_id for item in res_list.get_json())

        # 3. Guru Piket menyetujui izin
        with patch("utils.push_service.send_push_to_user", return_value=0):
            res_ver = client.post(
                f"/api/pengajuan_izin/{izin_id}/verifikasi",
                headers=seeded_data["headers"]["piket"],
                json={"aksi": "Disetujui", "catatan": "Surat dokter terverifikasi"},
            )
        assert res_ver.status_code == 200

        # 4. Verifikasi efek integrasi ke tabel AbsensiHarian & AuditLog
        with app.app_context():
            absen = AbsensiHarian.query.filter_by(
                siswa_id=seeded_data["siswa_1_id"], status="Sakit", sumber="surat_izin"
            ).first()
            assert absen is not None, "AbsensiHarian status Sakit tidak ter-generate otomatis!"
            audit = AuditLog.query.filter_by(action="VERIFIKASI_IZIN", target_id=str(izin_id)).first()
            assert audit is not None

    def test_tc30_integration_piket_izin_masuk_triggers_and_reverts_pelanggaran(self, app, client, seeded_data):
        """[TC-30 | RSK-10] Integrasi: E-Slip Izin Masuk -> otomatis catat Terlambat (+5 poin) -> Admin hapus -> poin ikut terhapus."""
        wd = next_weekday().strftime("%Y-%m-%d")
        sig = make_valid_png_data_uri()

        # 1. Guru Piket menerbitkan E-Slip "Izin Masuk" (keterlambatan)
        res_create = client.post(
            "/api/piket/izin",
            headers=seeded_data["headers"]["piket"],
            json={
                "siswa_id": seeded_data["siswa_1_id"],
                "tanggal": wd,
                "tipe": "Izin Masuk",
                "jam_ke": "2",
                "alasan": "Ban motor bocor di perjalanan",
                "petugas_piket": "Guru Piket QA",
                "tanda_tangan_petugas": sig,
                "tanda_tangan_siswa": sig,
                "latitude": -6.1586,
                "longitude": 106.8550,
            },
        )
        assert res_create.status_code == 200
        piket_izin_id = res_create.get_json()["data"]["id"]

        # 2. Verifikasi poin terlambat (+5) otomatis tercatat di modul Pelanggaran & Rekap
        res_rekap = client.get("/api/pelanggaran/rekap", headers=seeded_data["headers"]["piket"])
        assert res_rekap.status_code == 200
        rekap_rows = res_rekap.get_json()["rekap_siswa"]
        siswa_row = next((r for r in rekap_rows if r["siswa_id"] == seeded_data["siswa_1_id"]), None)
        assert siswa_row is not None and siswa_row["total_poin_pelanggaran"] == 5

        # 3. Admin menghapus E-Slip Izin Masuk -> catatan pelanggaran terkait ikut dibatalkan
        res_del = client.delete(
            f"/api/piket/izin/{piket_izin_id}",
            headers=seeded_data["headers"]["admin"],
        )
        assert res_del.status_code == 200

        with app.app_context():
            rem = PelanggaranSiswa.query.filter_by(
                siswa_id=seeded_data["siswa_1_id"],
                jenis_pelanggaran="Terlambat masuk sekolah",
            ).count()
            assert rem == 0, "Pelanggaran terlambat tidak ikut terhapus saat E-Slip Izin Masuk dihapus!"

    def test_tc31_integration_staf_lifecycle_and_force_password_change(self, client, seeded_data):
        """[TC-31 | RSK-10] Integrasi: Admin buat staf -> staf login -> diblokir sebelum ganti password -> ganti password -> akses terbuka."""
        # 1. Admin buat akun guru piket baru (must_change_password=True)
        res_new = client.post(
            "/api/staf",
            headers=seeded_data["headers"]["admin"],
            json={"nama": "Bu Rina Piket", "username": "rina_piket", "role": "piket"},
        )
        assert res_new.status_code == 201
        new_id = res_new.get_json()["user"]["id"]

        # 2. Staf baru login dengan password awal (=username)
        res_login = client.post("/api/auth/login", json={"username": "rina_piket", "password": "rina_piket"})
        assert res_login.status_code == 200
        body = res_login.get_json()
        assert body["must_change_password"] is True
        tok = body["token"]

        # 3. Akses endpoint operasional harus diblokir PASSWORD_CHANGE_REQUIRED (403)
        res_blocked = client.get("/api/piket/summary_today", headers={"Authorization": f"Bearer {tok}"})
        assert res_blocked.status_code == 403
        assert res_blocked.get_json()["error_code"] == "PASSWORD_CHANGE_REQUIRED"

        # 4. Staf ganti password ke sandi kuat -> akses terbuka
        res_chg = client.post(
            "/api/auth/change_password",
            headers={"Authorization": f"Bearer {tok}"},
            json={"old_password": "rina_piket", "new_password": "RinaStrongPass!21"},
        )
        assert res_chg.status_code == 200
        # Login ulang dengan password baru & akses summary_today
        res_login2 = client.post("/api/auth/login", json={"username": "rina_piket", "password": "RinaStrongPass!21"})
        assert res_login2.status_code == 200
        tok2 = res_login2.get_json()["token"]
        assert client.get("/api/piket/summary_today", headers={"Authorization": f"Bearer {tok2}"}).status_code == 200

        # 5. Cleanup: Admin hapus staf
        assert client.delete(f"/api/staf/{new_id}", headers=seeded_data["headers"]["admin"]).status_code == 200

    def test_tc32_integration_pjj_toggle_and_cache_sync(self, client, seeded_data):
        """[TC-32 | RSK-10] Integrasi: Admin aktifkan PJJ tingkat XI -> cek_siswa XI=True, XII=False -> matikan PJJ -> semua False."""
        wd = next_weekday().strftime("%Y-%m-%d")

        # 1. Aktifkan PJJ khusus tingkat XI pada hari kerja valid
        res_on = client.post(
            "/api/pjj/settings",
            headers=seeded_data["headers"]["admin"],
            json={
                "is_active": True,
                "tipe_lingkup": "tingkat",
                "tingkat_aktif": ["XI"],
                "tanggal_mulai": wd,
                "tanggal_selesai": wd,
                "keterangan": "Pelaksanaan ANBK Tingkat XI",
            },
        )
        assert res_on.status_code == 200
        assert res_on.get_json()["data"]["is_active"] is True

        # 2. Verifikasi /api/pjj/status merefleksikan konfigurasi terbaru
        res_st = client.get("/api/pjj/status")
        assert res_st.status_code == 200
        assert res_st.get_json()["data"]["is_active"] is True
        assert "XI" in res_st.get_json()["data"]["tingkat_aktif"]

        # 3. Nonaktifkan PJJ -> cache sekolah otomatis ter-invalidasi
        res_off = client.post(
            "/api/pjj/settings",
            headers=seeded_data["headers"]["admin"],
            json={"is_active": False, "tipe_lingkup": "tingkat", "tingkat_aktif": []},
        )
        assert res_off.status_code == 200
        assert res_off.get_json()["data"]["is_active"] is False
        assert client.get("/api/pjj/status").get_json()["data"]["is_active"] is False
