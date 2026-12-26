# Laporan Full-Stack Security Audit (Read-Only) — `sistem_absensi_smkn21`

- **Tanggal Audit**: 22 Desember 2026
- **Mode**: Static Code Audit & Architectural Security Review (Read-Only, tanpa modifikasi kode aplikasi)
- **Lingkup**: Full-Stack (16 Blueprint Flask Backend, Core Security Modules, Face/Liveness Engine, React/TS Frontend, PWA Service Worker, IndexedDB Offline Queue, Konfigurasi & Supply Chain)

---

## 1. Ringkasan Skor Risiko

| Tingkat Keparahan | Jumlah Temuan | ID Temuan |
|---|---:|---|
| **Critical** | 2 | `AUD-01`, `AUD-02` |
| **High** | 7 | `AUD-03`, `AUD-04`, `AUD-05`, `AUD-06`, `AUD-07`, `AUD-08`, `AUD-09` |
| **Medium** | 9 | `AUD-10`, `AUD-11`, `AUD-12`, `AUD-13`, `AUD-14`, `AUD-15`, `AUD-16`, `AUD-17`, `AUD-18` |
| **Low** | 5 | `AUD-19`, `AUD-20`, `AUD-21`, `AUD-22`, `AUD-23` |
| **Info** | 1 | `AUD-24` |
| **Total** | **24** | — |

### 5 Prioritas Perbaikan Paling Mendesak
1. **Validasi ketat endpoint Web Push (Anti-SSRF) & proteksi kepemilikan langganan (`AUD-01`)** — Tambahkan allowlist domain resmi layanan Web Push, blokir alamat IP privat/loopback/link-local, pasang `timeout`, dan cegah penimpaan `endpoint` milik pengguna lain.
2. **Cabut sesi & validasi `role` terhadap database saat otorisasi JWT (`AUD-02`)** — Pastikan perubahan role staf di `PUT /api/staf/<id>` menghapus `active_session_token`, dan verifikasi `user_account.role == payload["role"]` di `token_required`.
3. **Tutup akses berlebih akun `perpus` ke berkas sensitif & hapus kata sandi bawaan lemah (`AUD-04`)** — Cabut akses wildcard `perpus` di `protect_sensitive_static_files()` dan ubah seeding `petugas_perpus` agar memakai kata sandi acak kuat + `must_change_password=True`.
4. **Tegakkan validasi liveness di PKL & Perpus serta perbaiki invalidasi cache keamanan (`AUD-03`, `AUD-05`)** — Evaluasi hasil `verify_liveness_token` secara wajib di `/api/pkl/verify_face`, ubah default `PERPUS_LIVENESS_MODE` ke `"enforce"`, serta panggil `invalidate_account_cache()` dan `invalidate_face_cache()` pada setiap mutasi status/password/dispensasi medis.
5. **Hentikan caching berkas privat di Service Worker PWA & ganti `xlsx@0.18.5` (`AUD-06`, `AUD-07`)** — Kecualikan `/static/uploads/` dan URL bertanda `?sig=` dari Cache Storage, bersihkan cache/queue saat logout, dan migrasi dari `xlsx@0.18.5` (CVE-2023-30533, CVE-2024-22363).

---

## 2. Tabel Ringkas Semua Temuan

| ID | Severity | Domain | File:Line | Ringkasan Celah | Status Risiko |
|---|---|---|---|---|---|
| `AUD-01` | **Critical** | 9 (Web Push / SSRF) | `backend/routes/push_routes.py:53-89,132-180`; `backend/utils/push_service.py:21-45,72-108` | Endpoint push tidak divalidasi (SSRF outbound via `pywebpush` tanpa timeout) + penimpaan langganan milik user lain | Tinggi (Dapat dipicu akun `siswa`) |
| `AUD-02` | **Critical** | 1 & 2 (Auth / RBAC) | `backend/routes/staf_routes.py:134-153`; `backend/utils/auth_middleware.py:249-297,345-356` | Perubahan `role` staf tidak mencabut `active_session_token` & middleware tidak memeriksa kesesuaian `role` JWT dengan DB | Tinggi (Hak akses lama bertahan ≤ 24 jam) |
| `AUD-03` | **High** | 3 (Biometrik / Liveness) | `backend/routes/pkl_routes.py:554-557`; `backend/routes/presensi_routes.py:1030-1037` | `verify_face_pkl` mengabaikan nilai balik `verify_liveness_token` & membuatnya opsional; `PERPUS_LIVENESS_MODE` default `"warn"` | Tinggi (Foto statis lolos tanpa liveness) |
| `AUD-04` | **High** | 2 & 6 (RBAC / UU PDP) | `backend/app.py:209-213,301`; `backend/utils/db_migrations.py:247-255` | Role `perpus` diberi akses penuh ke `/static/uploads/{surat,signatures,avatars,pkl_logbook}` + password default lemah tanpa wajib ganti | Tinggi (Pelanggaran least-privilege & UU PDP) |
| `AUD-05` | **High** | 1 (Cache & Session) | `backend/routes/staf_routes.py:234-236,317-341`; `backend/routes/siswa_routes.py:227-360,848-920`; `backend/utils/helpers.py:778-812` | `_account_cache` (20s) dan `_FACE_CACHE` (30m) tidak diinvalidasi pada reset password staf, mutasi/alumni, dan pencabutan dispensasi medis; `reset-device` tidak mencabut sesi | Tinggi (Bypass pencabutan sesi/dispensasi) |
| `AUD-06` | **High** | 6 & 9 (PWA SW / UU PDP) | `frontend/public/sw.js:80-103`; `frontend/src/context/AuthContext.tsx:428-460`; `frontend/src/services/offlineQueue.ts:24,195-218` | Service Worker menyimpan berkas sensitif (`/static/uploads/*?sig=...`) di Cache Storage tanpa pembersihan saat logout; foto biometrik tersimpan polos di IndexedDB | Tinggi (Kebocoran data di perangkat bersama/kiosk) |
| `AUD-07` | **High** | 10 (Supply Chain) | `frontend/package.json:23`; `frontend/src/components/pkl/ModalImportPklExcel.tsx:168`; `frontend/src/utils/dapodikUtils.ts:92` | Paket `xlsx@0.18.5` memiliki CVE High aktif (CVE-2023-30533 Prototype Pollution & CVE-2024-22363 ReDoS) pada parsing unggahan `.xlsx` | Tinggi (Dependensi unmaintained & reachable) |
| `AUD-08` | **High** | 3 (Geofence / Offline Sync) | `backend/routes/presensi_routes.py:1374-1425,1515-1536,1599-1620`; `backend/utils/helpers.py:173-236,415-483` | `sync_offline` tanpa anti-fake GPS & tanpa riwayat waktu `mode_darurat` (memungkinkan backdating/penimpaan presensi); `accuracy >= 15` melewati deteksi zero-drift & shared-pin | Tinggi (Manipulasi integritas kehadiran) |
| `AUD-09` | **High** | 4 (Upload / Restore / Excel) | `backend/routes/libur_routes.py:725-795,855-868`; `backend/utils/backup_utils.py:246-274`; `backend/routes/backup_routes.py:81-89`; `backend/utils/file_storage.py:25-28`; `backend/routes/presensi_routes.py:1192-1210` | Upload PDF edaran tanpa filter konten aktif & fallback raw save; ZIP restore tanpa batas dekompresi/ekstensi & file sisa tidak dihapus; `openpyxl` tanpa `read_only`/batas ukuran/`defusedxml`; TTD tamu tanpa cek magic bytes | Sedang–Tinggi (Memerlukan akun terautentikasi/admin) |
| `AUD-10` | **Medium** | 7 (Concurrency / TOCTOU) | `backend/routes/auth_routes.py:254-318,373-453`; `backend/routes/siswa_routes.py:1017-1033`; `backend/routes/izin_routes.py:281-334` | Kondisi balap (TOCTOU) pada anti-replay `last_totp_step` (diperlebar panggilan HTTP geocode sinkron), batas 2 `is_ketua_kelas`, dan verifikasi `PengajuanIzin` | Sedang (Konkurensi 16 thread Waitress) |
| `AUD-11` | **Medium** | 1 & 3 (Auth / Twin PIN) | `backend/routes/presensi_routes.py:668-698`; `backend/routes/biometrik_routes.py:47-55`; `backend/routes/auth_routes.py:900-979`; `backend/utils/auth_security.py:6-106` | Validasi `nis_pin` kembar kiosk tanpa batas panjang minimum/percobaan & sinkronisasi `is_twin` tidak konsisten; `/api/auth/change_password` tanpa lockout/limit ketat; dict lockout tanpa thread lock | Sedang |
| `AUD-12` | **Medium** | 8 (Frontend Security) | `frontend/src/components/common/IdleLockScreen.tsx:52-91,166-175`; `frontend/src/context/AuthContext.tsx:66,375` | `IdleLockScreen` hanya proteksi `sessionStorage` per-tab sementara JWT aktif tetap ada di `localStorage` lintas tab; unlock tidak mendukung 2FA/`perpus` | Sedang (Akses fisik workstation / dampak XSS) |
| `AUD-13` | **Medium** | 7 (DoS / Audit Integrity) | `backend/routes/auth_routes.py:67-105,1430-1504`; `backend/face_utils.py:217-253` | `/api/auth/login_location` memicu HTTP keluar sinkron 1,6 dtk (starvation 16 thread Waitress) & mengubah koordinat `AuditLog`; `decode_base64_image` tidak memblokir header WebP/TIFF sebelum `imdecode` | Sedang (Dapat dipicu akun `siswa`) |
| `AUD-14` | **Medium** | 6 (Error / Info Disclosure) | `backend/app.py:342,360` & >40 handler di `backend/routes/*.py` | `/api/health` publik & >40 route mengembalikan `str(e)` mentah ke klien | Sedang (Eksposur error DB/skema) |
| `AUD-15` | **Medium** | 6 (Kripto & UU PDP) | `backend/.env`; `backend/utils/crypto_utils.py:25-27,45-58`; `backend/utils/backup_utils.py:190-202`; `backend/utils/file_storage.py:194-229` | Penggunaan ulang `SECRET_KEY == JWT_SECRET_KEY`; arsip ZIP backup menyimpan file fisik medis/TTD tanpa enkripsi; silent fallback ciphertext saat dekripsi gagal; signed URL 24 jam tak dapat dicabut | Sedang |
| `AUD-16` | **Medium** | 4 (Export / Formula Injection) | `frontend/src/components/admin/ModalExportLaporanSudin.tsx:245`; `frontend/src/utils/exportUtils.ts:36-38` | Ekspor Excel Laporan Sudin tidak memanggil `csvSafe()`; regex `csvSafe()` belum menangani spasi/newline di awal sel | Sedang |
| `AUD-17` | **Medium** | 7 & 10 (Proxy / Limiter / Env) | `backend/app.py:72-90,415-416`; `backend/config.py:92-116`; `backend/.env` | Header `X-Forwarded-Proto` dipercaya untuk HSTS meski `BEHIND_PROXY=False`; `FLASK_ENV`/`PRODUCTION` tidak aktif di `.env`; rate limiter in-memory & JWT decode limiter tanpa cek `issuer` | Sedang |
| `AUD-18` | **Medium** | 10 (Repo Hygiene & Pinning) | `backend/scripts/setup_scan_dummy_accounts.py:37-99`; `.env`; `backend/requirements.txt` | Skrip lokal berisi kredensial dummy statis hak admin/piket; root `.env` menyimpan `SUPABASE_SECRET_KEY` bersama variabel `VITE_*`; seluruh versi di `requirements.txt` tidak di-pin (`>=`) | Sedang |
| `AUD-19` | **Low** | 2 (Public Endpoints) | `backend/routes/libur_routes.py:102,807-835`; `backend/routes/presensi_routes.py:1284`; `backend/routes/realtime_routes.py:8` | Beberapa endpoint informasi (poligon geofence, jadwal, daftar/dokumen surat edaran, status PJJ, pulse) bersifat publik tanpa autentikasi | Rendah |
| `AUD-20` | **Low** | 4 (Error Handling) | `backend/routes/auth_routes.py:605-622,718-743` | Tidak memeriksa nilai balik `None` dari `save_base64_file()` pada upload TTD dan foto profil | Rendah |
| `AUD-21` | **Low** | 1 (2FA Policy) | `backend/routes/auth_routes.py:1309-1315` | `/api/auth/2fa/disable` mengizinkan penonaktifan 2FA hanya dengan kata sandi tanpa kode TOTP | Rendah |
| `AUD-22` | **Low** | 3 (Biometrik Kiosk) | `backend/routes/biometrik_routes.py:471-580`; `backend/routes/presensi_routes.py:523-532` | Token liveness pada mode kiosk terikat pada ID operator (bukan wajah siswa yang dipindai) dan berbasis kedipan pasif tanpa tantangan acak | Rendah–Sedang |
| `AUD-23` | **Low** | 8 (CORS Config) | `backend/app.py:49`; `backend/config.py:115` | `supports_credentials=True` aktif di CORS meski autentikasi menggunakan Bearer header | Rendah |
| `AUD-24` | **Info** | 4 & 5 (Backup & Scripts) | `backend/utils/backup_utils.py:72-95`; `backend/scripts/migrate_sqlite_to_postgres.py:85,130` | 5 tabel baru belum masuk backup/restore (`MasterKelas`, `TempatPKL`, `PenempatanPKL`, `LogbookPKL`, `PushSubscription`); skrip migrasi legacy memakai interpolasi identifier SQL | Informasi |

---

## 3. Detail Teknis Temuan (Critical, High, & Medium)

### AUD-01 — SSRF pada Web Push Subscription & Pengambilalihan Langganan `[Critical | CWE-918 / OWASP A10:2021]`
- **Lokasi**: `backend/routes/push_routes.py:53-89`, `backend/routes/push_routes.py:132-180`, `backend/utils/push_service.py:21-45`, `backend/utils/push_service.py:72-108`
- **Akar Masalah**: Endpoint `POST /api/push/subscribe` menerima parameter `endpoint` dari pengguna terautentikasi mana pun (termasuk `siswa`) tanpa memvalidasi skema HTTPS, domain layanan push resmi, maupun pemblokiran IP privat/loopback/link-local. Nilai `sub.endpoint` langsung diteruskan ke `pywebpush.webpush()` tanpa `timeout`, sedangkan `save_subscription()` menimpa kepemilikan `sub.user_id` dan `sub.role` jika `endpoint` sudah ada.
- **Dampak & Alur Risiko**: Pengguna dengan peran terendah dapat mendaftarkan URL jaringan internal atau host tak tepercaya sebagai push endpoint, lalu memicu permintaan HTTP POST keluar secara langsung dari server melalui `POST /api/push/test` (rate limit default 300/menit) sambil mengamati hasil respons (`sent_count`) maupun menggantung thread Waitress karena ketiadaan `timeout`. Pengguna juga dapat mengambil alih langganan milik akun lain jika mengetahui URL endpoint-nya.
- **Rekomendasi Perbaikan**:
  ```python
  ALLOWED_PUSH_SUFFIXES = (
      "fcm.googleapis.com", "updates.push.services.mozilla.com",
      "web.push.apple.com", ".notify.windows.com", ".push.apple.com",
  )
  # Validasi scheme == "https", tanpa userinfo/port non-443, host cocok allowlist,
  # serta seluruh hasil socket.getaddrinfo() berstatus is_global (bukan private/loopback/link-local).
  # Tambahkan timeout=5 pada webpush(...) dan tolak overwrite jika sub.user_id != user_id.
  ```

---

### AUD-02 — Retensi Hak Akses (Privilege Retention) Saat Perubahan Role Staf `[Critical | CWE-613 / CWE-863 / OWASP A01:2021]`
- **Lokasi**: `backend/routes/staf_routes.py:134-153`, `backend/utils/auth_middleware.py:249-297`, `backend/utils/auth_middleware.py:345-356`, `backend/app.py:209`, `backend/app.py:274`
- **Akar Masalah**: Saat Administrator mengubah `role` staf melalui `PUT /api/staf/<id>` tanpa menyertakan `password` baru, `user.active_session_token` tidak dihapus. Pada sisi verifikasi, `@token_required`, `@role_required`, `protect_sensitive_static_files`, dan `enforce_role_perpus_boundaries` hanya membaca klaim `role` dari payload JWT tanpa membandingkannya dengan kolom `user_account.role` di basis data.
- **Dampak & Alur Risiko**: Staf yang diturunkan wewenangnya (misalnya dari `admin` menjadi `piket` atau `perpus`) tetap dapat menggunakan token JWT lama yang masih aktif hingga 24 jam penuh untuk mengakses endpoint administratif serta melewati batas `enforce_role_perpus_boundaries` dan pemeriksaan `X-Device-ID`.
- **Rekomendasi Perbaikan**:
  ```python
  # 1) backend/routes/staf_routes.py (dalam update_staf):
  if user.role != old_role:
      user.active_session_token = None
  # 2) backend/utils/auth_middleware.py (dalam token_required setelah memuat User):
  if str(getattr(user_account, 'role', '')).strip().lower() != role:
      return jsonify({'status': 'error', 'error_code': 'SESSION_TERMINATED', 'message': 'Peran akun telah berubah.'}), 401
  ```

---

### AUD-03 — Bypass Liveness Server-Side pada Presensi PKL & Default Mode `"warn"` pada Perpustakaan `[High | CWE-287 / OWASP A07:2021]`
- **Lokasi**: `backend/routes/pkl_routes.py:554-557`, `backend/routes/presensi_routes.py:1000-1037`
- **Akar Masalah**: Di `verify_face_pkl()`, pemeriksaan `liveness_token` hanya dijalankan jika field tersebut diisi, dan nilai balik `(ok, msg)` dari `verify_liveness_token(...)` sama sekali tidak diperiksa. Sementara di `verify_perpus()`, variabel `PERPUS_LIVENESS_MODE` dan `PERPUS_GPS_MODE` memiliki nilai bawaan `"warn"`, yang hanya mencatat log tanpa menolak permintaan.
- **Dampak & Alur Risiko**: Pada `/api/pkl/verify_face`, permintaan tanpa `liveness_token` atau dengan token tidak sah tetap diproses ke pencocokan wajah, sehingga foto statis dapat digunakan untuk memperoleh `pkl_verify_token` dan mencatat kehadiran PKL. Pada `/api/verify_perpus`, konfigurasi bawaan tidak memblokir pemindaian tanpa bukti kedipan.
- **Rekomendasi Perbaikan**:
  ```python
  # backend/routes/pkl_routes.py (dalam verify_face_pkl):
  if not is_medical_exempt:
      ok_live, live_msg = verify_liveness_token(
          data.get('liveness_token'), siswa_id, session_token=current_u.get('session_token', '')
      )
      if not ok_live:
          return jsonify({"success": False, "message": f"Presensi PKL ditolak! {live_msg}"}), 403
  # backend/routes/presensi_routes.py: ubah default PERPUS_LIVENESS_MODE ke "enforce".
  ```

---

### AUD-04 — Hak Akses Berlebih Akun `perpus` ke Berkas Medis/TTD + Kata Sandi Default Lemah `[High | CWE-862 / CWE-798 / OWASP A01:2021]`
- **Lokasi**: `backend/app.py:209-213`, `backend/app.py:301`, `backend/utils/db_migrations.py:247-255`
- **Akar Masalah**: Middleware `protect_sensitive_static_files()` memberikan izin tanpa pembatasan kepemilikan kepada `role in ["admin", "piket", "staf", "perpus"]` untuk seluruh subfolder `/static/uploads/surat/`, `/signatures/`, `/avatars/`, dan `/pkl_logbook/`, sementara `enforce_role_perpus_boundaries()` mengizinkan prefix `/static/`. Selain itu, `seed_default_staff()` membuat akun `petugas_perpus` dengan kata sandi fallback statis lemah (`'perpus21'`) dan `must_change_password=False`.
- **Dampak & Alur Risiko**: Akun kiosk perpustakaan (yang berjalan di komputer bersama dan rentan kredensial bawaan lemah) dapat mengunduh surat keterangan dokter, surat penerimaan PKL, tanda tangan digital, foto logbook, dan foto profil seluruh siswa—bertentangan dengan prinsip *least privilege* dan perlindungan data spesifik kesehatan pada UU PDP No. 27/2022.
- **Rekomendasi Perbaikan**:
  ```python
  # 1) backend/app.py: Hapus "perpus" dari daftar akses penuh berkas sensitif:
  if role in ["admin", "piket", "staf"]:  # bukan "perpus"
  # 2) backend/utils/db_migrations.py:
  init_perpus_pass = os.environ.get('INITIAL_PERPUS_PASSWORD') or generate_initial_password(length=12)
  # Set must_change_password=True untuk akun petugas_perpus.
  ```

---

### AUD-05 — Celah Invalidasi Cache Sesi (`_account_cache`), Cache Biometrik (`_FACE_CACHE`), & Pencabutan Sesi Perangkat `[High | CWE-613 / CWE-672 / OWASP A07:2021]`
- **Lokasi**: `backend/routes/staf_routes.py:234-236,317-341`, `backend/routes/siswa_routes.py:227-244,262-360,848-866,907-920`, `backend/utils/helpers.py:778-812`, `backend/utils/auth_middleware.py:211-218,271-278`, `backend/utils/backup_utils.py:359`
- **Akar Masalah**:
  1. `reset_staf_password()` menghapus `active_session_token` tanpa memanggil `invalidate_account_cache()`, menyisakan jendela 20 detik di mana token lama tetap diterima.
  2. `reset_perpus_device()` menghapus `active_device_id` tanpa mencabut `active_session_token`; karena `auth_middleware.py:214,274` hanya memeriksa kecocokan `X-Device-ID` bila `bound_device` bernilai truthy, sesi lama justru terus berlaku tanpa ikatan perangkat.
  3. Mutasi status siswa (`update_siswa`, `update_siswa_status`, `bulk_update_siswa_status`, `luluskan_tingkat`, `naik_kelas_massal`) mengubah `status` (`Mutasi`/`Alumni`), `is_deleted`, dan `is_ketua_kelas` tanpa mencabut `active_session_token` maupun memanggil `invalidate_account_cache()`.
  4. `set_medical_exemption()` mengubah/mencabut `medical_exemption_until` tanpa memanggil `invalidate_face_cache(siswa.id)` ataupun `invalidate_account_cache()`, sehingga status dispensasi medis lama tetap tersimpan di `_FACE_CACHE["by_siswa_id"]` selama hingga **30 menit** (`ttl = 1800`).
  5. `restore_db_from_backup()` tidak memanggil `invalidate_account_cache()`.
- **Dampak & Alur Risiko**: Pencabutan akses (reset sandi staf, mutasi siswa, reset perangkat kiosk perpustakaan, restore DB) tidak berlaku seketika, dan pencabutan dispensasi medis tetap memungkinkan bypass biometrik hingga 30 menit.
- **Rekomendasi Perbaikan**:
  ```python
  # Panggil invalidate_account_cache(role, id) di semua mutasi akun/status/password/restore;
  # Cabut active_session_token = None pada reset_perpus_device & mutasi siswa;
  # Di auth_middleware.py: if role == 'perpus' and (not bound_device or bound_device != req_device_id): return 403
  # Di set_medical_exemption(): panggil invalidate_face_cache(siswa.id) dan invalidate_account_cache('siswa', siswa.id).
  ```

---

### AUD-06 — Service Worker Menyimpan Berkas Medis & TTD Privat di Cache Storage Tanpa Pembersihan Logout + Foto Biometrik Polos di IndexedDB `[High | CWE-524 / CWE-312 / OWASP A04:2021]`
- **Lokasi**: `frontend/public/sw.js:80-103`, `frontend/src/context/AuthContext.tsx:428-460`, `frontend/src/services/offlineQueue.ts:24,195-218`
- **Akar Masalah**: Service Worker menerapkan strategi *Stale-While-Revalidate* untuk seluruh request `request.destination === "image"` dan `url.pathname.startsWith("/static/")`, sehingga setiap gambar surat dokter (`/static/uploads/surat/*?sig=`), tanda tangan digital (`/signatures/`), foto profil (`/avatars/`), dan foto logbook PKL (`/pkl_logbook/`) disimpan permanen ke `CacheStorage`. Saat pengguna keluar (`AuthContext.logout()`), aplikasi tidak menghapus `CacheStorage` maupun antrean IndexedDB (`offlineQueue.ts`) yang menyimpan foto wajah mentah (Data URL JPEG) hingga 24 jam.
- **Dampak & Alur Risiko**: Pada perangkat bersama (PC Piket, Kiosk Perpustakaan, lab komputer), pengguna berikutnya dapat melihat berkas medis/TTD/avatar yang masih tersisa di Cache Storage meskipun pengguna sebelumnya telah logout dan masa berlaku `?sig=` 24 jam telah lewat, serta membaca foto wajah siswa yang tertunda di IndexedDB (risiko kepatuhan UU PDP Pasal 35).
- **Rekomendasi Perbaikan**:
  ```js
  // 1) frontend/public/sw.js: Kecualikan seluruh berkas privat sebelum blok cache image/static:
  if (url.pathname.startsWith("/static/uploads/") || url.searchParams.has("sig")) {
    return; // Network-only, jangan pernah simpan ke CacheStorage
  }
  // 2) backend/app.py: set Cache-Control: private, no-store untuk /static/uploads/*.
  // 3) frontend/src/context/AuthContext.tsx (logout): hapus cache SW sensitif & entri IndexedDB milik akun siswa yang keluar.
  ```

---

### AUD-07 — Dependensi Rentan `xlsx@0.18.5` (Prototype Pollution & ReDoS) pada Impor Excel `[High | CWE-1321 / CWE-1333 / OWASP A06:2021]`
- **Lokasi**: `frontend/package.json:23`, `frontend/src/components/pkl/ModalImportPklExcel.tsx:168`, `frontend/src/utils/dapodikUtils.ts:92`
- **Akar Masalah**: Aplikasi menggunakan paket npm `xlsx` versi `^0.18.5` (SheetJS Community Edition yang sudah tidak diperbarui di npm registry) untuk mem-parsing berkas Excel unggahan melalui `XLSX.read(...)`. Versi tersebut terdampak kerentanan High **CVE-2023-30533** (Prototype Pollution pada `<= 0.19.2`) dan **CVE-2024-22363** (ReDoS pada `<= 0.20.1`).
- **Dampak & Alur Risiko**: Berkas spreadsheet yang dimodifikasi atau berasal dari sumber eksternal (misalnya file Dapodik/PKL) yang diimpor oleh Admin berisiko memicu polusi prototipe objek JavaScript pada sesi browser Admin atau membekukan tab browser (DoS).
- **Rekomendasi Perbaikan**: Ganti paket npm `xlsx@0.18.5` dengan alternatif terawat seperti `exceljs` atau rilis resmi SheetJS yang sudah ditambal (`>= 0.20.2`), serta validasi struktur berkas dan batas ukuran sebelum parsing.

---

### AUD-08 — Celah Integritas `sync_offline` & Bypass Validasi Anti-Fake GPS `[High | CWE-345 / CWE-290 / OWASP A04:2021]`
- **Lokasi**: `backend/routes/presensi_routes.py:1374-1425,1515-1536,1599-1620`, `backend/utils/helpers.py:173-236,415-483`
- **Akar Masalah**:
  1. `sync_offline()` tidak memanggil `verify_anti_fake_gps()`, tidak memeriksa `is_mock`, `accuracy`, `gps_samples`, maupun `liveness_token`.
  2. Pengecekan `mode_darurat` pada `sync_offline` (`presensi_routes.py:1417`) memanggil `get_active_schedule(record_dt)`, namun tabel `PengaturanJadwal` hanya menyimpan satu flag boolean status saat ini (tanpa rentang waktu historis kapan mode darurat aktif). Akibatnya, selama mode darurat sedang aktif, stempel waktu `captured_at` buatan klien hingga 48 jam ke belakang tetap diterima—dan aturan konflik (`record_dt < existing.waktu` di baris 1600) menimpa waktu presensi `Terlambat` yang sudah tercatat sebelumnya.
  3. Pada `verify_anti_fake_gps()` (`helpers.py:173, 194-215`), penandaan `is_precise = acc is None or acc < 15.0` menyebabkan seluruh nilai `accuracy` antara `15` hingga `120` yang dikirim klien langsung melewati pemeriksaan zero-drift dan shared-pin; selain itu, mengosongkan `gps_samples` juga melewati pemeriksaan zero-drift.
- **Dampak & Alur Risiko**: Integritas waktu kehadiran dan lokasi geofence dapat dimanipulasi dari sisi klien, khususnya saat Mode Darurat Jaringan aktif atau melalui pengiriman parameter koordinat/akurasi buatan ke API presensi.
- **Rekomendasi Perbaikan**:
  - Simpan rentang waktu aktif `mode_darurat_mulai` & `mode_darurat_selesai` di `PengaturanJadwal` agar `record_dt` divalidasi terhadap jendela darurat historis yang sah.
  - Jangan izinkan `offline_mandiri` milik siswa menimpa rekaman presensi yang sudah ada secara langsung; simpan sebagai pengajuan peninjauan Guru Piket.
  - Jalankan `verify_anti_fake_gps()` di `sync_offline`, wajibkan `gps_samples` minimal 3 sampel untuk presensi mandiri, dan terapkan korelasi sinyal/batas anomali untuk fix akurasi kasar.

---

### AUD-09 — Celah Validasi Unggahan Dokumen, Restore Arsip ZIP, & Parsing `openpyxl` `[High | CWE-434 / CWE-409 / OWASP A04:2021]`
- **Lokasi**: `backend/routes/libur_routes.py:725-795,855-868`, `backend/utils/backup_utils.py:246-274`, `backend/routes/backup_routes.py:81-89`, `backend/utils/file_storage.py:25-28`, `backend/routes/presensi_routes.py:1192-1210`, `backend/requirements.txt`
- **Akar Masalah**:
  1. `upload_surat_edaran()` (`libur_routes.py:725-795`) tidak memeriksa tag aktif berbahaya pada PDF (`DANGEROUS_PDF_PATTERNS`), tidak membatasi dimensi piksel gambar (`MAX_IMAGE_DIMENSION`), dan melakukan fallback penyimpanan mentah (`file.save(filepath)`) jika OpenCV gagal melakukan re-encoding.
  2. `restore_db_from_backup()` (`backup_utils.py:246-274`) membaca JSON dan mengekstrak seluruh entri `static/uploads/*` dari arsip ZIP tanpa memeriksa rasio/ukuran total tak terkompresi (risiko ZIP Bomb / kehabisan RAM & disk) dan tanpa validasi ekstensi/magic-bytes berkas hasil ekstrak; selain itu `backup_routes.py:87` menyimpan berkas `uploaded_{safe_fname}` secara permanen di `BACKUP_DIR` tanpa penghapusan pasca-restore.
  3. `import_file_libur()` (`libur_routes.py:863`) memanggil `openpyxl.load_workbook(..., data_only=True)` tanpa `read_only=True`, tanpa batas ukuran ekstrak internal XLSX, dan tanpa paket `defusedxml` di `requirements.txt`.
  4. `file_storage.py:25-28` hanya menggunakan regex teks mentah pada biner PDF sehingga tidak mendeteksi nama objek PDF ter-encode heksadesimal maupun objek aktif di dalam stream terkompresi (`FlateDecode`).
  5. `submit_perpus_tamu()` (`presensi_routes.py:1192-1210`) menyimpan tanda tangan base64 langsung ke DB tanpa memeriksa magic bytes PNG/JPEG maupun re-encoding OpenCV.
- **Dampak & Alur Risiko**: Berkas arsip/spreadsheet terkompresi ekstrem dapat menyebabkan DoS (OOM/disk penuh pada server Waitress), sementara berkas PDF/gambar tanpa sanitasi berisiko menyebarkan dokumen berbahaya kepada siswa/staf yang mengunduhnya.
- **Rekomendasi Perbaikan**:
  - Terapkan batas total ukuran tak terkompresi (misalnya maks 50 MB) dan allowlist ekstensi + validasi magic bytes saat ekstraksi ZIP di `restore_db_from_backup()`, serta hapus file unggahan sementara di blok `finally`.
  - Gunakan `save_base64_file` / re-encoding wajib tanpa fallback raw-save untuk `upload_surat_edaran()` dan `submit_perpus_tamu()`, serta tambahkan pemeriksaan struktur objek PDF dan `Content-Disposition: attachment` untuk unduhan PDF.
  - Tambahkan `defusedxml` di `requirements.txt`, cek ukuran anggota ZIP sebelum parsing `.xlsx`, dan gunakan `openpyxl.load_workbook(..., read_only=True, data_only=True)`.

---

### AUD-10 — Race Condition (TOCTOU) pada Anti-Replay TOTP, Kuota Ketua Kelas, & Verifikasi Izin `[Medium | CWE-362 / OWASP A04:2021]`
- **Lokasi**: `backend/routes/auth_routes.py:254-318,373-453`, `backend/routes/siswa_routes.py:1017-1033`, `backend/routes/izin_routes.py:281-334`
- **Akar Masalah**: Di bawah Waitress 16 thread konkuren, tiga alur baca-ubah-tulis kritis dijalankan tanpa penguncian baris (`SELECT ... FOR UPDATE`) atau pembaruan kondisional atomik:
  1. Pada `login()`, `verify_totp(..., last_step=...)` dibaca sebelum panggilan jaringan sinkron `_resolve_login_location()` (timeout hingga 1,6 detik) dan baru di-commit ratusan baris kemudian—membuka jendela waktu lebar bagi dua permintaan paralel dengan kode TOTP sama untuk keduanya lolos validasi.
  2. Pada `set_ketua_kelas()`, penghitungan `existing_count >= 2` dan pembaruan `is_ketua_kelas = True` tidak atomik sehingga permintaan paralel dapat melampaui batas 2 pengurus per kelas.
  3. Pada `verifikasi_pengajuan_izin()`, pemeriksaan `status_pengajuan != "Menunggu"` dan commit tidak dikunci sehingga verifikasi paralel dapat memicu duplikasi log audit/push atau konflik status.
- **Rekomendasi Perbaikan**: Gunakan pembaruan kondisional atomik (`db.session.query(Model).filter(..., status=='Menunggu').update(...)` dan memeriksa `rowcount == 1`) atau `with_for_update()` pada transaksi singkat, serta pindahkan lookup geolokasi eksternal keluar dari transaksi validasi TOTP.

---

### AUD-11 — Kelemahan Disambiguasi PIN Kembar Kiosk, Ketiadaan Lockout `change_password`, & Thread-Safety Lockout `[Medium | CWE-287 / CWE-307 / OWASP A07:2021]`
- **Lokasi**: `backend/routes/presensi_routes.py:668-698`, `backend/routes/biometrik_routes.py:47-55`, `backend/routes/auth_routes.py:900-979`, `backend/utils/auth_security.py:6-106`
- **Akar Masalah**:
  1. Jalur fallback kembar di `verify_harian()` (`presensi_routes.py:668-698`) memeriksa `siswa.nis.endswith(nis_pin)` tanpa batas panjang minimum (1 digit saja lolos), tanpa batas percobaan, dan membeberkan `twin_group_id` serta `matched_name`. Di sisi lain, `_link_twins()` (`biometrik_routes.py:47-55`) hanya menyetel `twin_group_id` tanpa memperbarui flag `is_twin`.
  2. Endpoint `POST /api/auth/change_password` tidak memanggil `_check_account_locked` / `_record_failed_attempt` dan tidak memiliki rate limit khusus (mengikuti batas default 300/menit).
  3. Struktur global `_login_attempts` di `auth_security.py` diakses paralel oleh 16 thread Waitress tanpa `threading.Lock()`, dan ambang global `MAX_LOGIN_ATTEMPTS_GLOBAL = 10` memungkinkan penguncian akun sasaran (account lockout DoS) dari jarak jauh tanpa autentikasi.
- **Rekomendasi Perbaikan**: Wajibkan minimal 3 digit pada `nis_pin` serta satukan seluruh alur kembar ke mekanisme `_resolve_disambig` bertiket dengan batas 3 percobaan; sinkronkan `is_twin` pada `_link_twins()`/`unlink_twin()`; pasang lockout dan `limiter.limit("5 per minute")` pada `auth.change_password`; lindungi `_login_attempts` dengan `threading.Lock()`.

---

### AUD-12 — Proteksi `IdleLockScreen` Hanya Sisi Klien (`sessionStorage`) & Penyimpanan JWT di `localStorage` `[Medium | CWE-602 / CWE-922 / OWASP A01:2021]`
- **Lokasi**: `frontend/src/components/common/IdleLockScreen.tsx:52-91,166-175`, `frontend/src/context/AuthContext.tsx:66,375`, `frontend/src/services/api.ts:44`
- **Akar Masalah**: `IdleLockScreen` hanya menyimpan status kunci pada `sessionStorage` (terbatas per tab) dan menutup UI dengan overlay + atribut `inert`, sementara JWT aktif tetap utuh di `localStorage` (`smkn21_auth_token`) yang dibagikan ke seluruh tab. Membuka tab baru pada origin yang sama langsung melewati layar kunci tanpa memasukkan kata sandi. Selain itu, fungsi `handleUnlock` memanggil `POST /api/auth/login` tanpa `totp_code` maupun `device_id`, sehingga gagal membuka kunci untuk akun 2FA atau `perpus`.
- **Rekomendasi Perbaikan**: Terapkan batas waktu sesi idle di sisi server (memeriksa `last_active_at` di `token_required` atau menukar token jangka pendek + refresh cookie `HttpOnly; Secure; SameSite=Lax`), cabut sesi aktif saat layar dikunci bila diperlukan, dan gunakan `/api/auth/verify_password` (plus dukungan TOTP) untuk verifikasi buka kunci.

---

### AUD-13 — Thread Starvation DoS & Pemalsuan Lokasi Audit Log via `/api/auth/login_location` + Celah Dimensi Citra Non-PNG/JPEG `[Medium | CWE-400 / CWE-770 / OWASP A04:2021]`
- **Lokasi**: `backend/routes/auth_routes.py:67-105,1430-1504`, `backend/face_utils.py:217-253`
- **Akar Masalah**:
  1. `POST /api/auth/login_location` dapat dipanggil oleh pengguna terautentikasi mana pun hingga 300 kali/menit dengan koordinat acak; setiap cache miss memicu panggilan HTTP sinkron ke Nominatim (`timeout=1.6s`) di dalam worker thread Waitress (16 thread total), sekaligus menimpa kolom `latitude`, `longitude`, dan `lokasi` pada entri `AuditLog` (`LOGIN_SUCCESS`) dengan data klien yang belum terverifikasi.
  2. `decode_base64_image()` di `face_utils.py` memvalidasi dimensi header PNG dan JPEG sebelum `cv2.imdecode()`, tetapi format lain yang didukung OpenCV (misalnya WebP/TIFF/BMP) langsung didekode penuh ke RAM sebelum dimensi diperiksa pada baris 250.
- **Rekomendasi Perbaikan**: Batasi `auth.update_login_location` dengan `limiter.limit("5 per minute")`, jalankan reverse geocoding secara asinkron/terpisah tanpa menimpa estimasi IP asli di `AuditLog`, serta tolak byte selain header PNG/JPEG yang sah di `decode_base64_image()` sebelum memanggil `cv2.imdecode()`.

---

### AUD-14 — Kebocoran Pesan Exception Internal & Error Database Mentah `[Medium | CWE-209 / CWE-200 / OWASP A05:2021]`
- **Lokasi**: `backend/app.py:342,360` serta >40 blok `except Exception as e:` di `backend/routes/siswa_routes.py`, `pkl_routes.py`, `libur_routes.py`, `piket_routes.py`, `rekap_routes.py`, `kelas_routes.py`, `staf_routes.py`, `auth_routes.py`
- **Akar Masalah**: Endpoint publik `GET /api/health` mengembalikan `db_error = str(e)` secara langsung ketika koneksi PostgreSQL gagal, dan puluhan handler route mengembalikan `str(e)` mentah dalam respons HTTP 500/400.
- **Dampak & Alur Risiko**: Saat terjadi kegagalan koneksi atau constraint database, pesan error SQLAlchemy/driver PostgreSQL dapat membocorkan nama host pooler, struktur tabel/kolom, atau path sistem berkas server ke pihak eksternal.
- **Rekomendasi Perbaikan**: Catat detail exception hanya ke logger internal (`current_app.logger.error(..., exc_info=True)`) dan kembalikan pesan generik terstandardisasi ke klien (serta hapus field `error` dari respons publik `/api/health`).

---

### AUD-15 — Kelemahan Manajemen Kunci Kriptografi, Enkripsi Backup Parsial, & Signed URL Tak Dapat Dicabut `[Medium | CWE-321 / CWE-311 / OWASP A02:2021]`
- **Lokasi**: `backend/.env`, `backend/utils/crypto_utils.py:25-27,45-58`, `backend/utils/backup_utils.py:190-202`, `backend/utils/file_storage.py:194-229`
- **Akar Masalah**:
  1. Pada konfigurasi `backend/.env` saat ini, `SECRET_KEY` dan `JWT_SECRET_KEY` memiliki nilai yang identik; `SECRET_KEY` juga dipakai lintas fungsi (signing file URL, HMAC liveness token, dan kunci fallback `_legacy_fernet`).
  2. `crypto_utils.py:25` masih mempertahankan seed fallback statis (`"smkn21-default-secret-salt"`) untuk `_legacy_fernet`, dan `decrypt_field()` mengembalikan string ciphertext mentah `enc:v1:...` secara diam-diam saat dekripsi gagal.
  3. `create_full_archive_backup()` mengenkripsi `database_snapshot.json`, tetapi mengemas seluruh berkas fisik medis, TTD, avatar, dan logbook di `static/uploads/` dalam keadaan **tidak terenkripsi** di dalam berkas `.zip`.
  4. Tautan berkas bertanda tangan (`?sig=`) berlaku selama 24 jam penuh (`max_age=86400`) tanpa mekanisme pencabutan ketika akun logout atau dihapus.
- **Rekomendasi Perbaikan**: Gunakan kunci kriptografi terpisah dan unik untuk setiap domain (`SECRET_KEY`, `JWT_SECRET_KEY`, `DATA_ENCRYPTION_KEY`, `FILE_SIGNING_KEY`); hapus `_legacy_fernet` setelah migrasi data tuntas; enkripsi keseluruhan arsip backup penuh sebelum disimpan/diunduh; persingkat TTL signed URL (misalnya 5–15 menit) untuk berkas sensitif.

---

### AUD-16 — Celah Formula Injection pada Ekspor Excel Laporan Sudin & Sanitasi `csvSafe` `[Medium | CWE-1236 / OWASP A03:2021]`
- **Lokasi**: `frontend/src/components/admin/ModalExportLaporanSudin.tsx:245`, `frontend/src/utils/exportUtils.ts:36-38`
- **Akar Masalah**: `ModalExportLaporanSudin.tsx` meneruskan `aoaData` langsung ke `XLSX.utils.aoa_to_sheet(aoaData)` tanpa sanitasi `csvSafe()`. Selain itu, fungsi `csvSafe()` di `exportUtils.ts:36` menggunakan pola `/^([=+@\t\r]|-.)/` yang belum mencakup spasi/newline di awal string sebelum karakter formula. *(Catatan: `exportPerpusStatistik.ts:21` dan `exportUtils.ts:265,833` sudah memanggil `csvSafe()`.)*
- **Rekomendasi Perbaikan**:
  ```ts
  // exportUtils.ts:
  if (/^[\s]*([=+@\t\r\n]|-(?!\d+(\.\d+)?$))/.test(str)) return `'${str}`;
  // ModalExportLaporanSudin.tsx:
  const ws = XLSX.utils.aoa_to_sheet(aoaData.map((r) => r.map((c) => csvSafe(c))));
  ```

---

### AUD-17 — Kepercayaan Tak Bersyarat pada `X-Forwarded-Proto`, Mode Produksi `.env` Belum Aktif, & Rate Limiter In-Memory `[Medium | CWE-290 / CWE-770 / OWASP A05:2021]`
- **Lokasi**: `backend/app.py:72-90,415-416`, `backend/config.py:92-116`, `backend/.env`
- **Akar Masalah**:
  1. `set_security_headers()` mengirimkan header `Strict-Transport-Security` bila header `X-Forwarded-Proto: https` dikirim klien, meskipun `BEHIND_PROXY=False` (`ProxyFix` nonaktif).
  2. File `backend/.env` saat ini tidak menyetel `FLASK_ENV=production` atau `PRODUCTION=1`, sehingga guard keamanan wajib produksi di `config.py:95` dan `crypto_utils.py:10` (termasuk pencegahan fallback dev VAPID & pengecekan panjang kunci) tidak aktif secara bawaan.
  3. Flask-Limiter memakai `storage_uri="memory://"` (hilang saat restart, tidak berbagi state jika multi-proses), dan `get_smart_limiter_key()` mendekode JWT tanpa memeriksa `issuer='smkn21-absensi'` ataupun apakah sesi telah dicabut.
- **Rekomendasi Perbaikan**: Cek hanya `if request.is_secure:` untuk HSTS (karena `ProxyFix` otomatis menyetelnya saat `BEHIND_PROXY=True`); wajibkan `FLASK_ENV=production` pada lingkungan produksi; tambahkan `issuer='smkn21-absensi'` di `get_smart_limiter_key()`; gunakan Redis bila men-deploy lebih dari satu proses worker.

---

### AUD-18 — Kebersihan Artefak Sensitif Lokal & Dependensi Backend Tidak Di-Pin `[Medium | CWE-798 / CWE-1104 / OWASP A05:2021]`
- **Lokasi**: `backend/scripts/setup_scan_dummy_accounts.py:37-99`, `.env`, `backend/sistem_absensi.db`, `claude_chat.json`, `backend/requirements.txt:1-16`
- **Akar Masalah**: Meski `.gitignore` melindungi `.env`, `*.db`, dan `claude_chat.json` dari pelacakan Git, direktori kerja masih menyimpan: (a) skrip `backend/scripts/setup_scan_dummy_accounts.py` dengan kata sandi statis untuk akun uji `admin`/`piket`/`siswa` (`must_change_password=False`) tanpa guard non-produksi; (b) file `.env` root yang mencampur `SUPABASE_SECRET_KEY` dengan variabel `VITE_*`; (c) berkas sisa lokal `backend/sistem_absensi.db` dan `claude_chat.json`. Selain itu, seluruh 16 dependensi di `backend/requirements.txt` memakai spesifikasi terbuka (`>=`) tanpa version pinning.
- **Rekomendasi Perbaikan**: Hapus berkas artefak pengembangan dari paket rilis, tambahkan pengecekan `if _IS_PROD: raise SystemExit(...)` pada skrip dummy, pisahkan sepenuhnya rahasia backend dari berkas `.env` yang dibaca frontend, dan kunci versi pasti (`==`) pada `backend/requirements.txt`.

---

## 4. Daftar Quick-Check Low / Info

- **`AUD-19` [Low | CWE-200]** `backend/routes/libur_routes.py:102,807-835`, `presensi_routes.py:1284`, `piket_routes.py:501`, `pjj_routes.py:38`, `pelanggaran_routes.py:205`, `realtime_routes.py:8` — Endpoint publik tanpa `@token_required` memaparkan poligon geofence persisi, jadwal sekolah, status PJJ, pulse realtime, dan seluruh berkas `/static/uploads/surat_edaran/`; pastikan dokumen internal non-publik tidak diunggah ke `surat_edaran`.
- **`AUD-20` [Low | CWE-252]** `backend/routes/auth_routes.py:605-622,718-743` — `save_signature()` dan `save_foto_profil()` tidak memeriksa jika `save_base64_file()` mengembalikan `None`, sehingga unggahan gagal validasi dapat menimpa data TTD/avatar lama menjadi `None` sambil merespons `200 OK`.
- **`AUD-21` [Low | CWE-308]** `backend/routes/auth_routes.py:1309-1315` — `/api/auth/2fa/disable` mengizinkan penonaktifan 2FA hanya dengan `password` tanpa verifikasi kode TOTP aktif; disarankan mewajibkan keduanya bila TOTP aktif.
- **`AUD-22` [Low | CWE-345]** `backend/routes/biometrik_routes.py:471-580` — Pada mode Kiosk (`admin`/`piket`/`perpus`), token liveness hanya terikat ke `user_id` operator (tidak memeriksa kecocokan wajah yang berkedip terhadap foto di `/api/verify_harian`) dan menggunakan deteksi kedipan pasif tanpa tantangan acak.
- **`AUD-23` [Low | CWE-346]** `backend/app.py:49`, `backend/config.py:115` — `CORS(..., supports_credentials=True)` tidak diperlukan selama autentikasi berbasis `Authorization: Bearer` header; nonaktifkan atau kunci `CORS_ORIGINS` secara ketat di produksi.
- **`AUD-24` [Info | CWE-477]** `backend/utils/backup_utils.py:72-95`, `backend/scripts/migrate_sqlite_to_postgres.py:85,130` — `_get_ordered_models()` belum mencakup tabel `MasterKelas`, `TempatPKL`, `PenempatanPKL`, `LogbookPKL`, dan `PushSubscription` (backup/restore belum lengkap); skrip migrasi legacy SQLite memakai f-string nama tabel/database (hanya CLI internal, sebaiknya diarsipkan).

---

## 5. Cakupan Audit & Kontrol yang Terverifikasi Aman

### File & Domain yang Diperiksa (Seluruh 10 Domain)
- **Inti & Konfigurasi Backend**: `backend/app.py`, `backend/config.py`, `backend/run_production.py`, `backend/models.py`, `backend/face_utils.py`, `backend/requirements.txt`, metadata `.env` (tanpa membaca/memaparkan nilai rahasia), `.gitignore`.
- **Modul Utilitas Keamanan**: `backend/utils/auth_middleware.py`, `auth_security.py`, `crypto_utils.py`, `file_storage.py`, `passwords.py`, `totp_utils.py`, `backup_utils.py`, `push_service.py`, `audit_trail.py`, `helpers.py`, `db_migrations.py`, `realtime_bus.py`.
- **16 Blueprint Backend (Inventarisasi Penuh + Pemeriksaan Fungsi Berisiko)**: `auth_routes.py`, `staf_routes.py`, `backup_routes.py`, `siswa_routes.py`, `biometrik_routes.py`, `presensi_routes.py`, `izin_routes.py`, `piket_routes.py`, `rekap_routes.py`, `pelanggaran_routes.py`, `pjj_routes.py`, `libur_routes.py`, `realtime_routes.py`, `push_routes.py`, `pkl_routes.py`, `kelas_routes.py`, serta `backend/scripts/*`.
- **Frontend, PWA & Supply Chain**: `frontend/package.json`, `frontend/vite.config.js`, `frontend/public/sw.js`, `frontend/src/context/AuthContext.tsx`, `frontend/src/services/api.ts`, `frontend/src/services/offlineQueue.ts`, `frontend/src/components/ProtectedRoute.tsx`, `IdleLockScreen.tsx`, `OnboardingGate.tsx`, `ForcePasswordChange.tsx`, `LogoutConfirm.tsx`, `firstLoginSecret.ts`, `exportUtils.ts`, `exportPerpusStatistik.ts`, `ModalExportLaporanSudin.tsx`, serta pencarian global XSS sink (`dangerouslySetInnerHTML`, `innerHTML`, `eval`, `window.open`, `href`) di seluruh `frontend/src/`.

### Kontrol yang Sudah Terverifikasi Baik (Tidak Dilaporkan Sebagai False Positive)
- **SQL Injection pada Runtime Routes**: Seluruh query runtime di 16 blueprint menggunakan SQLAlchemy ORM terparameterisasi; tidak ditemukan f-string SQL injection pada endpoint pengguna (penggunaan `db.text` di `backup_utils.py:345` hanya memakai nama tabel hardcoded dari `_get_ordered_models()`).
- **Mass Assignment pada Restore JSON**: `_deserialize_row()` di `backup_utils.py:25-65` sudah menyaring kolom ketat terhadap `model_cls.__table__.columns`, dan ekstraksi ZIP sudah menerapkan pengecekan path kanonik `os.path.realpath()` terhadap Zip Slip.
- **Anti-Duplikasi Presensi Harian & Logbook PKL**: PostgreSQL sudah memiliki unique index `uq_absensi_harian_siswa_tanggal`, `uq_pelanggaran_terlambat_harian`, dan `uq_logbook_pkl_siswa_tanggal` dengan penanganan `IntegrityError`.
- **XSS Sink di Frontend React**: Tidak ditemukan penggunaan `dangerouslySetInnerHTML`, `innerHTML`, `eval()`, `new Function()`, atau `document.write()` di `frontend/src/`.
- **Anti-IDOR Inti pada Izin, Pelanggaran, Ketua Kelas, PJJ, & PKL Siswa**: Validasi kepemilikan `siswa_id == user_id` sudah terpasang dengan benar pada `get_single_pengajuan_izin`, `get_dokumen_surat`, `get_lampiran_izin`, `get_pelanggaran_list`, `create_pelanggaran`, `cek_siswa_nis`, `cek_siswa_pjj`, `get_kelas_kehadiran_hari_ini`, `cancel_pengajuan_pkl_siswa`, dan `verify_harian`.
- **Ekspor Perpustakaan & Rekap Umum**: `exportPerpusStatistik.ts` dan `exportUtils.ts` sudah menerapkan sanitasi `csvSafe()` pada sel spreadsheet.
- **Kepatuhan File Tidak Dibaca**: Sesuai instruksi, `frontend/node_modules/`, `backend/venv/`, `qa_mini_research/`, `backend/test_*.py`, `backend/verify_*.py`, `backend/models_weights/`, `backend/static/uploads/`, `backend/logs/`, `backend/backups/`, dan `package-lock.json` tidak dibaca.
