---
name: smkn21-security-pdp
description: >-
  Use this skill when adding or modifying Flask API endpoints, authentication,
  RBAC permissions, file uploads, PDF/Excel exports, Web Push subscriptions,
  PWA Service Worker caching, or sensitive student/staff data handling in
  sistem_absensi_smkn21 to enforce security hardening and UU PDP compliance.
---

# Security Hardening & UU PDP Checklist — SMKN 21 Jakarta

Standar keamanan dan kepatuhan privasi (UU PDP No. 27/2022) untuk melindungi data sensitif sekolah (biometrik wajah, tanda tangan digital, dispensasi medis, lokasi GPS, dan akun multi-role) sekaligus mencegah regresi dari temuan `SECURITY_AUDIT_REPORT.md`.

## 1. Autentikasi, Sesi & RBAC (4 Role: `siswa`, `piket`, `perpus`, `admin`)
- Semua endpoint non-publik wajib memakai `@token_required` dan `@role_required([...])` (`backend/utils/auth_middleware.py`) dengan prinsip *least privilege* (contoh: `perpus` tidak boleh mendapat akses wildcard ke dokumen medis/TTD/logbook PKL).
- Verifikasi kepemilikan data (anti-IDOR): akun `siswa` hanya boleh membaca/mengubah data miliknya sendiri (`request.current_user`), bukan berdasarkan `siswa_id` mentah dari body/query.
- Setiap perubahan `role` staf, reset/ganti password, `reset-device`, mutasi/alumni, atau logout wajib mencabut `active_session_token` dan memanggil `invalidate_account_cache(role, user_id)`.
- Perubahan biometrik, status kembar (`twin_group_id`/`is_twin`), atau dispensasi medis wajib memanggil `invalidate_face_cache(...)`.
- Jangan percaya header `X-Forwarded-*` untuk rate limit / HSTS kecuali `BEHIND_PROXY=True` (dikelola `ProxyFix` di `backend/app.py`).

## 2. Anti-SSRF, Web Push & Concurrency (Waitress 16 Thread)
- Endpoint Web Push (`backend/routes/push_routes.py`, `backend/utils/push_service.py`) wajib melewati `validate_push_endpoint()` (HTTPS port 443, allowlist `ALLOWED_PUSH_EXACT_HOSTS` / `ALLOWED_PUSH_HOST_SUFFIXES`, IP publik via `_is_global_ip`), menggunakan `PUSH_REQUEST_TIMEOUT_SECONDS = 5`, dan menolak penimpaan `endpoint` milik pengguna lain.
- Setiap panggilan HTTP keluar (geocode/push/dll.) wajib memiliki `timeout` singkat agar tidak memblokir 16 thread Waitress.
- Lindungi operasi cek-lalu-tulis dari TOCTOU (anti-replay `last_totp_step`, batas ketua kelas, verifikasi izin, presensi ganda) serta struktur dict in-memory dengan `threading.Lock`.

## 3. Upload Berkas, PDF, Excel & Formula Injection
- Semua upload berkas melewati `backend/utils/file_storage.py`:
  - Cek `ALLOWED_SUBFOLDERS`, batas ukuran `max_bytes`, `MAX_IMAGE_DIMENSION = 4096`, dan magic bytes.
  - Untuk PDF (`surat`, `surat_edaran`), wajib lulus `is_safe_pdf_bytes()` (blokir `DANGEROUS_PDF_PATTERNS` + scan stream terkompresi) tanpa fallback raw save.
  - Selalu periksa nilai balik `save_base64_file()` terhadap `None` sebelum menulis path ke database.
- Parsing Excel backend memakai `defusedxml` & mode aman (`read_only`) dengan batas ukuran; di frontend tetap memakai SheetJS terbaru (`xlsx` 0.20.3+ di `frontend/package.json`).
- **Semua ekspor Excel/CSV** (`frontend/src/utils/exportUtils.ts`, `ModalExportLaporanSudin.tsx`, `exportPerpusStatistik.ts`, dll.) wajib menyaring sel string melalui `csvSafe()` (mencegah Formula Injection termasuk yang diawali spasi/tab/newline).

## 4. Privasi Data, Error Disclosure & PWA (`sw.js`)
- **Jangan bocorkan error internal**: gunakan `api_internal_error(exc, ...)` dari `backend/utils/response_utils.py`. Jangan pernah mengembalikan `str(e)` mentah ke respons JSON klien.
- **Data at-rest & log**: enkripsi field sensitif (`face_encoding`, `two_factor_secret`, `tanda_tangan`) dengan `encrypt_field()` (`backend/utils/crypto_utils.py`); jangan log foto base64, password, token JWT, atau secret key.
- **PWA Service Worker (`frontend/public/sw.js`)**: pertahankan aturan **Network-Only** (tidak pernah di-cache di Cache Storage) untuk `/api/`, `/static/uploads/`, `/lampiran`, `/dokumen/`, URL dengan `?sig=`, dan request ber-header `Authorization`. Saat mengubah `sw.js`, naikkan versi `CACHE_NAME`.
- **Logout & Perangkat Bersama/Kiosk**: pastikan logout membersihkan token, state sensitif, dan cache yang relevan agar data tidak tertinggal di tablet kiosk.

## 5. Verifikasi Wajib

```powershell
# Backend security test suites (dari root repo)
backend\venv\Scripts\pytest.exe backend\test_security_audit.py backend\test_audit_vulnerability_fixes.py backend\test_burp_scan_fixes.py backend\test_geo_upload_csp_hardening.py backend\test_pentest_subtle_fixes.py
```

Jika menyentuh frontend (export, `sw.js`, auth/logout, upload):
```powershell
cd frontend
npm run typecheck
npm run lint
npm run build
```
