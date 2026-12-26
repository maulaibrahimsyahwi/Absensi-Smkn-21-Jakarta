---
description: Aturan khusus frontend React 19, TypeScript, Tailwind CSS v4, PWA, dan konsistensi UI SMKN 21 Jakarta.
---

# Frontend Rules (`frontend/`)

## Stack & Konvensi

- **Framework**: React 19.2, TypeScript 7 (`strict: true`, `noEmit: true`), Vite 8.3, React Router 7.
- **Styling**: **Tailwind CSS v4** via `@tailwindcss/vite` dengan design tokens di `src/index.css` (`@import "tailwindcss";` + `@theme`). **Tidak menggunakan Shadcn UI** atau `tailwind.config.js` v3.
- **Linter**: `oxlint` (`.oxlintrc.json`: `react/rules-of-hooks: error`, `react/only-export-components: warn`).

## Konsistensi Design System SMKN 21

1. **Pertahankan identitas visual eksisting**:
   - Gunakan token di `src/index.css`: `--color-smkn-primary` (`#2563eb`), `--color-smkn-primary-hover` (`#1d4ed8`), `--color-smkn-canvas` (`#f4f7fc`), `--color-smkn-surface` (`#ffffff`), `--color-smkn-border` (`#e2e8f0`), background `#f3f7ff`, dan tipografi `Plus Jakarta Sans`.
   - Jangan mengubah tema warna global, mengganti font utama, atau membuang aset ilustrasi lokal (`.webp`/`.png`/`.webm` di `src/assets/` dan duotone icon di `src/components/ui/ThemeIcons.tsx`) kecuali diminta eksplisit.
2. **Tiga target layar utama**:
   - **HP Siswa (portrait mobile)**: tombol utama mudah dijangkau ibu jari, bebas horizontal overflow (`overflow-x: clip`), feedback suara/status jelas.
   - **Tablet Kiosk (Piket & Perpustakaan)**: alur scan cepat berulang untuk antrean siswa, dukungan `useWakeLock`, countdown & auto-reset aman.
   - **Desktop Admin/Dashboard**: tabel, filter, modal, dan export Laporan Sudin (PDF/Excel) tetap rapi dan responsif.

## Guardrail Kamera, Offline & Keamanan Frontend

- **4 Titik Scanner Wajah**: `src/pages/AbsensiHarian.tsx`, `src/components/perpus/PerpusFaceScannerView.tsx`, `src/pages/PklSiswa.tsx`, dan `src/pages/RegistrasiSiswa.tsx` (`FormTambahSiswa.tsx`). Bila mengubah perilaku shared hook (`src/hooks/useFaceScanner.ts`, `useGeofence.ts`, `offlineQueue.ts`), periksa dampaknya ke semua titik pemakai.
- **Server adalah sumber kebenaran liveness**: Jangan mem-bypass token liveness di sisi klien; set `allowOfflineFallback={false}` pada alur yang tidak menerima antrean offline di server.
- **Offline Queue & Privasi (UU PDP)**: Antrean foto bukti memakai IndexedDB (`src/services/offlineQueue.ts` + `indexedDbQueue.ts`) dengan retensi maksimal 24 jam, batch chunk `CHUNK_SIZE = 5`, dan `setServerTimeAnchor`. Pastikan sesi logout membersihkan data sensitif dan Service Worker (`public/sw.js`) tidak men-cache URL privat `/static/uploads/*` bertanda `?sig=`.
- **Export Excel/CSV**: Selalu sanitasi sel teks dari Formula Injection (`csvSafe` di `src/utils/exportUtils.ts`) pada ekspor Excel/CSV termasuk Laporan Sudin dan Statistik Perpus.
- **AudioContext**: Gunakan `useAudioFeedback()` dari `src/hooks/useFaceScanner.ts` (shared singleton `AudioContext`), jangan buat `new AudioContext()` lepas di dalam handler berulang.

## Perintah Verifikasi Frontend

```powershell
cd frontend
npm run typecheck
npm run lint
npm run build
```
