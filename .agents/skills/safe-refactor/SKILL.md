---
name: safe-refactor
description: >-
  Use this skill when refactoring, splitting, cleaning up, or extracting
  sub-components, custom hooks, or service/helper modules from large files in
  sistem_absensi_smkn21 (such as 1,000-2,700 line TSX pages or 35-83 KB Flask
  route blueprints) without changing external behavior or breaking existing flows.
---

# Safe Incremental Refactoring — SMKN 21 Jakarta

Prosedur refactoring bertahap agar pemecahan file besar di `frontend/` dan `backend/` berjalan aman tanpa regresi fitur, props, maupun kontrak API.

## Target File Besar yang Rawan Regresi

- **Frontend (TSX > 1.000 baris)**: `ManajemenPkl.tsx` (~2.7k), `PortalSiswa.tsx` (~1.9k), `PortalPiket.tsx` (~1.6k), `AbsensiHarian.tsx` (~1.5k), `BukuPelanggaranTab.tsx` (~1.2k), `ManajemenPiketTab.tsx` (~1.2k), `PerpusFaceScannerView.tsx` (~1.2k), `Dashboard.tsx`, `PengajuanIzin.tsx`, `CatatPelanggaran.tsx`, `PklSiswa.tsx`, `RegistrasiSiswa.tsx`.
- **Backend (Routes besar)**: `presensi_routes.py` (~83 KB), `pkl_routes.py` (~70 KB), `auth_routes.py` (~70 KB), `siswa_routes.py` (~51 KB), `libur_routes.py` (~47 KB), `rekap_routes.py` & `piket_routes.py` (~39 KB).

## Langkah Wajib

### 1. Kunci Baseline & Kontrak Sebelum Mengedit
1. Baca keseluruhan bagian yang akan di-refactor dan catat kontrak publiknya:
   - **Frontend**: props komponen, tipe yang di-export, backward-compatible re-export (contoh: `RegistrasiSiswa.tsx` me-re-export konstanta dari `constants/schoolData`), endpoint API yang dipanggil, state URL/router, dan event `useRealtimeSubscription`.
   - **Backend**: path URL blueprint, HTTP method, urutan decorator (`@bp.route`, `@limiter.limit`, `@token_required`, `@role_required`), bentuk JSON respons (`success`, `message`, `data`, field tambahan), kode status HTTP, dan pemanggilan `invalidate_account_cache` / `invalidate_face_cache` / `record_audit_log`.
2. Jalankan baseline check sebelum mengubah kode:
   - Frontend: `npm run typecheck` dan `npm run lint` di `frontend/`.
   - Backend: `backend\venv\Scripts\pytest.exe` pada test terkait.

### 2. Rencanakan Pemecahan dalam Irisan Kecil (*Atomic Slices*)
- **Aturan Emas**: Jangan mencampur **refactor struktur** dengan **perubahan perilaku bisnis atau redesign UI** dalam langkah yang sama. Selesaikan refactor bersih dulu, verifikasi hijau, baru lakukan perubahan fitur bila diminta.
- Urutan ekstraksi paling aman (dari risiko terendah ke tertinggi):
  1. **Types & constants** (mis. `types.ts` / `constants.ts` lokal modul).
  2. **Pure helpers & formatters** (fungsi murni tanpa side effect state/DB).
  3. **Leaf UI sub-components & modals** (terima data & callback lewat props eksplisit; hindari prop-drilling berlebihan).
  4. **Custom hooks / frontend services** atau **backend service modules** (logika state, fetch, validasi, query kompleks).
- Ekstrak **1–2 potongan jelas per iterasi** agar diff tetap mudah ditinjau dan mudah di-rollback bila ada masalah.

### 3. Guardrail Khusus Stack SMKN 21
- **React 19 + `oxlint`**:
  - Jangan pecah pemanggilan hook ke kondisi/loop (`react/rules-of-hooks` = error).
  - Pisahkan non-component helper/constant dari file komponen bila memicu warning `react/only-export-components`.
  - Jaga referensi stabil (`useCallback` / `useRef`) terutama untuk komponen kamera, interval, dan listener `useRealtimeSubscription`.
- **Tailwind CSS v4 & Design System**:
  - Pertahankan class utility, token `--color-smkn-*` dari `src/index.css`, dan responsivitas mobile/tablet/desktop persis seperti sebelumnya.
- **Flask + Waitress + PostgreSQL**:
  - Jangan memindah fungsi lintas modul sampai menimbulkan *circular import* antara `app.py`, `models.py`, `routes/*`, dan `utils/*`.
  - Pertahankan penggunaan `now_wib()`/`today_wib()`, `api_internal_error`, dan transaksi `db.session.commit()`/`rollback()`.

### 4. Verifikasi Setiap Selesai Irisan

**Frontend** (wajib lolos semua):
```powershell
cd frontend
npm run typecheck
npm run lint
npm run build
```

**Backend** (wajib lolos syntax check & test relevan):
```powershell
backend\venv\Scripts\python.exe -m py_compile <file_yang_diubah>
backend\venv\Scripts\pytest.exe <test_relevan>
```

### 5. Review Diff Akhir
Jalankan `git diff --stat` untuk memastikan:
- Tidak ada logika error handling, guard keamanan, atau validasi yang hilang tanpa sengaja.
- Tidak ada file tak terkait (terutama `.env`, `backend/backups/`, atau aset) yang ikut berubah.
- Laporkan secara ringkas: file baru yang diekstrak, pengurangan baris file asli, dan hasil verifikasi.
