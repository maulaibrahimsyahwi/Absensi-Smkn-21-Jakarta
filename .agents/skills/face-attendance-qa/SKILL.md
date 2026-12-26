---
name: face-attendance-qa
description: >-
  Use this skill whenever modifying, debugging, or reviewing camera capture,
  face detection/recognition, liveness anti-spoofing, geofencing, offline
  attendance queue, kiosk/tablet scanning, or biometric enrollment in
  sistem_absensi_smkn21 (frontend scanners and backend YuNet/SFace routes).
---

# Face Attendance & Biometric QA — SMKN 21 Jakarta

Standar kerja dan checklist verifikasi untuk setiap perubahan pada alur kamera, biometrik wajah, liveness, geofence, dan antrean offline.

## 1. Peta Titik Sentuh Biometrik (Cek Dampak Lintas Modul)

Sebelum mengedit kode shared, identifikasi semua titik yang terdampak:

- **Frontend Scanners (4 titik)**:
  1. `frontend/src/pages/AbsensiHarian.tsx` — Presensi harian mandiri & kiosk (geofence, PJJ, hari libur, offline queue, voice feedback, WakeLock, anti-proxy).
  2. `frontend/src/components/perpus/PerpusFaceScannerView.tsx` — Kunjungan perpustakaan kiosk/mandiri (disambiguasi, konfirmasi, auto-back).
  3. `frontend/src/pages/PklSiswa.tsx` — Verifikasi wajah & logbook PKL (`/api/pkl/verify_face` + GPS).
  4. `frontend/src/pages/RegistrasiSiswa.tsx` & `frontend/src/components/registrasi/FormTambahSiswa.tsx` — Enrollment wajah (`/api/register_face`, multi-sampel maks. 5 foto, `privacy_consent_at`).
- **Frontend Shared Hooks & Services**:
  - `frontend/src/hooks/useFaceScanner.ts` (`useLivenessDetector`, `useAudioFeedback`, `getOptimizedWebcamFrame`)
  - `frontend/src/hooks/useGeofence.ts`, `frontend/src/hooks/useWakeLock.ts`
  - `frontend/src/services/offlineQueue.ts`, `frontend/src/services/indexedDbQueue.ts`
  - `frontend/src/utils/voiceFeedback.ts`, `frontend/src/utils/geoUtils.ts`, `frontend/src/utils/deviceFingerprint.ts`
- **Backend Biometrik & Presensi**:
  - `backend/face_utils.py` (OpenCV YuNet + SFace, liveness glare/sharpness/blink, thread-local isolation)
  - `backend/routes/biometrik_routes.py`, `backend/routes/presensi_routes.py`, `backend/routes/pkl_routes.py`
  - `backend/tools/liveness_calibrate.py` (kalibrasi threshold di lingkungan sekolah)

## 2. Checklist Frontend (Kamera, Liveness & UX Lapangan)

1. **Lifecycle Kamera & Polling**:
   - Pastikan polling `useLivenessDetector` berhenti bersih saat unmount, stage berpindah, atau tab disembunyikan (`document.hidden`), dengan membatalkan request berjalan (`AbortController`) dan membersihkan timer.
   - Saat scan selesai/reset di mode kiosk, pastikan `resetLiveness()` membersihkan token lama agar siswa berikutnya tidak memakai token siswa sebelumnya.
   - Pastikan `useAudioFeedback()` tetap memakai singleton `AudioContext` dan `useWakeLock` tidak membocorkan lock saat halaman ditutup.
2. **Kontrak Liveness**:
   - Server adalah satu-satunya sumber kebenaran status mata, siklus kedipan, dan token liveness.
   - Pertahankan resolusi frame liveness (`LIVENESS_FRAME_WIDTH = 480`, `LIVENESS_FRAME_QUALITY = 0.8`) agar patch mata tetap terbaca stabil tanpa payload membengkak.
   - Set `allowOfflineFallback={false}` jika endpoint/mode tersebut tidak mengizinkan antrean offline di server (mis. siswa mandiri di luar Mode Darurat), agar UI tidak memberi kesan presensi berhasil padahal akan ditolak.
3. **Edge Case Lapangan Sekolah**:
   - Izin kamera/lokasi ditolak atau berada di luar poligon geofence (`SMKN21_COORDINATES`) menampilkan state & aset ilustrasi yang jelas (`permission-camera.webp`, `permission-location.webp`, `permission-outside.webp`).
   - Status khusus hari libur, PJJ aktif, dan "belum waktunya" tidak memicu scan/submit liar.
   - Antrean offline (`offlineQueue.ts`) tetap menjaga:
     - Penyimpanan bukti di IndexedDB (foto + koordinat + `device_id` + `setServerTimeAnchor`).
     - Batas retensi maks. 24 jam (UU PDP) dan chunk sync `CHUNK_SIZE = 5` (anti HTTP 413).
     - Pemberitahuan `RejectedNotice` jika ada rekaman yang ditolak server.
   - Disambiguasi siswa kembar (`is_twin` / PIN) dan peringatan proxy/titip absen tetap utuh.

## 3. Checklist Backend (YuNet/SFace, Liveness & Rush Hour)

1. **Thread Safety & Performa Jam Sibuk (05:00–06:30 WIB)**:
   - Jangan hapus `cv2.setNumThreads(1)`, `cv2.ocl.setUseOpenCL(False)`, atau isolasi `threading.local()` (`_tls`) pada `get_detector()` dan `get_recognizer()` di `backend/face_utils.py`.
   - Pertahankan proteksi DoS/OOM (`MAX_IMAGE_B64_LEN`, `MAX_PIXELS_ALLOWED`, `MAX_DIM_ALLOWED`, `MAX_DETECT_DIM`).
2. **Threshold Liveness & Anti-Spoofing**:
   - Jangan hardcode ulang ambang yang dikontrol env (`LIVENESS_GLARE_MAX`, `LIVENESS_SHARP_MIN`, `LIVENESS_SHARP_REL`, `LIVENESS_BLINK_THRESHOLD`) atau memotong validasi `verify_liveness_token` di endpoint harian, perpus, maupun PKL.
   - Periksa reset sesi kedip (`BLINK_MAX_CLOSED_TO_OPEN_S`, `BLINK_MAX_INITIAL_OPEN_AGE_S`, `BLINK_SESSION_IDLE_RESET_S`).
3. **Consent, Twin & Cache Invalidation**:
   - Hormati `privacy_consent_at` (UU PDP) saat enrollment (`/api/register_face`, maks. 5 foto).
   - Panggil `invalidate_face_cache(...)` setelah perubahan encoding wajah, grup kembar (`twin_group_id`/`is_twin`), atau dispensasi medis.
   - Gunakan `api_internal_error` dari `backend/utils/response_utils.py` (jangan bocorkan `str(e)`).

## 4. Verifikasi Wajib

Jalankan pemeriksaan sesuai sisi yang diubah:

```powershell
# Frontend
cd frontend
npm run typecheck
npm run lint
npm run build
```

```powershell
# Backend (dari root repo)
backend\venv\Scripts\python.exe -m py_compile backend\face_utils.py backend\routes\biometrik_routes.py backend\routes\presensi_routes.py backend\routes\pkl_routes.py
backend\venv\Scripts\pytest.exe backend\test_liveness_enhancements.py backend\test_offline_kiosk_tablet_remediation.py backend\test_rush_hour_optimizations.py backend\test_twin_and_push_notifications.py
```

Jika mengubah perilaku UI scanner secara signifikan dan dev server berjalan, gunakan plugin **Chrome DevTools** untuk mengecek console error, network `/detect_liveness`, serta isi IndexedDB `offlineQueue` di viewport mobile & tablet kiosk.
