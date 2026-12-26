# Laporan Bug Terstandar
## Sistem Absensi, Disiplin, dan Monitoring SMKN 21 Jakarta

- Mahasiswa: Maula Ibrahim Syahwi (NIM: 1512623013 / Kelas PTIK - A)
- Dosen Pengampu: Bambang Prasetya Adhi, S. Pd. M. Kom.
- Objek Sistem: Sistem Absensi, Disiplin, dan Monitoring SMKN 21 Jakarta (`sistem_absensi_smkn21`)
- Lingkungan Uji: Flask 3.1.3 (Python 3.13.15), React 19 / Vite 8, dan SQLite test harness terisolasi
- Ringkasan Temuan: 10 bug unik (1 Critical, 5 High, 4 Medium; defect density 2,62 cacat/KLOC pada 3.824 SLOC baseline)
- Bukti Baseline: `evidence/02_baseline_before_fix_output.txt`, `evidence/02_baseline_before_fix_report.html`, dan 10 screenshot di `evidence/screenshots/bugs/`

## Daftar Bug

| ID | Risk / TC | Lokasi (`file:baris`) | Judul | Severity / Priority | Status |
| :--- | :---: | :--- | :--- | :---: | :---: |
| BUG-01 | RSK-01 / TC-01 | `backend/routes/izin_routes.py:5, 329` | `NameError` pada fallback push verifikasi izin memicu HTTP 500 | Critical / P1 | Fixed & Verified |
| BUG-02 | RSK-04 / TC-12 | `backend/routes/push_routes.py:107` | Endpoint `/api/push/test` selalu mengembalikan `sent_count: 0` | High / P1 | Fixed & Verified |
| BUG-03 | RSK-04 / TC-13, TC-14 | `backend/routes/push_routes.py:26-97` | Endpoint langganan Web Push terbuka tanpa autentikasi dan kepemilikan | High / P1 | Fixed & Verified |
| BUG-04 | RSK-02 / TC-04 | `backend/utils/auth_middleware.py:230, 303` | Device binding akun perpustakaan lolos tanpa header `X-Device-ID` | High / P1 | Fixed & Verified |
| BUG-05 | RSK-05 / TC-15, TC-16 | `backend/routes/pelanggaran_routes.py:362`<br>`backend/routes/piket_routes.py:90-91` | Tanda tangan digital korup lolos pada pelanggaran dan piket | High / P2 | Fixed & Verified |
| BUG-06 | RSK-03 / TC-08 | `backend/utils/helpers.py:83-99, 159-180` | Nilai `NaN` meloloskan anti-fake GPS dan memicu crash Haversine | High / P2 | Fixed & Verified |
| BUG-07 | RSK-07 / TC-21, TC-22 | `backend/routes/pelanggaran_routes.py:328-331, 418-480` | Poin pelanggaran negatif diterima dan status final bisa diubah | Medium / P2 | Fixed & Verified |
| BUG-08 | RSK-06 / TC-18, TC-19 | `backend/routes/staf_routes.py:142-146, 184-186` | Token staf terhapus atau direset tetap aktif dari cache RAM | Medium / P2 | Fixed & Verified |
| BUG-09 | RSK-08 / TC-24, TC-25 | `backend/routes/pjj_routes.py:73-96, 111` | IDOR status PJJ siswa lain dan salah baca string `"false"` | Medium / P3 | Fixed & Verified |
| BUG-10 | RSK-09 / TC-27 | `backend/config.py:150-157` | Kunci privat VAPID tertanam di kode pada mode produksi | Medium / P3 | Fixed & Verified |

---

## Rincian Laporan Bug

### BUG-01: `NameError` pada fallback push verifikasi izin memicu HTTP 500

- **ID:** `BUG-01` (`RSK-01` / `TC-01`)
- **Judul:** `NameError` pada fallback push verifikasi izin memicu HTTP 500
- **Lokasi:** `backend/routes/izin_routes.py` baris 5 dan 329
- **Severity / Priority:** Critical / P1 (CWE-755)
- **Dampak:** Persetujuan izin siswa tetap tersimpan di database saat layanan push gagal, tetapi server mengembalikan error 500 dan audit log tidak tercatat.
- **Preconditions:** Terdapat satu pengajuan izin berstatus `"Menunggu"` milik siswa aktif pada hari kerja, akun guru piket login dengan token valid, dan fungsi `send_push_to_user` gagal saat dipanggil.
- **Steps to Reproduce:**
  1. Buat satu data `PengajuanIzin` berstatus `"Menunggu"` untuk hari kerja berikutnya.
  2. Simulasikan kegagalan runtime pada `utils.push_service.send_push_to_user`.
  3. Kirim `POST /api/pengajuan_izin/<id>/verifikasi` memakai token guru piket dengan body `{"aksi": "Disetujui", "catatan": "Semoga lekas sembuh"}`.
  4. Periksa kode status HTTP, isi respons JSON, tabel `absensi_harian`, dan tabel `audit_logs`.
- **Expected:** Server mencatat peringatan kegagalan push tanpa error fatal, menyimpan catatan `AuditLog` (`VERIFIKASI_IZIN`), lalu mengembalikan HTTP 200.
- **Actual:** Server mengembalikan HTTP 500 dengan isi `{'message': "name 'current_app' is not defined", 'success': False}`. Perubahan pada `absensi_harian` sudah terlanjur di-commit pada baris 313, sedangkan `AuditLog` gagal dibuat.
- **Penyebab:** Baris 5 pada `izin_routes.py` hanya mengimpor `Blueprint`, `request`, `jsonify`, dan `send_from_directory` tanpa `current_app`. Ketika pengiriman push gagal, blok `except` pada baris 329 memanggil `current_app.logger.warning` dan memicu `NameError`. Kesalahan tersebut keluar ke handler error utama sehingga proses berhenti sebelum `record_audit_log` dijalankan.
- **Bukti:** `evidence/screenshots/bugs/bug_01_izin_nameerror_500.png` (di bawah bug ini) dan `evidence/02_baseline_before_fix_output.txt`.
- **Status:** Fixed & Verified (lulus pada regresi `TC-01` setelah menambahkan impor `current_app` di baris 5).

![Gambar B1. Kegagalan TC-01 pada kondisi baseline yang menunjukkan HTTP 500 akibat NameError current_app.](../evidence/screenshots/bugs/bug_01_izin_nameerror_500.png)

---

### BUG-02: Endpoint `/api/push/test` selalu mengembalikan `sent_count: 0`

- **ID:** `BUG-02` (`RSK-04` / `TC-12`)
- **Judul:** Endpoint `/api/push/test` selalu mengembalikan `sent_count: 0`
- **Lokasi:** `backend/routes/push_routes.py` baris 107
- **Severity / Priority:** High / P1 (CWE-668)
- **Dampak:** Fitur uji notifikasi Web Push tidak pernah mengirim pesan ke perangkat pengguna yang sudah berlangganan.
- **Preconditions:** Akun siswa login dengan token valid dan memiliki minimal satu entri `PushSubscription` aktif di database.
- **Steps to Reproduce:**
  1. Simpan satu data `PushSubscription` untuk `siswa_1` (`user_id=1`, `role='siswa'`).
  2. Kirim `POST /api/push/test` dengan header `Authorization: Bearer <token_siswa_1>`.
  3. Periksa nilai `sent_count` dan `message` pada respons JSON.
- **Expected:** Server membaca `user_id` dari payload JWT, menemukan langganan aktif milik pengguna, dan mengembalikan `sent_count: 1`.
- **Actual:** Server selalu mengembalikan `{'message': 'Tidak ada perangkat aktif yang terdaftar untuk akun ini.', 'sent_count': 0, 'success': True}`.
- **Penyebab:** Fungsi `generate_token` di `backend/utils/auth_middleware.py` baris 116 menyimpan identitas pengguna pada kunci `'user_id'`, bukan `'id'`. Pada `push_routes.py` baris 107, `curr.get('id')` selalu menghasilkan `None`. Akibatnya `send_push_to_user` berhenti di pemeriksaan `if not user_id` dan mengembalikan 0.
- **Bukti:** `evidence/screenshots/bugs/bug_02_push_test_jwt_key.png` (di bawah bug ini) dan `evidence/02_baseline_before_fix_output.txt`.
- **Status:** Fixed & Verified (lulus pada regresi `TC-12` setelah baris 107 diubah ke `curr.get('user_id')`).

![Gambar B2. Kegagalan TC-12 pada kondisi baseline karena endpoint /api/push/test mengembalikan sent_count bernilai 0.](../evidence/screenshots/bugs/bug_02_push_test_jwt_key.png)

---

### BUG-03: Endpoint langganan Web Push terbuka tanpa autentikasi dan kepemilikan

- **ID:** `BUG-03` (`RSK-04` / `TC-13`, `TC-14`)
- **Judul:** Endpoint langganan Web Push terbuka tanpa autentikasi dan kepemilikan
- **Lokasi:** `backend/routes/push_routes.py` baris 26–97
- **Severity / Priority:** High / P1 (CWE-306, CWE-639)
- **Dampak:** Pengguna anonim atau pengguna lain dapat menghapus langganan push milik siswa lain dan melewati pemeriksaan sesi aktif.
- **Preconditions:** Terdapat satu entri `PushSubscription` milik `siswa_1` yang tersimpan di database.
- **Steps to Reproduce:**
  1. Kirim `POST /api/push/unsubscribe` tanpa header `Authorization` dengan body `{"endpoint": "<endpoint_siswa_1>"}`.
  2. Ulangi permintaan yang sama memakai token milik `siswa_2`.
  3. Kirim `POST /api/push/subscribe` tanpa header `Authorization` atau dengan token sesi lama yang sudah dicabut.
- **Expected:** Permintaan tanpa token ditolak dengan HTTP 401 pada kedua endpoint, dan penghapusan langganan milik pengguna lain ditolak dengan HTTP 403.
- **Actual:** Permintaan anonim ke `/api/push/unsubscribe` mengembalikan HTTP 200 dan menghapus langganan milik `siswa_1`. Permintaan anonim ke `/api/push/subscribe` juga mengembalikan HTTP 200 lalu menulis baris baru dengan `user_id=None`.
- **Penyebab:** Kedua route tidak dipasangi dekorator `@token_required` sehingga dapat dipanggil tanpa verifikasi sesi aktif. Selain itu, fungsi `subscribe` memanggil `jwt.decode` secara manual tanpa mencocokkan `active_session_token`, dan fungsi `unsubscribe` langsung menghapus data tanpa mengecek kepemilikan `user_id`.
- **Bukti:** `evidence/screenshots/bugs/bug_03_push_idor_unauth.png` (di bawah bug ini) dan `evidence/02_baseline_before_fix_output.txt`.
- **Status:** Fixed & Verified (lulus pada regresi `TC-13` dan `TC-14` setelah menerapkan `@token_required` dan pemeriksaan kepemilikan).

![Gambar B3. Kegagalan TC-13 dan TC-14 pada kondisi baseline karena permintaan anonim ke endpoint push mengembalikan HTTP 200.](../evidence/screenshots/bugs/bug_03_push_idor_unauth.png)

---

### BUG-04: Device binding akun perpustakaan lolos tanpa header `X-Device-ID`

- **ID:** `BUG-04` (`RSK-02` / `TC-04`)
- **Judul:** Device binding akun perpustakaan lolos tanpa header `X-Device-ID`
- **Lokasi:** `backend/utils/auth_middleware.py` baris 230 dan 303
- **Severity / Priority:** High / P1 (CWE-287)
- **Dampak:** Token akun perpustakaan yang bocor dapat dipakai dari perangkat lain cukup dengan menghapus header `X-Device-ID`.
- **Preconditions:** Akun dengan `role='perpus'` sudah login dan terikat pada `active_device_id = 'DEV-PERPUS-QA-01'`.
- **Steps to Reproduce:**
  1. Ambil JWT sah milik akun `perpus` yang sudah terikat perangkat.
  2. Kirim `GET /api/auth/verify_session` memakai header `Authorization: Bearer <token_perpus>` tanpa header `X-Device-ID`.
  3. Amati kode status HTTP pada respons server.
- **Expected:** Middleware menolak permintaan dengan HTTP 403 dan kode `DEVICE_BINDING_MISMATCH`.
- **Actual:** Permintaan lolos dengan HTTP 200 meski identitas perangkat tidak dikirim.
- **Penyebab:** Pada jalur cache hit (baris 230) dan cache miss (baris 303), middleware memakai kondisi `if bound_device and req_device_id and bound_device != req_device_id`. Saat header `X-Device-ID` tidak dikirim, `req_device_id` bernilai `None` sehingga seluruh kondisi bernilai `False`. Akibatnya pemeriksaan kesesuaian perangkat terlewati begitu saja.
- **Bukti:** `evidence/screenshots/bugs/bug_04_perpus_device_bypass.png` (di bawah bug ini) dan `evidence/02_baseline_before_fix_output.txt`.
- **Status:** Fixed & Verified (lulus pada regresi `TC-04` setelah mengubah kondisi menjadi `not req_device_id or bound_device != req_device_id`).

![Gambar B4. Kegagalan TC-04 pada kondisi baseline karena permintaan tanpa header X-Device-ID tetap lolos dengan HTTP 200.](../evidence/screenshots/bugs/bug_04_perpus_device_bypass.png)

---

### BUG-05: Tanda tangan digital korup lolos pada pelanggaran dan piket

- **ID:** `BUG-05` (`RSK-05` / `TC-15`, `TC-16`)
- **Judul:** Tanda tangan digital korup lolos pada pelanggaran dan piket
- **Lokasi:** `backend/routes/pelanggaran_routes.py` baris 362 dan `backend/routes/piket_routes.py` baris 90–91
- **Severity / Priority:** High / P2 (CWE-20)
- **Dampak:** Catatan pelanggaran dan E-Slip piket tetap tersimpan dengan kolom tanda tangan `NULL` meski input bukan gambar sah.
- **Preconditions:** Akun guru piket atau admin login dengan token valid.
- **Steps to Reproduce:**
  1. Kirim `POST /api/pelanggaran` dengan `tanda_tangan_siswa` berisi `"<script>alert('xss')</script>"`.
  2. Kirim `POST /api/piket/izin` dengan `tanda_tangan_petugas` berisi `"not-a-valid-png-data-uri"`.
  3. Periksa kode status HTTP dan nilai kolom tanda tangan di database.
- **Expected:** Kedua endpoint menolak payload tidak sah dengan HTTP 400 karena `save_base64_file` mengembalikan `None`.
- **Actual:** Fungsi `save_base64_file` mencetak peringatan keamanan lalu mengembalikan `None`, tetapi `/api/pelanggaran` tetap merespons HTTP 201 dan `/api/piket/izin` merespons HTTP 200 dengan kolom tanda tangan bernilai `NULL`.
- **Penyebab:** Kedua endpoint memang sudah memanggil `save_base64_file`, tetapi tidak memeriksa apakah nilai kembaliannya `None` sebelum menyimpan objek ke database. Pola validasi `if not saved_ttd` sebenarnya sudah ada di `izin_routes.py` baris 173, namun belum diterapkan pada modul pelanggaran dan piket.
- **Bukti:** `evidence/screenshots/bugs/bug_05_esignature_bypass.png` (di bawah bug ini) dan `evidence/02_baseline_before_fix_output.txt`.
- **Status:** Fixed & Verified (lulus pada regresi `TC-15` dan `TC-16` setelah menambahkan validasi nilai balik `save_base64_file`).

![Gambar B5. Kegagalan TC-15 dan TC-16 pada kondisi baseline karena payload tanda tangan tidak sah tetap diterima dengan HTTP 201 dan 200.](../evidence/screenshots/bugs/bug_05_esignature_bypass.png)

---

### BUG-06: Nilai `NaN` meloloskan anti-fake GPS dan memicu crash Haversine

- **ID:** `BUG-06` (`RSK-03` / `TC-08`)
- **Judul:** Nilai `NaN` meloloskan anti-fake GPS dan memicu crash Haversine
- **Lokasi:** `backend/utils/helpers.py` baris 83–99 dan 159–180
- **Severity / Priority:** High / P2 (CWE-20)
- **Dampak:** Pengiriman akurasi `NaN` melewati deteksi lokasi palsu Zero-Drift, sedangkan koordinat `NaN` memicu `ValueError` pada perhitungan jarak.
- **Preconditions:** Fungsi `verify_anti_fake_gps` dan `calculate_distance_meters` dipanggil dengan input koordinat dari klien.
- **Steps to Reproduce:**
  1. Panggil `verify_anti_fake_gps(siswa_id, -6.1585, 106.8549, accuracy="NaN", gps_samples=<3 sampel identik>)`.
  2. Panggil `verify_anti_fake_gps(siswa_id, latitude="NaN", longitude=106.8549, accuracy=10.0)` dan uji juga `latitude=float("inf")`.
  3. Amati nilai balik dan exception yang muncul.
- **Expected:** Semua nilai non-finite (`NaN`, `Inf`) atau di luar rentang bumi (`[-90, 90]` dan `[-180, 180]`) mengembalikan `(False, <pesan error>)` tanpa exception.
- **Actual:** Pada `accuracy="NaN"`, fungsi mengembalikan `(True, "Valid")` walaupun ketiga sampel GPS identik. Pada `latitude="NaN"`, fungsi `calculate_distance_meters` melempar `ValueError: cannot convert float NaN to integer` di pemanggilan `round(R * c)`.
- **Penyebab:** Konversi `float("NaN")` berjalan tanpa error di Python. Karena aturan IEEE 754 membuat semua perbandingan terhadap `NaN` bernilai `False`, pemeriksaan batas akurasi (`acc <= 0`, `acc > 120`, `acc < 15.0`) gagal menolak input sehingga lapisan Zero-Drift dan Shared-Pin terlewati. Selain itu tidak ada pengecekan `math.isfinite` sebelum perhitungan jarak.
- **Bukti:** `evidence/screenshots/bugs/bug_06_gps_nan_bypass.png` (di bawah bug ini) dan `evidence/02_baseline_before_fix_output.txt`.
- **Status:** Fixed & Verified (lulus pada regresi `TC-08` setelah menambahkan guard `math.isfinite` dan rentang koordinat geografis).

![Gambar B6. Kegagalan TC-08 pada kondisi baseline karena accuracy NaN meloloskan pemeriksaan anti-fake GPS.](../evidence/screenshots/bugs/bug_06_gps_nan_bypass.png)

---

### BUG-07: Poin pelanggaran negatif diterima dan status final bisa diubah

- **ID:** `BUG-07` (`RSK-07` / `TC-21`, `TC-22`)
- **Judul:** Poin pelanggaran negatif diterima dan status final bisa diubah
- **Lokasi:** `backend/routes/pelanggaran_routes.py` baris 328–331 dan 418–480
- **Severity / Priority:** Medium / P2 (CWE-840)
- **Dampak:** Poin negatif merusak akumulasi status surat peringatan, dan keputusan verifikasi yang sudah final dapat dibalik ulang.
- **Preconditions:** Petugas piket atau admin login dengan token valid.
- **Steps to Reproduce:**
  1. Kirim `POST /api/pelanggaran` dengan nilai `poin` sebesar `-50`, `0`, dan `500`.
  2. Setujui satu laporan mandiri siswa lewat `POST /api/pelanggaran/<id>/konfirmasi`, lalu kirim ulang permintaan yang sama dengan `aksi: "tolak"`.
- **Expected:** Poin di luar rentang `1..100` ditolak dengan HTTP 400, dan catatan yang bukan `"Menunggu Konfirmasi"` ditolak dengan HTTP 400.
- **Actual:** Input `poin=-50` diterima dengan HTTP 201, dan catatan berstatus `"Disetujui"` berhasil diubah menjadi `"Ditolak"` dengan HTTP 200.
- **Penyebab:** Fungsi pencatatan hanya melakukan `int(poin)` tanpa membatasi rentang nilai `1 <= poin <= 100`. Pada fungsi `konfirmasi_pelanggaran`, tidak ada pemeriksaan apakah `status_verifikasi` masih `"Menunggu Konfirmasi"` sebelum mengubah status.
- **Bukti:** `evidence/screenshots/bugs/bug_07_pelanggaran_poin_state.png` (di bawah bug ini) dan `evidence/02_baseline_before_fix_output.txt`.
- **Status:** Fixed & Verified (lulus pada regresi `TC-21` dan `TC-22` setelah menambahkan batas poin dan guard status).

![Gambar B7. Kegagalan TC-21 dan TC-22 pada kondisi baseline akibat poin negatif diterima dan status final berubah ulang.](../evidence/screenshots/bugs/bug_07_pelanggaran_poin_state.png)

---

### BUG-08: Token staf terhapus atau direset tetap aktif dari cache RAM

- **ID:** `BUG-08` (`RSK-06` / `TC-18`, `TC-19`)
- **Judul:** Token staf terhapus atau direset tetap aktif dari cache RAM
- **Lokasi:** `backend/routes/staf_routes.py` baris 142–146 dan 184–186
- **Severity / Priority:** Medium / P2 (CWE-613)
- **Dampak:** Akun staf yang sudah dihapus atau diganti kata sandinya oleh admin masih bisa mengakses API hingga 20 detik.
- **Preconditions:** Akun guru piket baru saja memanggil endpoint terproteksi sehingga metadata akunnya tersimpan di `_account_cache`.
- **Steps to Reproduce:**
  1. Panggil `GET /api/piket/summary_today` memakai token `qa_piket` agar cache terisi.
  2. Hapus akun lewat `DELETE /api/staf/<id>` atau ubah kata sandinya lewat `PUT /api/staf/<id>` memakai token admin.
  3. Segera panggil kembali `GET /api/piket/summary_today` dengan token `qa_piket` lama.
- **Expected:** Server langsung menolak token lama dengan HTTP 401.
- **Actual:** Server masih mengembalikan HTTP 200 baik setelah penghapusan akun maupun setelah penggantian kata sandi.
- **Penyebab:** `update_staf` dan `delete_staf` tidak memanggil `invalidate_account_cache` setelah `db.session.commit()`. Akibatnya middleware masih membaca data sesi lama dari cache RAM sampai TTL 20 detik habis.
- **Bukti:** `evidence/screenshots/bugs/bug_08_staf_cache_stale.png` (di bawah bug ini) dan `evidence/02_baseline_before_fix_output.txt`.
- **Status:** Fixed & Verified (lulus pada regresi `TC-18` dan `TC-19` setelah menambahkan pemanggilan `invalidate_account_cache`).

![Gambar B8. Kegagalan TC-18 dan TC-19 pada kondisi baseline karena token staf lama tetap diterima dari cache RAM.](../evidence/screenshots/bugs/bug_08_staf_cache_stale.png)

---

### BUG-09: IDOR status PJJ siswa lain dan salah baca string `"false"`

- **ID:** `BUG-09` (`RSK-08` / `TC-24`, `TC-25`)
- **Judul:** IDOR status PJJ siswa lain dan salah baca string `"false"`
- **Lokasi:** `backend/routes/pjj_routes.py` baris 73–96 dan 111
- **Severity / Priority:** Medium / P3 (CWE-639, CWE-843)
- **Dampak:** Siswa dapat melihat kelas siswa lain lewat parameter `siswa_id`, dan pengaturan PJJ `"false"` tersimpan aktif.
- **Preconditions:** `siswa_1` dan admin masing-masing login dengan token valid.
- **Steps to Reproduce:**
  1. Kirim `GET /api/pjj/cek_siswa?siswa_id=<id_siswa_2>` memakai token `siswa_1`.
  2. Kirim `POST /api/pjj/settings` memakai token admin dengan body `{"is_active": "false", "tipe_lingkup": "semua"}`.
- **Expected:** Permintaan lintas `siswa_id` oleh siswa ditolak dengan HTTP 403, dan string `"false"` disimpan sebagai `False`.
- **Actual:** `siswa_1` memperoleh kelas `siswa_2` (`XII AKL 2`), dan nilai `"false"` tersimpan sebagai `is_active = True`.
- **Penyebab:** `cek_siswa_pjj` tidak membatasi parameter `siswa_id` milik sendiri ketika pemanggilnya berperan `siswa`. Pada `update_pjj_settings`, konversi langsung `bool("false")` di Python selalu menghasilkan `True` karena string tidak kosong.
- **Bukti:** `evidence/screenshots/bugs/bug_09_pjj_idor_bool.png` (di bawah bug ini) dan `evidence/02_baseline_before_fix_output.txt`.
- **Status:** Fixed & Verified (lulus pada regresi `TC-24` dan `TC-25` setelah menambahkan pembatasan peran siswa dan parsing boolean string).

![Gambar B9. Kegagalan TC-24 dan TC-25 pada kondisi baseline akibat kebocoran kelas siswa lain dan kesalahan parsing string false.](../evidence/screenshots/bugs/bug_09_pjj_idor_bool.png)

---

### BUG-10: Kunci privat VAPID tertanam di kode pada mode produksi

- **ID:** `BUG-10` (`RSK-09` / `TC-27`)
- **Judul:** Kunci privat VAPID tertanam di kode pada mode produksi
- **Lokasi:** `backend/config.py` baris 150–157
- **Severity / Priority:** Medium / P3 (CWE-798)
- **Dampak:** Aplikasi dalam mode produksi tetap memuat kunci privat ECDSA bawaan kode sumber jika variabel lingkungan `VAPID_PRIVATE_KEY` kosong.
- **Preconditions:** Proses Python dijalankan dengan `FLASK_ENV=production` dan `PRODUCTION=1` tanpa variabel lingkungan `VAPID_PRIVATE_KEY`.
- **Steps to Reproduce:**
  1. Jalankan subprocess Python dengan `FLASK_ENV=production`, `PRODUCTION=1`, `SECRET_KEY`, dan `JWT_SECRET_KEY` valid, tanpa `VAPID_PRIVATE_KEY`.
  2. Impor `config` dan periksa apakah `config.VAPID_PRIVATE_KEY` memuat blok `BEGIN PRIVATE KEY`.
- **Expected:** Pada mode produksi (`_IS_PROD=True`), `VAPID_PRIVATE_KEY` tidak boleh memakai nilai bawaan dari kode sumber (harus dari environment variable atau `None`).
- **Actual:** `config.VAPID_PRIVATE_KEY` tetap memuat kunci privat tertanam sehingga tes mencetak `HARDCODED:True`.
- **Penyebab:** `config.py` belum memiliki percabangan `if _IS_PROD` untuk kunci VAPID seperti yang sudah diterapkan pada `SECRET_KEY` dan `JWT_SECRET_KEY`. Akibatnya nilai fallback pengembangan ikut aktif pada lingkungan produksi.
- **Bukti:** `evidence/screenshots/bugs/bug_10_vapid_hardcoded_prod.png` (di bawah bug ini) dan `evidence/02_baseline_before_fix_output.txt`.
- **Status:** Fixed & Verified (lulus pada regresi `TC-27` setelah memisahkan mode produksi dan mengganti nilai fallback dev di arsip dengan placeholder teredaksi).

![Gambar B10. Kegagalan TC-27 pada kondisi baseline karena kunci privat VAPID tertanam masih aktif pada mode produksi.](../evidence/screenshots/bugs/bug_10_vapid_hardcoded_prod.png)
