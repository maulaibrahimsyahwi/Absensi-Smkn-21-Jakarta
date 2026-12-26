---
description: Aturan khusus backend Flask, PostgreSQL, Waitress 16-thread concurrency, OpenCV YuNet/SFace, dan keamanan API.
---

# Backend Rules (`backend/`)

## Stack & Konvensi Runtime

- **Framework & WSGI**: Flask 3 + SQLAlchemy + Waitress (`run_production.py`, default `THREADS=16`).
- **Database**: 100% PostgreSQL (Supabase Transaction Mode Pooler port `6543`, `pool_size=20`, `max_overflow=20`, `pool_recycle=180`, `pool_pre_ping=False`). Jangan tambahkan kode bergantung SQLite.
- **Zona Waktu**: Wajib pakai `now_wib()` dan `today_wib()` dari `config.py`.
- **Standar Respons API**: Gunakan `api_success`, `api_error`, dan `api_internal_error` dari `utils/response_utils.py`. **Jangan pernah mengembalikan `str(e)` atau detail exception mentah ke klien.**

## Guardrail Concurrency & Biometrik (Rush Hour 05:00–06:30 WIB)

1. **Isolasi OpenCV per Worker Thread (`face_utils.py`)**:
   - Pertahankan `cv2.setNumThreads(1)` dan `cv2.ocl.setUseOpenCL(False)`.
   - Pertahankan instance YuNet (`get_detector()`) dan SFace (`get_recognizer()`) dalam `threading.local()` (`_tls`). Jangan jadikan objek OpenCV global shared antar thread.
   - Jaga batas proteksi DoS/OOM (`MAX_IMAGE_B64_LEN`, `MAX_PIXELS_ALLOWED`, `MAX_DIM_ALLOWED`, `MAX_DETECT_DIM`).
2. **Jangan blokir 16 thread Waitress**:
   - Setiap panggilan HTTP eksternal (Web Push, geocode, dll.) wajib memakai `timeout` pendek dan validasi anti-SSRF.
   - Waspadai kondisi balap (TOCTOU) pada operasi cek-lalu-tulis (TOTP replay, batas ketua kelas, verifikasi izin, presensi ganda).
3. **Invalidasi Cache Wajib**:
   - Panggil `invalidate_account_cache(role, user_id)` (`utils/auth_middleware.py`) setiap kali ada logout, ganti/reset password, perubahan role staf, reset device, mutasi/alumni, atau ubah status akun.
   - Panggil `invalidate_face_cache(...)` (`utils/helpers.py`) setiap kali encoding wajah, grup kembar (`twin_group_id`/`is_twin`), atau dispensasi medis berubah.

## Guardrail Keamanan, RBAC & Skema

- **Autentikasi & Otorisasi**: Gunakan `@token_required` dan `@role_required([...])`. Jangan percaya header `X-Forwarded-*` kecuali `BEHIND_PROXY=True` (dikelola `ProxyFix` di `app.py`).
- **Perubahan Skema (`models.py`)**: Setiap kolom/tabel baru wajib memiliki perintah migrasi idempoten PostgreSQL (`IF NOT EXISTS`) di `utils/db_migrations.py` dan dipertimbangkan dalam `utils/backup_utils.py`.
- **Upload & File Sensitif**: Validasi magic bytes/ekstensi/ukuran file, periksa nilai balik `save_base64_file()` terhadap `None`, dan tegakkan least-privilege per role pada static/upload routes.

## Perintah Verifikasi Backend

```powershell
# Syntax check cepat
backend\venv\Scripts\python.exe -m py_compile backend\app.py backend\face_utils.py

# Jalankan test relevan (dari root repo atau folder backend)
backend\venv\Scripts\pytest.exe backend\test_liveness_enhancements.py
```

Suite test utama di `backend/`:
- Biometrik & Kiosk: `test_liveness_enhancements.py`, `test_offline_kiosk_tablet_remediation.py`, `test_rush_hour_optimizations.py`, `test_twin_and_push_notifications.py`.
- Keamanan & RBAC: `test_security_audit.py`, `test_audit_vulnerability_fixes.py`, `test_burp_scan_fixes.py`, `test_geo_upload_csp_hardening.py`, `test_pentest_subtle_fixes.py`.
- Fitur: `test_features.py`, `test_libur_feature.py`, `test_perpus_role.py`, `test_deep_fixes.py`.
