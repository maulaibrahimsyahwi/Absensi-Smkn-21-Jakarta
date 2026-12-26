---
description: Aturan utama proyek Sistem Absensi & Presensi SMKN 21 Jakarta (arsitektur, keamanan, dan verifikasi wajib).
---

# Sistem Absensi SMKN 21 Jakarta — Aturan Proyek

Aplikasi produksi full-stack multi-role (`siswa`, `piket`, `perpus`, `admin`) untuk presensi wajah, geofence, perpustakaan, PKL, izin/pelanggaran, dan pelaporan sekolah.

## Peta Arsitektur Ringkas

- **`frontend/`**: React 19 + TypeScript (`strict: true`) + Vite 8 + Tailwind CSS v4 (`@tailwindcss/vite`) + Framer Motion + `react-webcam` + PWA (`public/sw.js`) + IndexedDB offline queue.
- **`backend/`**: Flask + SQLAlchemy + Waitress WSGI (`THREADS=16`) + **100% PostgreSQL** (Supabase Transaction Pooler port `6543`) + OpenCV **YuNet** (deteksi) & **SFace** (rekognisi) ONNX.
- **`qa_mini_research/`**: Suite QA/RBT & skrip Playwright E2E multi-role.

## Prinsip Kerja & Guardrail Global

1. **Jangan sentuh rahasia & data produksi**:
   - Jangan baca/tulis/commit `.env`, `backend/.env`, `frontend/.env`, `backend/.vapid_dev.json`, sertifikat `*.pem`/`*.key`, atau folder `backend/backups/`.
   - Jangan jalankan query destruktif ke database produksi.
2. **Zona waktu wajib WIB (`Asia/Jakarta`, UTC+7)**:
   - Di backend selalu pakai `now_wib()` dan `today_wib()` dari `backend/config.py`.
   - Di frontend jaga konsistensi `serverTimeAnchor` pada mode offline agar kebal manipulasi jam perangkat.
3. **Database 100% PostgreSQL**:
   - SQLite dilarang keras di level aplikasi (`backend/config.py` melempar `RuntimeError`). Jangan tambahkan fallback SQLite ke kode produksi.
4. **Kepatuhan RBAC & UU PDP (No. 27/2022)**:
   - Selalu verifikasi role (`siswa`, `piket`, `perpus`, `admin`) di sisi server, bukan hanya menyembunyikan tombol di UI.
   - Data biometrik wajah, tanda tangan digital, dispensasi medis, dan surat izin adalah data sensitif: jangan log data mentah, jangan simpan permanen tanpa batas retensi, dan jangan bocorkan stack trace/error internal ke klien.
5. **Ubah secara bertahap & terukur**:
   - Banyak file halaman (`1.000–2.700+` baris) dan route (`70–83 KB`). Saat merapikan kode, pecah secara inkremental tanpa mengubah kontrak API/props secara diam-diam.

## Verifikasi Wajib Sebelum Menyatakan Selesai

- **Perubahan di `frontend/`**:
  ```powershell
  cd frontend
  npm run typecheck
  npm run lint
  ```
  Jalankan juga `npm run build` untuk perubahan struktur komponen, routing, CSS/Tailwind, atau refactor besar.
- **Perubahan di `backend/`**:
  Jalankan syntax check (`backend\venv\Scripts\python.exe -m py_compile <file>`) dan test `pytest` terkait menggunakan `backend\venv\Scripts\pytest.exe`.
- Jangan klaim selesai bila perintah verifikasi belum dijalankan atau masih ada error.

## Skill & Hook Proyek Tersedia

Gunakan skill di `.agents/skills/` saat mengerjakan domain spesifik:
- **`face-attendance-qa`**: Perubahan kamera, liveness, geofence, offline queue, kiosk/perpus/PKL scanner, atau `backend/face_utils.py` / `biometrik_routes.py`.
- **`safe-refactor`**: Pemecahan file besar React/TypeScript atau Flask route secara bertahap tanpa regresi.
- **`db-migration-backup-sync`**: Perubahan `backend/models.py`, migrasi kolom PostgreSQL (`db_migrations.py`), dan sinkronisasi backup/restore (`backup_utils.py`).
- **`smkn21-security-pdp`**: Penambahan/ubah endpoint API, RBAC, upload berkas, export Excel/PDF (`csvSafe`), Web Push, PWA `sw.js`, dan kepatuhan UU PDP.
- **`e2e-playwright-qa`**: Pengujian smoke/RBT/integrasi (`qa_mini_research/`), E2E Playwright multi-role, dan inspeksi visual/PWA lintas viewport via Chrome DevTools.

Proteksi otomatis aktif di `.agents/hooks.json` (`PreToolUse` → `.agents/hooks/safety_guard.py`) untuk memblokir akses ke `.env`/kunci/folder `backend/backups/` dan meminta konfirmasi pada perintah destruktif.
