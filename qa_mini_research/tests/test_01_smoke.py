"""
Pertemuan 7 — Smoke Test Suite (Verifikasi Instalasi, Konfigurasi & Baseline Sistem)
====================================================================================
Memverifikasi bahwa environment pengujian (pytest + isolated SQLite DB harness),
seluruh blueprint Flask utama, header keamanan HTTP, autentikasi multi-peran,
dan proteksi endpoint dasar berfungsi dengan baik.
"""

import os
import pytest
from conftest import BACKEND_DIR


class TestSmokeEnvironment:
    """Smoke tests untuk memastikan sistem siap diuji pada tahap RBT & Fault Localization."""

    def test_smk_01_health_check_and_ai_models(self, client):
        res = client.get("/api/health")
        assert res.status_code == 200
        body = res.get_json()
        assert body["status"] == "healthy"
        assert body["checks"]["database"]["status"] == "connected"
        weights_dir = os.path.join(BACKEND_DIR, "models_weights")
        has_weights = (
            os.path.exists(os.path.join(weights_dir, "face_detection_yunet_2023mar.onnx"))
            and os.path.exists(os.path.join(weights_dir, "face_recognition_sface_2021dec.onnx"))
        )
        if has_weights:
            assert body["checks"]["biometric_ai"]["status"] == "ready"
        else:
            assert body["checks"]["biometric_ai"]["status"] in ("ready", "unavailable")

    def test_smk_02_security_headers_present(self, client):
        res = client.get("/api/health")
        assert res.headers.get("X-Content-Type-Options") == "nosniff"
        assert res.headers.get("X-Frame-Options") == "SAMEORIGIN"
        assert res.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
        assert "default-src 'self'" in res.headers.get("Content-Security-Policy", "")
        assert "unsafe-eval" not in res.headers.get("Content-Security-Policy", "")
        assert "camera=(self)" in res.headers.get("Permissions-Policy", "")

    def test_smk_03_public_endpoints_accessible(self, client):
        for ep in [
            "/api/pelanggaran/master",
            "/api/pjj/status",
            "/api/hari_libur/status_today",
            "/api/push/vapid_public_key",
        ]:
            res = client.get(ep)
            assert res.status_code == 200, f"Public endpoint {ep} returned {res.status_code}"

    def test_smk_04_protected_endpoints_reject_anonymous(self, client):
        for ep in [
            "/api/siswa",
            "/api/staf",
            "/api/pengajuan_izin",
            "/api/piket/summary_today",
            "/api/pelanggaran",
        ]:
            res = client.get(ep)
            assert res.status_code == 401, f"Protected endpoint {ep} should return 401, got {res.status_code}"

    def test_smk_05_multirole_login_and_session_verification(self, client, seeded_data):
        # Admin login
        res_admin = client.post("/api/auth/login", json={
            "username": "qa_admin",
            "password": "AdminPassword!21",
        })
        assert res_admin.status_code == 200
        tok_admin = res_admin.get_json()["token"]
        ver = client.get("/api/auth/verify_session", headers={"Authorization": f"Bearer {tok_admin}"})
        assert ver.status_code == 200
        assert ver.get_json()["user"]["role"] == "admin"

        # Siswa login
        res_siswa = client.post("/api/auth/login", json={
            "username": "20260001",
            "password": "SiswaPass!21",
        })
        assert res_siswa.status_code == 200
        assert res_siswa.get_json()["user"]["role"] == "siswa"

    def test_smk_06_sensitive_static_files_protected(self, client):
        for path in [
            "/static/uploads/surat/test_medis.jpg",
            "/static/uploads/SURAT/test_medis.jpg",
            "/static/uploads/signatures/sig_test.png",
            "/static/uploads/avatars/avatar_test.jpg",
        ]:
            res = client.get(path)
            assert res.status_code == 401, f"Sensitive static path {path} leaked ({res.status_code})"

    def test_smk_07_unknown_route_returns_json_404(self, client):
        res = client.get("/api/endpoint_tidak_ada_smkn21")
        assert res.status_code == 404
        assert res.get_json()["success"] is False
