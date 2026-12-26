"""
Modul Inisialisasi & Migrasi Skema Basis Data PostgreSQL SMKN 21 Jakarta.
Menangani pembuatan tabel otomatis, migrasi kolom dinamis berstandar PostgreSQL,
akun staf default, serta sinkronisasi data awal.
"""

from werkzeug.security import generate_password_hash
from models import db, User


def migrate_postgres_columns(conn):
    """Menambahkan kolom baru secara dinamis untuk basis data PostgreSQL jika belum ada."""
    pg_commands = [
        # Siswa
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'Aktif';",
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS password VARCHAR(255);",
        "ALTER TABLE siswa ALTER COLUMN password TYPE VARCHAR(255);",
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS tanda_tangan TEXT;",
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS foto_profil TEXT;",
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS tanggal_lulus TIMESTAMP;",
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS jenis_kelamin VARCHAR(20) DEFAULT 'Laki-laki';",
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS active_session_token VARCHAR(128);",
        "ALTER TABLE siswa ALTER COLUMN active_session_token TYPE VARCHAR(128);",
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN DEFAULT FALSE;",
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS nisn VARCHAR(20);",
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT FALSE;",
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS medical_exemption_until DATE;",
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS medical_exemption_alasan VARCHAR(255);",
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS last_totp_step BIGINT;",
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS privacy_consent_at TIMESTAMP;",
        "ALTER TABLE siswa ALTER COLUMN two_factor_secret TYPE TEXT;",
        # Twin grouping & Ketua Kelas
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS twin_group_id VARCHAR(50);",
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS is_twin BOOLEAN DEFAULT FALSE;",
        "CREATE INDEX IF NOT EXISTS ix_siswa_twin_group_id ON siswa (twin_group_id);",
        "ALTER TABLE siswa ADD COLUMN IF NOT EXISTS is_ketua_kelas BOOLEAN DEFAULT FALSE;",
        "CREATE INDEX IF NOT EXISTS ix_siswa_is_ketua_kelas ON siswa (is_ketua_kelas);",
        # Push Subscriptions for PWA Web Push
        """CREATE TABLE IF NOT EXISTS push_subscriptions (
            id SERIAL PRIMARY KEY,
            user_id INTEGER,
            role VARCHAR(20) NOT NULL DEFAULT 'siswa',
            endpoint TEXT NOT NULL UNIQUE,
            p256dh VARCHAR(255) NOT NULL,
            auth VARCHAR(255) NOT NULL,
            user_agent VARCHAR(255),
            created_at TIMESTAMP NOT NULL,
            updated_at TIMESTAMP
        );""",
        "CREATE INDEX IF NOT EXISTS ix_push_subscriptions_user_id ON push_subscriptions (user_id);",
        # Users
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS jenis_kelamin VARCHAR(20) DEFAULT 'Laki-laki';",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS foto_profil TEXT;",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS active_session_token VARCHAR(128);",
        "ALTER TABLE users ALTER COLUMN active_session_token TYPE VARCHAR(128);",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_device VARCHAR(64);",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS active_device_id VARCHAR(128) DEFAULT NULL;",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMP DEFAULT NULL;",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN DEFAULT FALSE;",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS last_totp_step BIGINT;",
        "ALTER TABLE users ALTER COLUMN two_factor_secret TYPE TEXT;",
        # Izin Piket
        "ALTER TABLE izin_piket ADD COLUMN IF NOT EXISTS kelas VARCHAR(50);",
        "ALTER TABLE izin_piket ADD COLUMN IF NOT EXISTS tanda_tangan_petugas TEXT;",
        "ALTER TABLE izin_piket ADD COLUMN IF NOT EXISTS tanda_tangan_siswa TEXT;",
        # Pengajuan Izin
        "ALTER TABLE pengajuan_izin ADD COLUMN IF NOT EXISTS kelas VARCHAR(50);",
        "ALTER TABLE pengajuan_izin ADD COLUMN IF NOT EXISTS tanda_tangan_siswa TEXT;",
        # Pelanggaran Siswa
        "ALTER TABLE pelanggaran_siswa ADD COLUMN IF NOT EXISTS status_verifikasi VARCHAR(30) DEFAULT 'Disetujui';",
        "ALTER TABLE pelanggaran_siswa ADD COLUMN IF NOT EXISTS kategori VARCHAR(20) DEFAULT 'Pelanggaran';",
        "ALTER TABLE pelanggaran_siswa ADD COLUMN IF NOT EXISTS tahun_ajaran VARCHAR(20) DEFAULT '2026/2027';",
        "ALTER TABLE pelanggaran_siswa ADD COLUMN IF NOT EXISTS semester VARCHAR(10) DEFAULT 'Ganjil';",
        # Absensi Harian
        "ALTER TABLE absensi_harian ALTER COLUMN status TYPE VARCHAR(60);",
        "ALTER TABLE absensi_harian ADD COLUMN IF NOT EXISTS kelas VARCHAR(50);",
        "ALTER TABLE absensi_harian ADD COLUMN IF NOT EXISTS device_id VARCHAR(64);",
        "ALTER TABLE absensi_harian ADD COLUMN IF NOT EXISTS is_flagged_proxy BOOLEAN DEFAULT FALSE;",
        "ALTER TABLE absensi_harian ADD COLUMN IF NOT EXISTS proxy_note VARCHAR(255);",
        "ALTER TABLE absensi_harian ADD COLUMN IF NOT EXISTS tahun_ajaran VARCHAR(20) DEFAULT '2026/2027';",
        "ALTER TABLE absensi_harian ADD COLUMN IF NOT EXISTS semester VARCHAR(10) DEFAULT 'Ganjil';",
        "ALTER TABLE absensi_harian ADD COLUMN IF NOT EXISTS latitude FLOAT;",
        "ALTER TABLE absensi_harian ADD COLUMN IF NOT EXISTS longitude FLOAT;",
        "ALTER TABLE absensi_harian ADD COLUMN IF NOT EXISTS sumber VARCHAR(20) DEFAULT 'online';",
        # Absensi Perpustakaan (Anggota Sekolah & Tamu Sekolah)
        "ALTER TABLE absensi_perpustakaan ADD COLUMN IF NOT EXISTS kelas VARCHAR(50);",
        "ALTER TABLE absensi_perpustakaan ALTER COLUMN siswa_id DROP NOT NULL;",
        "ALTER TABLE absensi_perpustakaan ALTER COLUMN keperluan TYPE VARCHAR(200);",
        "ALTER TABLE absensi_perpustakaan ADD COLUMN IF NOT EXISTS tipe_pengunjung VARCHAR(20) NOT NULL DEFAULT 'anggota';",
        "ALTER TABLE absensi_perpustakaan ADD COLUMN IF NOT EXISTS nama_tamu VARCHAR(120);",
        "ALTER TABLE absensi_perpustakaan ADD COLUMN IF NOT EXISTS status_instansi VARCHAR(150);",
        "ALTER TABLE absensi_perpustakaan ADD COLUMN IF NOT EXISTS kontak_tamu VARCHAR(60);",
        "ALTER TABLE absensi_perpustakaan ADD COLUMN IF NOT EXISTS tanda_tangan_tamu TEXT;",
        "CREATE INDEX IF NOT EXISTS ix_absensi_perpustakaan_tipe ON absensi_perpustakaan (tipe_pengunjung);",
        # Pengaturan Jadwal
        "ALTER TABLE pengaturan_jadwal ADD COLUMN IF NOT EXISTS tahun_ajaran VARCHAR(20) DEFAULT '2026/2027';",
        "ALTER TABLE pengaturan_jadwal ADD COLUMN IF NOT EXISTS semester VARCHAR(10) DEFAULT 'Ganjil';",
        # Backfill snapshot kelas jika masih NULL
        "UPDATE absensi_harian ah SET kelas = s.kelas FROM siswa s WHERE ah.siswa_id = s.id AND (ah.kelas IS NULL OR ah.kelas = '');",
        "UPDATE absensi_perpustakaan ap SET kelas = s.kelas FROM siswa s WHERE ap.siswa_id = s.id AND (ap.kelas IS NULL OR ap.kelas = '');",
        "UPDATE pengajuan_izin pi SET kelas = s.kelas FROM siswa s WHERE pi.siswa_id = s.id AND (pi.kelas IS NULL OR pi.kelas = '');",
        "UPDATE izin_piket ip SET kelas = s.kelas FROM siswa s WHERE ip.siswa_id = s.id AND (ip.kelas IS NULL OR ip.kelas = '');",
        # Anti-Duplikasi Presensi: Hapus duplikat harian lama lalu pasang Unique Index
        "DELETE FROM absensi_harian a USING absensi_harian b WHERE a.id > b.id AND a.siswa_id = b.siswa_id AND CAST(a.waktu AS DATE) = CAST(b.waktu AS DATE);",
        "CREATE UNIQUE INDEX IF NOT EXISTS uq_absensi_harian_siswa_tanggal ON absensi_harian (siswa_id, (CAST(waktu AS DATE)));",
        # Optimasi Indeks Komposit & Parsial Rush Hour (1.000+ Siswa Konkuren):
        # 1. Cek cepat 'sudah_absen' & filter riwayat per siswa (Index-Only Scan)
        "CREATE INDEX IF NOT EXISTS idx_absensi_harian_siswa_waktu ON absensi_harian (siswa_id, waktu DESC);",
        # 2. Deteksi cepat 1 HP bergantian / titip absen (10 menit terakhir)
        "CREATE INDEX IF NOT EXISTS idx_absensi_harian_device_waktu ON absensi_harian (device_id, waktu DESC) WHERE device_id IS NOT NULL;",
        # 3. Agregasi cepat dashboard rekapitulasi semester
        "CREATE INDEX IF NOT EXISTS idx_absensi_harian_periode_siswa ON absensi_harian (tahun_ajaran, semester, siswa_id, status);",
        # 4. Partial index pemuatan instan siswa aktif berbiometrik untuk _FACE_CACHE
        "CREATE INDEX IF NOT EXISTS idx_siswa_aktif_biometrik ON siswa (id) WHERE (is_deleted = FALSE OR is_deleted IS NULL) AND (status = 'Aktif' OR status IS NULL) AND face_encoding IS NOT NULL;",
        # 5. Cek anti-duplikasi catatan keterlambatan presensi
        "CREATE INDEX IF NOT EXISTS idx_pelanggaran_siswa_jenis_waktu ON pelanggaran_siswa (siswa_id, jenis_pelanggaran, tanggal_waktu DESC);",
        # 6. Anti-Duplikasi Keterlambatan: Hapus duplikat harian lama lalu pasang Unique Index parsial
        "DELETE FROM pelanggaran_siswa a USING pelanggaran_siswa b WHERE a.id > b.id AND a.siswa_id = b.siswa_id AND a.jenis_pelanggaran = 'Terlambat masuk sekolah' AND b.jenis_pelanggaran = 'Terlambat masuk sekolah' AND CAST(a.tanggal_waktu AS DATE) = CAST(b.tanggal_waktu AS DATE);",
        "CREATE UNIQUE INDEX IF NOT EXISTS uq_pelanggaran_terlambat_harian ON pelanggaran_siswa (siswa_id, (CAST(tanggal_waktu AS DATE))) WHERE jenis_pelanggaran = 'Terlambat masuk sekolah';",
        # 7. Modul PKL Kelas XII (Master DUDI, Penempatan Lintas Angkatan, Logbook Harian)
        """CREATE TABLE IF NOT EXISTS tempat_pkl (
            id SERIAL PRIMARY KEY,
            nama_perusahaan VARCHAR(150) NOT NULL,
            bidang_usaha VARCHAR(120),
            jurusan_terkait VARCHAR(100),
            alamat TEXT,
            kota VARCHAR(80),
            kontak_pic VARCHAR(120),
            catatan TEXT,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_by VARCHAR(100),
            created_at TIMESTAMP,
            updated_at TIMESTAMP
        );""",
        """CREATE TABLE IF NOT EXISTS penempatan_pkl (
            id SERIAL PRIMARY KEY,
            siswa_id INTEGER NOT NULL REFERENCES siswa(id),
            tempat_pkl_id INTEGER NOT NULL REFERENCES tempat_pkl(id),
            tahun_ajaran VARCHAR(20) NOT NULL DEFAULT '2026/2027',
            kelas_saat_pkl VARCHAR(50),
            tanggal_mulai DATE NOT NULL,
            tanggal_selesai DATE NOT NULL,
            pembimbing_sekolah VARCHAR(120),
            pembimbing_dudi VARCHAR(120),
            status VARCHAR(20) NOT NULL DEFAULT 'Aktif',
            catatan TEXT,
            created_by VARCHAR(100),
            created_at TIMESTAMP,
            updated_at TIMESTAMP
        );""",
        """CREATE TABLE IF NOT EXISTS logbook_pkl (
            id SERIAL PRIMARY KEY,
            penempatan_id INTEGER NOT NULL REFERENCES penempatan_pkl(id),
            siswa_id INTEGER NOT NULL REFERENCES siswa(id),
            tanggal DATE NOT NULL,
            waktu_absen TIMESTAMP NOT NULL,
            status_kehadiran VARCHAR(40) NOT NULL DEFAULT 'Tepat Waktu (PKL)',
            latitude FLOAT,
            longitude FLOAT,
            accuracy FLOAT,
            kegiatan TEXT NOT NULL,
            kendala TEXT,
            foto_kegiatan TEXT,
            catatan_pembimbing TEXT,
            created_at TIMESTAMP,
            updated_at TIMESTAMP
        );""",
        "CREATE INDEX IF NOT EXISTS ix_penempatan_pkl_siswa_status ON penempatan_pkl (siswa_id, status);",
        "CREATE INDEX IF NOT EXISTS ix_penempatan_pkl_tempat ON penempatan_pkl (tempat_pkl_id, tahun_ajaran);",
        "ALTER TABLE penempatan_pkl ADD COLUMN IF NOT EXISTS surat_penerimaan TEXT;",
        "ALTER TABLE penempatan_pkl ADD COLUMN IF NOT EXISTS alasan_penolakan TEXT;",
        "ALTER TABLE penempatan_pkl ADD COLUMN IF NOT EXISTS disetujui_oleh VARCHAR(100);",
        "ALTER TABLE pengaturan_jadwal ADD COLUMN IF NOT EXISTS pendaftaran_pkl_dibuka BOOLEAN NOT NULL DEFAULT FALSE;",
        "ALTER TABLE pengaturan_jadwal ADD COLUMN IF NOT EXISTS mode_darurat_activated_at TIMESTAMP;",
        "ALTER TABLE pengaturan_jadwal ADD COLUMN IF NOT EXISTS mode_darurat_deactivated_at TIMESTAMP;",
        "CREATE UNIQUE INDEX IF NOT EXISTS uq_logbook_pkl_siswa_tanggal ON logbook_pkl (siswa_id, tanggal);",
        "CREATE INDEX IF NOT EXISTS ix_logbook_pkl_tanggal ON logbook_pkl (tanggal DESC);",
        """CREATE TABLE IF NOT EXISTS master_kelas (
            id SERIAL PRIMARY KEY,
            nama VARCHAR(50) NOT NULL UNIQUE,
            tingkat VARCHAR(10) NOT NULL,
            jurusan VARCHAR(30) NOT NULL,
            nama_jurusan VARCHAR(120),
            urutan INTEGER NOT NULL DEFAULT 0,
            created_at TIMESTAMP
        );""",
        "CREATE INDEX IF NOT EXISTS ix_master_kelas_jurusan_tingkat ON master_kelas (jurusan, tingkat);",
        # Audit Logs: Kolom lokasi & koordinat GPS untuk Riwayat Login + Google Maps
        "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS latitude FLOAT;",
        "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS longitude FLOAT;",
        "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS lokasi VARCHAR(180);",
        # 8. Keamanan Supabase Security Advisor: Aktifkan RLS pada seluruh tabel baru agar tertutup dari akses anon publik PostgREST
        "ALTER TABLE IF EXISTS public.push_subscriptions ENABLE ROW LEVEL SECURITY;",
        "ALTER TABLE IF EXISTS public.master_kelas ENABLE ROW LEVEL SECURITY;",
        "ALTER TABLE IF EXISTS public.tempat_pkl ENABLE ROW LEVEL SECURITY;",
        "ALTER TABLE IF EXISTS public.penempatan_pkl ENABLE ROW LEVEL SECURITY;",
        "ALTER TABLE IF EXISTS public.logbook_pkl ENABLE ROW LEVEL SECURITY;",
    ]
    # Eksekusi seluruh migrasi idempoten dalam 1 round-trip PostgreSQL (hemat ~25 detik latency pooler)
    try:
        blocks = []
        for cmd in pg_commands:
            clean_cmd = cmd.strip().rstrip(";")
            if clean_cmd:
                blocks.append(f"BEGIN {clean_cmd}; EXCEPTION WHEN OTHERS THEN NULL; END;")
        do_sql = "DO $mig$\nBEGIN\n" + "\n".join(blocks) + "\nEND\n$mig$;"
        conn.execute(db.text(do_sql))
        conn.commit()
        return
    except Exception as batch_err:
        try:
            conn.rollback()
        except Exception:
            pass
        print(f"[PG MIGRATION] Fallback per-statement mode: {batch_err}")

    for cmd in pg_commands:
        try:
            conn.execute(db.text(cmd))
            conn.commit()
        except Exception as e:
            try:
                conn.rollback()
            except Exception:
                pass
            print(f"[PG MIGRATION] Notice on '{cmd}': {e}")


def seed_default_staff():
    """Inisialisasi akun admin default secara aman dengan hash scrypt dan bendera must_change_password."""
    import os
    from utils.passwords import generate_initial_password

    if not User.query.filter_by(username='admin').first():
        init_pass = os.environ.get('INITIAL_ADMIN_PASSWORD') or generate_initial_password(length=12)
        admin_user = User(
            username='admin',
            password=generate_password_hash(init_pass, method='scrypt'),
            nama='Administrator SMKN 21',
            role='admin',
            must_change_password=True
        )
        db.session.add(admin_user)
        db.session.commit()
        print(f"[SECURITY ALERT] Akun admin baru dibuat dengan username: admin, password: {init_pass}")
        print("[SECURITY ALERT] Wajib segera login dan ganti password!")
    else:
        print("[INIT] Database PostgreSQL dan akun staf siap.")

    if not User.query.filter_by(username='petugas_perpus').first():
        init_perpus_pass = os.environ.get('INITIAL_PERPUS_PASSWORD') or generate_initial_password(length=12)
        perpus_user = User(
            username='petugas_perpus',
            password=generate_password_hash(init_perpus_pass, method='scrypt'),
            nama='Petugas Perpustakaan SMKN 21',
            role='perpus',
            must_change_password=True
        )
        db.session.add(perpus_user)
        db.session.commit()
        print(f"[SECURITY ALERT] Akun perpustakaan baru dibuat dengan username: petugas_perpus, password: {init_perpus_pass}")
        print("[SECURITY ALERT] Wajib segera login dan ganti password akun petugas_perpus!")


def seed_default_schedule():
    """Inisialisasi konfigurasi jam operasional sekolah jika belum ada."""
    try:
        from models import PengaturanJadwal
        if not PengaturanJadwal.query.first():
            jadwal = PengaturanJadwal(
                jam_mulai_masuk="05:00:00",
                jam_batas_masuk="06:30:00",
                jam_batas_jumat="06:30:00",
                mode_darurat_jaringan=False,
                toleransi_darurat_menit=15,
                keterangan="Jadwal Normal SMKN 21 Jakarta",
                updated_by="Sistem"
            )
            db.session.add(jadwal)
            db.session.commit()
            print("[INIT] Pengaturan jadwal operasional default berhasil diinisiasi di PostgreSQL.")
    except Exception as e:
        print(f"[INIT WARNING] Gagal inisiasi jadwal default: {e}")


def seed_default_kelas():
    """
    Inisialisasi Master Kelas default SMKN 21 Jakarta satu kali saja saat tabel masih kosong
    dan belum pernah ada riwayat pengelolaan/penghapusan kelas oleh Admin.
    """
    try:
        from models import MasterKelas, Siswa, AuditLog
        if MasterKelas.query.count() > 0:
            return
        if AuditLog.query.filter(AuditLog.action.in_(['DELETE_KELAS', 'CREATE_KELAS'])).first():
            return

        default_jurusan = [
            ("PPLG", "Pengembangan Perangkat Lunak & Gim"),
            ("AKL", "Akuntansi & Keuangan Lembaga"),
            ("MPLB", "Manajemen Perkantoran & Layanan Bisnis"),
            ("BR", "Bisnis Ritel"),
        ]
        jurusan_label_map = dict(default_jurusan)
        seen = set()
        order_idx = 0

        for kode, label in default_jurusan:
            for tingkat in ("X", "XI", "XII"):
                for nomor in (1, 2):
                    nama = f"{tingkat} {kode} {nomor}"
                    if nama not in seen:
                        seen.add(nama)
                        order_idx += 1
                        db.session.add(MasterKelas(
                            nama=nama,
                            tingkat=tingkat,
                            jurusan=kode,
                            nama_jurusan=label,
                            urutan=order_idx,
                        ))

        # Ikut sertakan kelas tambahan yang sudah terpakai oleh siswa aktif di database
        existing_classes = db.session.query(Siswa.kelas).filter(
            (Siswa.is_deleted == False) | (Siswa.is_deleted == None)
        ).distinct().all()
        for (raw_kls,) in existing_classes:
            kls = " ".join(str(raw_kls or "").strip().upper().split())
            if not kls or kls in seen:
                continue
            parts = kls.split(" ")
            tingkat = parts[0] if parts[0] in ("X", "XI", "XII") else "X"
            jur = parts[1] if len(parts) >= 2 else "UMUM"
            seen.add(kls)
            order_idx += 1
            db.session.add(MasterKelas(
                nama=kls,
                tingkat=tingkat,
                jurusan=jur,
                nama_jurusan=jurusan_label_map.get(jur, ""),
                urutan=order_idx,
            ))

        db.session.commit()
        print(f"[INIT] Master kelas default SMKN 21 ({len(seen)} kelas) berhasil diinisiasi.")
    except Exception as e:
        db.session.rollback()
        print(f"[INIT WARNING] Gagal inisiasi master kelas default: {e}")


def sync_legacy_data():
    """Sinkronisasi otomatis catatan keterlambatan presensi harian ke Buku Pelanggaran."""
    try:
        from routes.pelanggaran_routes import sync_terlambat_ke_pelanggaran
        synced_count = sync_terlambat_ke_pelanggaran()
        if synced_count > 0:
            print(f"[SYNC] {synced_count} catatan keterlambatan berhasil disinkronkan ke Buku Saku Pelanggaran.")
    except Exception as e_sync:
        print(f"[SYNC WARNING] Kendala sinkronisasi keterlambatan: {e_sync}")


def migrate_encrypt_sensitive_data():
    """
    Kepatuhan UU PDP No. 27/2022 Pasal 35:
    Mengenkripsi rekaman data biometrik (face_encoding), kunci TOTP (two_factor_secret),
    dan tanda tangan digital yang masih tersimpan dalam format teks biasa (plaintext) di PostgreSQL.
    """
    try:
        from utils.crypto_utils import encrypt_field, CIPHER_PREFIX
        from models import Siswa, User

        updated_siswa = 0
        # Filter langsung di SQL: hanya ambil baris yang benar-benar masih plaintext (hemat bandwidth & waktu boot)
        siswa_list = Siswa.query.filter(
            ((Siswa.face_encoding != None) & (~Siswa.face_encoding.startswith(CIPHER_PREFIX))) |
            ((Siswa.two_factor_secret != None) & (~Siswa.two_factor_secret.startswith(CIPHER_PREFIX))) |
            ((Siswa.tanda_tangan != None) & (~Siswa.tanda_tangan.startswith(CIPHER_PREFIX)))
        ).all()
        for s in siswa_list:
            changed = False
            if s.face_encoding and not s.face_encoding.startswith(CIPHER_PREFIX):
                s.face_encoding = encrypt_field(s.face_encoding)
                changed = True
            if s.two_factor_secret and not s.two_factor_secret.startswith(CIPHER_PREFIX):
                s.two_factor_secret = encrypt_field(s.two_factor_secret)
                changed = True
            if s.tanda_tangan and not s.tanda_tangan.startswith(CIPHER_PREFIX):
                s.tanda_tangan = encrypt_field(s.tanda_tangan)
                changed = True
            if changed:
                updated_siswa += 1

        updated_users = 0
        user_list = User.query.filter(
            ((User.two_factor_secret != None) & (~User.two_factor_secret.startswith(CIPHER_PREFIX))) |
            ((User.tanda_tangan != None) & (~User.tanda_tangan.startswith(CIPHER_PREFIX)))
        ).all()
        for u in user_list:
            changed = False
            if u.two_factor_secret and not u.two_factor_secret.startswith(CIPHER_PREFIX):
                u.two_factor_secret = encrypt_field(u.two_factor_secret)
                changed = True
            if u.tanda_tangan and not u.tanda_tangan.startswith(CIPHER_PREFIX):
                u.tanda_tangan = encrypt_field(u.tanda_tangan)
                changed = True
            if changed:
                updated_users += 1

        if updated_siswa > 0 or updated_users > 0:
            db.session.commit()
            print(f"[SECURITY ENCRYPTION] Berhasil mengamankan data sensitif at-rest: {updated_siswa} siswa, {updated_users} staf.")
    except Exception as e_crypto:
        db.session.rollback()
        print(f"[SECURITY WARNING] Kendala migrasi enkripsi at-rest: {e_crypto}")


_MIGRATIONS_COMPLETED = False


def run_db_migrations(app, force=False):
    """
    Menjalankan seluruh tahapan migrasi dan inisialisasi basis data PostgreSQL secara terstruktur.
    Menggunakan guard idempoten agar tidak pernah dieksekusi ganda dalam proses yang sama.
    """
    global _MIGRATIONS_COMPLETED
    if _MIGRATIONS_COMPLETED and not force:
        return

    with app.app_context():
        try:
            db.create_all()
            with db.engine.connect() as conn:
                migrate_postgres_columns(conn)

            seed_default_staff()
            seed_default_schedule()
            seed_default_kelas()
            sync_legacy_data()
            migrate_encrypt_sensitive_data()
            _MIGRATIONS_COMPLETED = True
        except Exception as e:
            print(f"[MIGRATION WARNING] Kendala inisialisasi/migrasi PostgreSQL: {e}")
