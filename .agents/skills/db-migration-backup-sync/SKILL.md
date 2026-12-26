---
name: db-migration-backup-sync
description: >-
  Use this skill whenever adding, renaming, or altering database models,
  columns, indexes, or constraints in backend/models.py, or modifying
  backend/utils/db_migrations.py or backend/utils/backup_utils.py, to keep
  PostgreSQL schema migrations, JSON/ZIP backup-restore, at-rest encryption,
  and caches strictly in sync.
---

# Database Migration & Backup Sync — SMKN 21 Jakarta

Aplikasi ini memakai **100% PostgreSQL** (Supabase Transaction Mode Pooler port `6543`) dengan migrasi kolom idempoten manual (`backend/utils/db_migrations.py`) dan sistem backup/restore JSON+ZIP sendiri (`backend/utils/backup_utils.py`). Setiap perubahan skema di `backend/models.py` wajib menjaga sinkronisasi 5 titik berikut.

## Checklist 5 Titik Sinkronisasi Skema

### 1. Model SQLAlchemy (`backend/models.py`)
- Pastikan kolom tanggal/waktu memakai default `now_wib` / `today_wib` dari `backend/config.py` (jangan `datetime.utcnow`).
- Jangan tambahkan kode atau fallback SQLite (`backend/config.py` melarang SQLite dengan `RuntimeError`).
- Tandai kolom sensitif (biometrik, kunci TOTP, tanda tangan digital) agar mengikuti enkripsi at-rest (`utils/crypto_utils.py`).

### 2. Migrasi PostgreSQL Idempoten (`backend/utils/db_migrations.py`)
- Karena `db.create_all()` hanya membuat tabel baru dan **tidak** menambah kolom pada tabel eksisting, setiap kolom/index/perubahan tipe baru wajib ditambahkan ke `migrate_postgres_columns(conn)` dengan SQL PostgreSQL yang aman dijalankan berulang:
  - `ALTER TABLE <tabel> ADD COLUMN IF NOT EXISTS <kolom> <tipe> [DEFAULT ...];`
  - `CREATE INDEX IF NOT EXISTS ix_<tabel>_<kolom> ON <tabel> (<kolom>);`
  - `CREATE TABLE IF NOT EXISTS ...` untuk tabel yang butuh DDL eksplisit.
- Jika menambah kolom sensitif yang sebelumnya bisa terisi plaintext, daftarkan juga di `migrate_encrypt_sensitive_data()` dengan filter `~startswith(CIPHER_PREFIX)`.
- Pertahankan guard idempoten `_MIGRATIONS_COMPLETED` di `run_db_migrations(app, force=False)`.

### 3. Backup & Restore Topological Order (`backend/utils/backup_utils.py`)
- Setiap model baru di `backend/models.py` (saat ini 16 tabel: `users`, `master_kelas`, `siswa`, `hari_libur`, `pengaturan_jadwal`, `pengaturan_pjj`, `tempat_pkl`, `penempatan_pkl`, `logbook_pkl`, `absensi_harian`, `absensi_perpustakaan`, `pengajuan_izin`, `izin_piket`, `pelanggaran_siswa`, `push_subscriptions`, `audit_logs`) **wajib** dimasukkan ke `_get_ordered_models()` sesuai urutan ketergantungan Foreign Key (tabel induk dulu, tabel anak kemudian).
- Periksa `_serialize_model_instance()` dan `_deserialize_row()` bila menambah tipe kolom baru (mis. `DATE`, `DATETIME`, `BOOLEAN`, `INTEGER`, `FLOAT`, `JSON`).
- Saat menyentuh `restore_db_from_backup()`, pertahankan semua batas anti-Zip-Bomb & traversal:
  - `MAX_ZIP_ENTRIES = 5000`
  - `MAX_ZIP_ENTRY_BYTES = 15 MB`
  - `MAX_ZIP_TOTAL_BYTES = 100 MB`
  - `ALLOWED_RESTORE_SUBFOLDERS` (`surat`, `surat_edaran`, `signatures`, `avatars`, `pkl_logbook`) & `ALLOWED_RESTORE_EXTS`.
- Jika menambah subfolder upload baru di `backend/utils/file_storage.py` (`ALLOWED_SUBFOLDERS`), sinkronkan juga ke `ALLOWED_RESTORE_SUBFOLDERS` di `backup_utils.py` dan proteksi static upload di `backend/app.py`.

### 4. Invalidasi Cache Terkait
- Setelah operasi restore atau mutasi massal pada akun/biometrik/status siswa, pastikan `invalidate_face_cache()` dan `invalidate_account_cache()` dipanggil agar cache in-memory (`_FACE_CACHE`, `_account_cache`) tidak menyajikan data lama.

### 5. Verifikasi Wajib
Jangan jalankan perintah destruktif terhadap database produksi atau mengubah folder `backend/backups/`. Verifikasi lewat syntax check dan test lokal:

```powershell
backend\venv\Scripts\python.exe -m py_compile backend\models.py backend\utils\db_migrations.py backend\utils\backup_utils.py
backend\venv\Scripts\pytest.exe backend\test_audit_vulnerability_fixes.py backend\test_features.py
```

Pastikan juga jumlah tabel di `backend/models.py` sama dengan jumlah entri di `_get_ordered_models()` pada `backend/utils/backup_utils.py`.
