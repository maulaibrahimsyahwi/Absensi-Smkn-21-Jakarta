---
name: e2e-playwright-qa
description: >-
  Use this skill when running end-to-end (E2E) browser verification, multi-role
  UI smoke tests, visual/responsive checks across mobile/tablet/desktop, or
  RBT/integration regression suites in sistem_absensi_smkn21 using the
  qa_mini_research Playwright pipeline and the Chrome DevTools plugin.
---

# E2E Playwright & Visual QA — SMKN 21 Jakarta

Prosedur pengujian *end-to-end* multi-role (`siswa`, `piket`, `perpus`, `admin`), pemeriksaan visual responsif, serta regresi RBT/API secara terisolasi tanpa menyentuh database produksi.

## 1. Peta Aset Pengujian (`qa_mini_research/`)

- **Isolated Pytest Suite (0% kontak ke PostgreSQL produksi, tanpa perlu `.env`)**:
  - `qa_mini_research/tests/conftest.py` — Boot Flask app nyata pada DB uji sementara terisolasi (pengecualian khusus test harness; kode produksi tetap 100% PostgreSQL).
  - `qa_mini_research/tests/test_01_smoke.py` — Smoke tests inti.
  - `qa_mini_research/tests/test_02_rbt_defects_and_regression.py` — Regresi & RBT defect tests.
  - `qa_mini_research/tests/test_03_integration_api.py` — Integrasi API lintas modul.
- **Full-Stack Playwright E2E Pipeline**:
  - `qa_mini_research/scripts/run_e2e_backend.py` — Server Flask uji terisolasi (`http://127.0.0.1:5000`).
  - `qa_mini_research/scripts/run_e2e_playwright.py` — 7 skenario multi-role (`E2E-01` s.d. `E2E-07`) pada `https://127.0.0.1:5173` (`ignore_https_errors=True`), merekam screenshot, video `.webm`, `console_errors`, `page_errors`, dan metrik JSON (`qa_mini_research/evidence/05_e2e_playwright_results.json`).
  - `qa_mini_research/scripts/run_live_e2e_orchestrator.py` — Menyalakan backend uji + Vite dev server + Playwright lalu mematikan seluruh child process secara bersih.

## 2. Alur Kerja QA Bertingkat (Dari Cepat ke Penuh)

### Tahap A — Static & API Regression (Cepat, Wajib Setelah Perubahan Kode)
```powershell
# 1. Frontend static checks
cd frontend
npm run typecheck
npm run lint
npm run build
```
```powershell
# 2. Isolated RBT, Smoke & Integration API tests (dari root repo)
$env:PYTHONPATH = "backend"
backend\venv\Scripts\pytest.exe qa_mini_research\tests\ -v
```

### Tahap B — Full-Stack Playwright E2E (Setelah Perubahan Routing, Auth, RBAC, atau UI Besar)
1. Pastikan port `5000` dan `5173` belum dipakai proses lain sebelum menjalankan orkestrator.
2. Jalankan orkestrator E2E (menggunakan Python dari `backend\venv` yang sudah memiliki Playwright):
   ```powershell
   backend\venv\Scripts\python.exe qa_mini_research\scripts\run_live_e2e_orchestrator.py
   ```
3. Periksa hasil di `qa_mini_research/evidence/05_e2e_playwright_results.json` serta log `e2e_backend.log` dan `e2e_frontend.log`:
   - Semua skenario berstatus `PASS`.
   - `console_errors` dan `page_errors` kosong (atau tidak ada error baru akibat perubahan).
   - Cek screenshot yang relevan di `qa_mini_research/evidence/screenshots/` bila mengubah layout.

> **Peringatan Penting**: Jangan jalankan `qa_mini_research/scripts/simulate_before_after_regression.py` saat working tree sedang memiliki perubahan yang belum di-commit, karena skrip tersebut menerapkan/mengembalikan patch sementara untuk simulasi *Before → After*.

### Tahap C — Inspeksi Live Interaktif dengan Chrome DevTools Plugin
Saat mendebug bug UI, layout responsif, performa halaman berat (`ManajemenPkl.tsx`, `PortalSiswa.tsx`, `AbsensiHarian.tsx`), atau PWA offline:
1. Jalankan uji terhadap server dev/uji lokal (bukan produksi) dan verifikasi pada **3 viewport utama**:
   - **Mobile Siswa**: `390x844` (cek tidak ada horizontal scroll, tombol scan & navigasi bawah nyaman dijangkau).
   - **Tablet Kiosk (Piket/Perpus)**: `1024x768` (cek framing kamera, indikator liveness, dan alur konfirmasi cepat).
   - **Desktop Admin**: `1280x800` / `1440x900` (cek tabel, filter, modal export Laporan Sudin).
2. Verifikasi tab Network & Console:
   - Nol uncaught JS exception & nol HTTP `500`.
   - Request `/api/*` dan `/static/uploads/*?sig=...` tidak ter-cache di Cache Storage Service Worker (`frontend/public/sw.js`).
   - Saat logout, token sesi dan data sensitif bersih dari storage.

## 3. Kriteria Selesai QA
- Laporkan dengan bukti konkret: jumlah test lulus/gagal (`pytest` & `05_e2e_playwright_results.json`), status `typecheck`/`lint`/`build`, temuan console/network error, dan pastikan tidak ada proses server uji yatim (port `5000`/`5173`) yang tertinggal menyala.
