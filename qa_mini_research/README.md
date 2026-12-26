#  Otomasi Pengujian & Riset — Sistem Absensi SMKN 21 Jakarta

- **Mahasiswa**: Maula Ibrahim Syahwi (Kelas: PTIK - A)
- **Dosen Pengampu**: Bambang Prasetya Adhi, S. Pd. M. Kom.
- **Mata Kuliah**: Pengujian Perangkat Lunak (Pertemuan 7–11 — Berbasis Heutagogi)
- __Objek Sistem__: Sistem Absensi, Disiplin & Monitoring SMKN 21 Jakarta (`sistem_absensi_smkn21`)

---

## Struktur Arsip Repositori Reproducible

```text
sistem_absensi_smkn21_qa/
├── backend/                                        # Kode sumber backend bersih pasca-perbaikan (tanpa .env/venv/data sensitif)
│   ├── app.py, config.py, models.py, face_utils.py, requirements.txt, .env.example
│   ├── routes/                                     # 14 modular Flask Blueprints
│   └── utils/                                      # Middleware keamanan, geofence, audit trail, file storage, push service
└── qa_mini_research/
    ├── README.md                                   # Panduan reproduksi pengujian ini
    ├── patches/
    │   └── remediation_10_bugs.diff                # Unified diff murni berisi tepat 10 perbaikan (BUG-01..BUG-10)
    ├── tests/
    │   ├── conftest.py                             # Isolated SQLite Test Harness (0% sentuh DB produksi, jalan tanpa .env)
    │   ├── test_01_smoke.py                        # Pertemuan 7: 7 Smoke Tests
    │   ├── test_02_rbt_defects_and_regression.py   # Pertemuan 8–10: 28 RBT, Fault Localization & Regression Tests
    │   └── test_03_integration_api.py              # Pertemuan 11: 4 Cross-Module API Integration Pipelines
    ├── scripts/
    │   ├── simulate_before_after_regression.py     # Simulator 1-perintah: reproduksi 15 FAIL (Before) -> 39 PASS (After)
    │   ├── capture_bug_screenshots.py              # Pengambil tangkapan layar bukti per bug (BUG-01..BUG-10)
    │   ├── run_e2e_backend.py                      # Server Flask terisolasi (SQLite lokal) untuk E2E Browser
    │   ├── run_e2e_playwright.py                   # Pertemuan 11: 7 Skenario E2E Playwright + Video WebM + PNG
    │   ├── run_live_e2e_orchestrator.py            # Orkestrator Full-Stack (Backend + Vite Frontend + Playwright)
    │   ├── generate_rbt_excel_csv.py               # Generator Matriks RBT & Test Cases (.xlsx & .csv)
    │   ├── generate_final_pdf_report.py            # Generator Laporan Riset Mini PDF & Bug Report PDF
    │   └── package_zip_deliverable.py              # Pengemas arsip .zip siap kumpul
    ├── evidence/
    │   ├── 01_smoke_test_output.txt / .html        # Bukti Pertemuan 7 (7/7 PASS)
    │   ├── 02_baseline_before_fix_output.txt/.html # Bukti Pertemuan 9 (24/39 PASS, 15 FAIL -> 10 Bug)
    │   ├── 02_coverage_before_fix.json             # Metrik coverage baseline (pytest-cov)
    │   ├── 03_regression_after_fix_output.txt/.html# Bukti Pertemuan 10 (39/39 PASS, 100%)
    │   ├── 03_coverage_after_fix.json              # Metrik coverage pasca-perbaikan
    │   ├── 05_e2e_playwright_results.json          # Bukti Pertemuan 11 (7/7 E2E Playwright PASS)
    │   ├── screenshots/                            # 10 PNG bukti Pytest/E2E + bugs/ (10 PNG khusus BUG-01..BUG-10)
    │   └── videos/e2e_smkn21_system_test.webm      # Rekaman video utuh sesi E2E Playwright
    └── deliverables/
        ├── Laporan_Riset_Mini_Pengujian_SMKN21.pdf # Laporan Riset Mini final (8–12 halaman)
        ├── Laporan_Bug_Terstandar_SMKN21.pdf / .md # 10 Bug Report IEEE 829 + 10 screenshot per bug (BUG-01..BUG-10)
        ├── RBT_Matrix_dan_Test_Cases_SMKN21.xlsx   # Workbook 5 sheet terformat
        └── RBT_Matrix_SMKN21.csv, Test_Cases_SMKN21.csv, Bug_Reports_Summary_SMKN21.csv
```

> **Catatan Sanitasi & Batasan Reproduksi Arsip:**
>
> 1. __Sanitasi Kredensial & Privasi:__ Demi kepatuhan privasi dan keamanan kredensial, arsip ini secara sengaja __tidak menyertakan__ `backend/.env` (kredensial produksi Supabase), `backend/venv/`, `backend/backups/`, `backend/logs/`, maupun `backend/static/uploads/` (dokumen siswa nyata), serta mengganti nilai fallback _development_ `VAPID_PRIVATE_KEY` pada `backend/config.py`, `patches/remediation_10_bugs.diff`, dan `simulate_before_after_regression.py` dengan _placeholder_ teredaksi (`<REDACTED_DEV_VAPID_PRIVATE_KEY_PLACEHOLDER>`) sehingga __tidak ada kunci privat nyata__ di dalam arsip. Seluruh pengujian backend (`pytest` + simulasi regresi Before→After) tetap dapat direproduksi 100% secara lokal menggunakan _Isolated SQLite Test Harness_ di `conftest.py` tanpa perlu `.env` maupun koneksi database produksi.
> 2. __Pengecualian Bobot Model AI ONNX (`38,7 MB`):__ Berkas biner `face_recognition_sface_2021dec.onnx` tidak disertakan agar arsip tetap ringkas. Oleh karena itu, saat dijalankan dari ekstraksi ZIP, `SMK-01` tetap lulus (`PASS`) dengan status `biometric_ai: "unavailable"` (sedangkan pada lingkungan penuh dengan model ONNX lokal, statusnya `"ready"`).
> 3. __Pengecualian Folder `frontend/` (Pengujian E2E Browser):__ Folder `frontend/` (React 19 + TypeScript + `node_modules`) tidak disertakan di dalam arsip ZIP agar ukuran paket tetap ringan dan fokus pada reproduksi regresi backend (`15 failed → 39 passed`). Pengujian _End-to-End_ browser Playwright (`E2E-01` s.d. `E2E-07`, 7/7 PASS) dieksekusi pada repositori _full-stack_ lengkap dan dibuktikan melalui rekaman video (`evidence/videos/e2e_smkn21_system_test.webm`), 8 tangkapan layar UI (`evidence/screenshots/01..08`), serta log hasil terstruktur (`evidence/05_e2e_playwright_results.json`).

---

## Panduan Reproduksi Pengujian oleh Dosen / Reviewer

> Seluruh perintah reproduksi di bawah ini dijalankan dari folder root hasil ekstraksi arsip __`Repositori_Otomasi_Pengujian_SMKN21.zip`__ (`sistem_absensi_smkn21_qa/`).

### Prasyarat

- Python 3.11+ (diuji pada Python 3.13.15)
- Instalasi dependensi dari folder root hasil ekstraksi ZIP:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt pytest pytest-cov pytest-html openpyxl
```

### 1. Reproduksi Otomatis (15 Failed Sebelum Fix → 39 Passed Sesudah Fix)

Jalankan satu perintah berikut dari folder root hasil ekstraksi:

```powershell
.\.venv\Scripts\python.exe qa_mini_research\scripts\simulate_before_after_regression.py --mode full
```

Skrip ini akan otomatis:

1. Mengembalikan sementara 10 perbaikan (`BUG-01` s.d. `BUG-10`) ke kondisi baseline dan menjalankan `pytest` → **15 FAILED, 24 PASSED (61,5%)**.
2. Menerapkan kembali seluruh 10 perbaikan (identik dengan `qa_mini_research/patches/remediation_10_bugs.diff`) dan menjalankan ulang `pytest` → __39 PASSED, 0 FAILED (100,0%)__.
3. Menjamin kode berakhir dalam kondisi bersih (*after-fix*).

Untuk menjalankan salah satu fase saja:

```powershell
# Hanya kondisi sebelum perbaikan (15 failed, 24 passed)
.\.venv\Scripts\python.exe qa_mini_research\scripts\simulate_before_after_regression.py --mode before

# Hanya kondisi sesudah perbaikan (39 passed, 0 failed)
.\.venv\Scripts\python.exe qa_mini_research\scripts\simulate_before_after_regression.py --mode after
```

### 2. Menjalankan Pengujian Backend dengan Pengukuran Statement Coverage (`pytest-cov`)

```powershell
$env:PYTHONPATH="backend"
.\.venv\Scripts\python.exe -m pytest qa_mini_research\tests\ -v `
  --cov=routes.izin_routes --cov=routes.push_routes --cov=routes.pelanggaran_routes `
  --cov=routes.piket_routes --cov=routes.staf_routes --cov=routes.pjj_routes `
  --cov=utils.auth_middleware --cov=utils.helpers --cov=app
```

### 3. Melihat / Menerapkan Patch Perbaikan Murni (`git diff` Format)

Seluruh perubahan perbaikan untuk `BUG-01` hingga `BUG-10` terdokumentasi bersih dalam format *unified diff* standar di:

- `qa_mini_research/patches/remediation_10_bugs.diff`

> __Catatan `git apply` pada Windows:__ Berkas patch menggunakan akhir baris `LF` sedangkan berkas sumber Windows umumnya `CRLF`. Jika menerapkan atau mengembalikan patch secara manual dengan Git, gunakan flag `--ignore-whitespace` (misalnya `git apply -R --ignore-whitespace qa_mini_research/patches/remediation_10_bugs.diff` untuk mengembalikan ke _before-fix_, atau `git apply --ignore-whitespace ...` untuk menerapkan kembali).
