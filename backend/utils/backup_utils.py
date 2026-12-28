import os
import json
import glob
import logging
import zipfile
import shutil
from datetime import datetime, date, timedelta
from config import BASE_DIR, now_wib

logger = logging.getLogger(__name__)

BACKUP_DIR = os.path.join(BASE_DIR, 'backups')
os.makedirs(BACKUP_DIR, exist_ok=True)

_ALLOWED_BACKUP_EXTS = frozenset({'.json', '.zip'})
_SAFE_BACKUP_CHARS = frozenset("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-")


def _resolve_safe_backup_path(backup_target):
    """
    Validasi dan resolusi path berkas cadangan secara ketat terhadap daftar berkas aktual di BACKUP_DIR.
    Mencegah Path Traversal dan Filesystem Oracle dari argumen CLI maupun unggahan API.
    """
    if not backup_target or not isinstance(backup_target, str):
        return None
    raw_target = backup_target.strip()
    if not raw_target:
        return None

    safe_name = os.path.basename(raw_target)
    stem, ext = os.path.splitext(safe_name)
    if (
        not safe_name
        or len(safe_name) > 180
        or '..' in safe_name
        or not stem
        or ext.lower() not in _ALLOWED_BACKUP_EXTS
        or not all(c in _SAFE_BACKUP_CHARS for c in safe_name)
    ):
        return None

    allowed_dir = os.path.realpath(BACKUP_DIR)
    try:
        entries = os.listdir(allowed_dir)
    except OSError:
        return None
    matched_name = next((entry for entry in entries if entry == safe_name), None)
    if not matched_name:
        return None

    candidate = os.path.normpath(os.path.realpath(os.path.join(allowed_dir, matched_name)))
    if not candidate.startswith(allowed_dir + os.sep):
        return None

    # Jika pemanggil memberikan path absolut, pastikan path tersebut menunjuk berkas yang sama di dalam BACKUP_DIR
    if os.path.isabs(raw_target) and os.path.realpath(raw_target) != candidate:
        return None

    return candidate


def _serialize_model_instance(obj):
    """Konversi satu baris model SQLAlchemy menjadi dictionary serializable lengkap."""
    row_data = {}
    for c in obj.__table__.columns:
        val = getattr(obj, c.name)
        if hasattr(val, 'isoformat'):
            row_data[c.name] = val.isoformat()
        else:
            row_data[c.name] = val
    return row_data


def _deserialize_row(model_cls, row_dict):
    """Mengonversi dictionary snapshot kembali ke tipe data native SQLAlchemy model."""
    cleaned = {}
    col_map = {c.name: c for c in model_cls.__table__.columns}
    for k, v in row_dict.items():
        if k not in col_map:
            continue
        col = col_map[k]
        if v is None:
            cleaned[k] = None
            continue

        type_str = str(col.type).upper()
        if 'DATETIME' in type_str:
            if isinstance(v, str):
                try:
                    cleaned[k] = datetime.fromisoformat(v)
                except Exception:
                    cleaned[k] = v
            else:
                cleaned[k] = v
        elif 'DATE' in type_str:
            if isinstance(v, str):
                try:
                    cleaned[k] = date.fromisoformat(v[:10])
                except Exception:
                    cleaned[k] = v
            else:
                cleaned[k] = v
        elif 'BOOLEAN' in type_str:
            cleaned[k] = bool(v)
        elif 'INTEGER' in type_str:
            try:
                cleaned[k] = int(v)
            except Exception:
                cleaned[k] = v
        elif 'FLOAT' in type_str:
            try:
                cleaned[k] = float(v)
            except Exception:
                cleaned[k] = v
        else:
            cleaned[k] = v
    return cleaned


def _get_ordered_models():
    """
    Mengembalikan daftar tuple (table_name, model_class) yang terurut berdasarkan
    hierarki ketergantungan relasi Foreign Key (Topological Order).
    Tabel induk diurutkan pertama, tabel anak/transaksi berikutnya.
    """
    from models import (
        User, Siswa, MasterKelas, HariLibur, PengaturanJadwal, PengaturanPJJ,
        TempatPKL, PenempatanPKL, LogbookPKL,
        AbsensiHarian, AbsensiPerpustakaan, PengajuanIzin, IzinPiket,
        PelanggaranSiswa, PushSubscription, AuditLog
    )
    return [
        ('users', User),
        ('master_kelas', MasterKelas),
        ('siswa', Siswa),
        ('hari_libur', HariLibur),
        ('pengaturan_jadwal', PengaturanJadwal),
        ('pengaturan_pjj', PengaturanPJJ),
        ('tempat_pkl', TempatPKL),
        ('penempatan_pkl', PenempatanPKL),
        ('logbook_pkl', LogbookPKL),
        ('absensi_harian', AbsensiHarian),
        ('absensi_perpustakaan', AbsensiPerpustakaan),
        ('pengajuan_izin', PengajuanIzin),
        ('izin_piket', IzinPiket),
        ('pelanggaran_siswa', PelanggaranSiswa),
        ('push_subscriptions', PushSubscription),
        ('audit_logs', AuditLog)
    ]


def create_db_backup(max_keep=30):
    """
    Membuat snapshot cadangan basis data PostgreSQL secara aman (Disaster Recovery).
    Mengekstrak seluruh tabel inti ke dalam berkas JSON terstruktur non-blocking.
    
    :param max_keep: Jumlah cadangan maksimal yang dipertahankan (rotasi otomatis 30 hari)
    :return: dict status keberhasilan, path berkas, ukuran, dan timestamp
    """
    try:
        registered_models = _get_ordered_models()
        timestamp_str = datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_filename = f"absensi_backup_pg_{timestamp_str}.json"
        backup_filepath = os.path.join(BACKUP_DIR, backup_filename)

        data_payload = {}
        total_rows = 0

        for table_name, model_cls in registered_models:
            rows = model_cls.query.all()
            data_payload[table_name] = [_serialize_model_instance(r) for r in rows]
            total_rows += len(rows)

        full_snapshot = {
            "meta": {
                "system": "Sistem Absensi SMKN 21 Jakarta",
                "database_engine": "PostgreSQL 17 (Supabase Pooler)",
                "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                "total_tables": len(registered_models),
                "total_rows": total_rows
            },
            "tables": data_payload
        }

        from utils.crypto_utils import encrypt_json_payload
        encrypted_backup_payload = encrypt_json_payload(full_snapshot)

        with open(backup_filepath, 'w', encoding='utf-8') as f:
            f.write(encrypted_backup_payload)

        file_size_kb = round(os.path.getsize(backup_filepath) / 1024, 2)

        # Rotasi otomatis: Hapus cadangan lama yang melebihi max_keep
        all_backups = sorted(
            glob.glob(os.path.join(BACKUP_DIR, "absensi_backup_*.*")),
            key=os.path.getmtime,
            reverse=True
        )

        deleted_count = 0
        if len(all_backups) > max_keep:
            for old_backup in all_backups[max_keep:]:
                try:
                    os.remove(old_backup)
                    deleted_count += 1
                except Exception:
                    pass

        return {
            "success": True,
            "filename": backup_filename,
            "filepath": backup_filepath,
            "size_kb": file_size_kb,
            "total_rows": total_rows,
            "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "total_backups": min(len(all_backups), max_keep),
            "rotated_old_backups": deleted_count,
            "message": f"Snapshot cadangan PostgreSQL berhasil dibuat ({file_size_kb} KB, {total_rows} rekaman)."
        }
    except Exception as e:
        logger.error("Gagal membuat cadangan database: %s", e, exc_info=True)
        return {
            "success": False,
            "message": "Gagal membuat cadangan database. Silakan periksa log server."
        }


def create_full_archive_backup(max_keep=10):
    """
    Membuat arsip sistem penuh (.zip) yang mencakup:
    1. Snapshot basis data PostgreSQL (.json)
    2. Berkas fisik upload surat (/static/uploads/surat)
    3. Berkas surat edaran (/static/uploads/surat_edaran)
    4. Tanda tangan & avatar digital (/static/uploads/signatures, /static/uploads/avatars)
    """
    try:
        # Buat snapshot DB terlebih dahulu
        db_res = create_db_backup(max_keep=max_keep * 3)
        if not db_res.get('success'):
            return db_res

        timestamp_str = datetime.now().strftime("%Y%m%d_%H%M%S")
        zip_filename = f"absensi_full_archive_{timestamp_str}.zip"
        zip_filepath = os.path.join(BACKUP_DIR, zip_filename)

        with zipfile.ZipFile(zip_filepath, 'w', zipfile.ZIP_DEFLATED) as zipf:
            # 1. Masukkan berkas snapshot JSON database
            zipf.write(db_res['filepath'], arcname="database_snapshot.json")

            # 2. Masukkan folder uploads fisik jika ada
            uploads_dir = os.path.join(BASE_DIR, 'static', 'uploads')
            if os.path.exists(uploads_dir):
                for root, _, files in os.walk(uploads_dir):
                    for file in files:
                        full_p = os.path.join(root, file)
                        rel_p = os.path.relpath(full_p, BASE_DIR)
                        zipf.write(full_p, arcname=rel_p)

        file_size_kb = round(os.path.getsize(zip_filepath) / 1024, 2)
        return {
            "success": True,
            "filename": zip_filename,
            "filepath": zip_filepath,
            "size_kb": file_size_kb,
            "message": f"Arsip sistem penuh (Database + Uploads) berhasil dibuat ({file_size_kb} KB)."
        }
    except Exception as e:
        logger.error("Gagal membuat arsip sistem penuh: %s", e, exc_info=True)
        return {
            "success": False,
            "message": "Gagal membuat arsip sistem penuh. Silakan periksa log server."
        }


def restore_db_from_backup(backup_target, mode='replace'):
    """
    Memulihkan (restore) basis data dari berkas snapshot JSON atau arsip ZIP.
    Menghormati urutan foreign-key (FK dependencies) dan mereset sequence ID PostgreSQL.
    
    :param backup_target: Nama berkas di folder backups atau path absolut berkas .json / .zip
    :param mode: 'replace' (hapus data lama lalu isi ulang) atau 'merge' (tambah baris baru)
    :return: dict status keberhasilan dan ringkasan pemulihan per tabel
    """
    from models import db
    from utils.helpers import invalidate_face_cache

    try:
        allowed_backup_dir = os.path.realpath(BACKUP_DIR)
        filepath = _resolve_safe_backup_path(backup_target)
        if not filepath or not filepath.startswith(allowed_backup_dir + os.sep) or not os.path.isfile(filepath):
            return {
                "success": False,
                "message": "Berkas cadangan tidak ditemukan atau tidak valid."
            }

        extracted_uploads = 0
        snapshot_json_data = None

        # 1. Evaluasi apakah berkas berbentuk ZIP atau JSON murni
        MAX_ZIP_ENTRIES = 5000
        MAX_ZIP_ENTRY_BYTES = 15 * 1024 * 1024     # 15 MB per file
        MAX_ZIP_TOTAL_BYTES = 100 * 1024 * 1024    # 100 MB total dekompresi (anti Zip Bomb / AUD-09)
        ALLOWED_RESTORE_SUBFOLDERS = {'surat', 'surat_edaran', 'signatures', 'avatars', 'pkl_logbook'}
        ALLOWED_RESTORE_EXTS = {'.jpg', '.jpeg', '.png', '.webp', '.pdf'}

        if zipfile.is_zipfile(filepath):
            with zipfile.ZipFile(filepath, 'r') as zipf:
                infos = zipf.infolist()
                if len(infos) > MAX_ZIP_ENTRIES:
                    return {
                        "success": False,
                        "message": f"Arsip ZIP ditolak: jumlah berkas melebihi batas aman ({MAX_ZIP_ENTRIES})."
                    }
                total_uncompressed = 0
                for zinfo in infos:
                    if zinfo.file_size > MAX_ZIP_ENTRY_BYTES:
                        return {
                            "success": False,
                            "message": f"Arsip ZIP ditolak: berkas '{os.path.basename(zinfo.filename)}' melebihi batas ukuran 15 MB."
                        }
                    total_uncompressed += zinfo.file_size
                if total_uncompressed > MAX_ZIP_TOTAL_BYTES:
                    return {
                        "success": False,
                        "message": "Arsip ZIP ditolak: total ukuran dekompresi melebihi batas aman (100 MB)."
                    }

                # Cari berkas snapshot json di dalam zip
                json_candidates = [n for n in zipf.namelist() if n.endswith('.json') and '/' not in n.replace('\\', '/')]
                if not json_candidates:
                    json_candidates = [n for n in zipf.namelist() if n.endswith('.json')]
                if not json_candidates:
                    return {
                        "success": False,
                        "message": "Arsip ZIP tidak memuat berkas snapshot database (.json)."
                    }
                from utils.crypto_utils import decrypt_json_payload
                from utils.file_storage import is_safe_pdf_bytes
                target_json_name = "database_snapshot.json" if "database_snapshot.json" in json_candidates else json_candidates[0]
                with zipf.open(target_json_name) as jf:
                    raw_text = jf.read(MAX_ZIP_ENTRY_BYTES + 1)
                    if len(raw_text) > MAX_ZIP_ENTRY_BYTES:
                        return {"success": False, "message": "Snapshot JSON melebihi batas ukuran maksimum."}
                    snapshot_json_data = decrypt_json_payload(raw_text.decode('utf-8'))

                # Ekstrak berkas uploads jika ada dengan mitigasi Zip Slip, Zip Bomb, & allowlist ekstensi/magic-bytes
                allowed_uploads_dir = os.path.realpath(os.path.join(BASE_DIR, 'static', 'uploads'))
                for zinfo in infos:
                    item_norm = zinfo.filename.replace('\\', '/')
                    if not item_norm.startswith('static/uploads/') or item_norm.endswith('/'):
                        continue
                    rel_parts = item_norm[len('static/uploads/'):].split('/')
                    if len(rel_parts) != 2 or rel_parts[0] not in ALLOWED_RESTORE_SUBFOLDERS:
                        continue
                    ext = os.path.splitext(rel_parts[1])[1].lower()
                    if ext not in ALLOWED_RESTORE_EXTS:
                        continue
                    dest_path = os.path.join(allowed_uploads_dir, rel_parts[0], os.path.basename(rel_parts[1]))
                    real_dest = os.path.realpath(dest_path)
                    if not real_dest.startswith(allowed_uploads_dir + os.sep):
                        continue
                    with zipf.open(zinfo) as sf:
                        blob = sf.read(MAX_ZIP_ENTRY_BYTES + 1)
                    if not blob or len(blob) > MAX_ZIP_ENTRY_BYTES:
                        continue
                    is_valid_blob = (
                        (ext == '.pdf' and is_safe_pdf_bytes(blob))
                        or (ext == '.png' and blob.startswith(b'\x89PNG\r\n\x1a\n'))
                        or (ext in ('.jpg', '.jpeg') and blob.startswith(b'\xff\xd8\xff'))
                        or (ext == '.webp' and blob.startswith(b'RIFF') and len(blob) >= 12 and blob[8:12] == b'WEBP')
                    )
                    if not is_valid_blob:
                        continue
                    os.makedirs(os.path.dirname(real_dest), exist_ok=True)
                    with open(real_dest, 'wb') as df:
                        df.write(blob)
                    extracted_uploads += 1
        else:
            from utils.crypto_utils import decrypt_json_payload
            with open(filepath, 'r', encoding='utf-8') as f:
                raw_text = f.read()
                snapshot_json_data = decrypt_json_payload(raw_text)

        if not snapshot_json_data or 'tables' not in snapshot_json_data:
            return {
                "success": False,
                "message": "Format berkas cadangan tidak valid (kunci 'tables' tidak ditemukan)."
            }

        tables_data = snapshot_json_data['tables']
        ordered_models = _get_ordered_models()

        # 2. Jika mode replace: Bersihkan tabel dengan urutan terbalik (Anak dahulu -> Induk terakhir)
        if mode == 'replace':
            for table_name, model_cls in reversed(ordered_models):
                db.session.query(model_cls).delete()
            db.session.flush()

        # 3. Masukkan baris data baru dengan urutan ketergantungan (Induk dahulu -> Anak terakhir)
        restored_counts = {}
        total_restored = 0

        for table_name, model_cls in ordered_models:
            table_rows = tables_data.get(table_name, [])
            count_table = 0
            if not table_rows:
                continue

            existing_map = {}
            if mode == 'merge':
                incoming_ids = [r.get('id') for r in table_rows if r.get('id') is not None]
                if incoming_ids and hasattr(model_cls, 'id'):
                    existing_objs = model_cls.query.filter(model_cls.id.in_(incoming_ids)).all()
                    existing_map = {obj.id: obj for obj in existing_objs}

            for row_dict in table_rows:
                cleaned = _deserialize_row(model_cls, row_dict)
                row_id = cleaned.get('id')
                if mode == 'merge' and row_id in existing_map:
                    existing = existing_map[row_id]
                    for col, val in cleaned.items():
                        if col != 'id':
                            setattr(existing, col, val)
                else:
                    instance = model_cls(**cleaned)
                    db.session.add(instance)
                count_table += 1
            db.session.flush()
            restored_counts[table_name] = count_table
            total_restored += count_table

        db.session.commit()

        # 4. Reset PostgreSQL Auto-Increment Sequences agar penambahan baris baru tidak konflik ID
        seq_resets = 0
        if db.engine.dialect.name == 'postgresql':
            for table_name, model_cls in ordered_models:
                col_names = [c.name for c in model_cls.__table__.columns]
                if 'id' in col_names:
                    try:
                        max_id = db.session.query(db.func.max(model_cls.id)).scalar()
                        seq_val = int(max_id) if max_id is not None else 1
                        is_called = max_id is not None
                        db.session.execute(
                            db.text(
                                "SELECT setval(pg_get_serial_sequence(:tbl, 'id'), :val, :called);"
                            ),
                            {"tbl": table_name, "val": seq_val, "called": is_called},
                        )
                        seq_resets += 1
                    except Exception:
                        pass
            db.session.commit()

        # 5. Invalidate face recognition & account session caches in memory (AUD-05)
        try:
            invalidate_face_cache()
        except Exception:
            pass
        try:
            from utils.auth_middleware import invalidate_account_cache
            invalidate_account_cache()
        except Exception:
            pass

        return {
            "success": True,
            "filename": os.path.basename(filepath),
            "mode": mode,
            "total_restored": total_restored,
            "restored_tables": restored_counts,
            "extracted_uploads": extracted_uploads,
            "sequences_reset": seq_resets,
            "message": f"Pemulihan basis data berhasil ({total_restored} baris dipulihkan pada {len(restored_counts)} tabel)."
        }

    except Exception as e:
        db.session.rollback()
        logger.error("Gagal memulihkan database: %s", e, exc_info=True)
        return {
            "success": False,
            "message": "Gagal memulihkan database. Pastikan format berkas cadangan valid dan periksa log server."
        }


def list_db_backups():
    """
    Mengambil daftar seluruh berkas cadangan database yang tersedia beserta ukurannya.
    Mendukung berkas JSON dan ZIP.
    """
    try:
        all_backups = sorted(
            glob.glob(os.path.join(BACKUP_DIR, "absensi_*.*")),
            key=os.path.getmtime,
            reverse=True
        )
        items = []
        for bp in all_backups:
            items.append({
                "filename": os.path.basename(bp),
                "is_archive": bp.endswith('.zip'),
                "size_kb": round(os.path.getsize(bp) / 1024, 2),
                "created_at": datetime.fromtimestamp(os.path.getmtime(bp)).strftime("%Y-%m-%d %H:%M:%S")
            })
        return {
            "success": True,
            "count": len(items),
            "backups": items
        }
    except Exception as e:
        logger.error("Gagal membaca riwayat cadangan: %s", e, exc_info=True)
        return {
            "success": False,
            "message": "Gagal membaca riwayat cadangan. Silakan coba lagi.",
            "backups": []
        }


def purge_expired_alumni_accounts():
    """
    Menghapus akses akun alumni yang telah melampaui masa tenggang 3 bulan (90 hari)
    sejak tanggal kelulusan. Seluruh kredensial login, sesi aktif, 2FA, vektor biometrik,
    foto profil, tanda tangan digital, dan langganan push dihapus, sementara rekap arsip
    sekolah & referensi tempat PKL tetap utuh demi integritas arsip pendidikan.
    """
    from models import db, Siswa, PushSubscription, ALUMNI_RETENTION_DAYS
    from utils.crypto_utils import decrypt_field
    from utils.file_storage import delete_uploaded_file
    from utils.helpers import invalidate_face_cache
    from utils.auth_middleware import invalidate_account_cache
    from utils.realtime_bus import notify_data_changed
    from utils.audit_trail import record_audit_log

    cutoff = now_wib() - timedelta(days=ALUMNI_RETENTION_DAYS)
    expired_list = Siswa.query.filter(
        Siswa.status == 'Alumni',
        ((Siswa.is_deleted == False) | (Siswa.is_deleted == None)),
        Siswa.tanggal_lulus.isnot(None),
        Siswa.tanggal_lulus <= cutoff
    ).all()

    if not expired_list:
        return 0

    purged_ids = []
    for s in expired_list:
        if s.foto_profil:
            try:
                delete_uploaded_file(s.foto_profil)
            except Exception:
                pass
        if s.tanda_tangan:
            try:
                plain_sig = decrypt_field(s.tanda_tangan)
                if plain_sig and str(plain_sig).startswith('/static/uploads/'):
                    delete_uploaded_file(plain_sig)
            except Exception:
                pass

        s.face_encoding = None
        s.tanda_tangan = None
        s.foto_profil = None
        s.password = None
        s.two_factor_secret = None
        s.two_factor_enabled = False
        s.last_totp_step = None
        s.active_session_token = None
        s.is_ketua_kelas = False
        s.is_deleted = True
        purged_ids.append(s.id)

    PushSubscription.query.filter(
        PushSubscription.role == 'siswa',
        PushSubscription.user_id.in_(purged_ids)
    ).delete(synchronize_session=False)

    db.session.commit()

    invalidate_face_cache()
    for sid in purged_ids:
        invalidate_account_cache('siswa', sid)
    notify_data_changed("siswa")

    record_audit_log(
        user_id=None,
        role='system',
        user_name='System Auto-Retention',
        action='AUTO_PURGE_ALUMNI_EXPIRED',
        target_type='Siswa',
        target_id=f"{len(purged_ids)} alumni",
        keterangan=(
            f"Menghapus otomatis {len(purged_ids)} akun alumni yang telah melewati "
            f"masa retensi 3 bulan ({ALUMNI_RETENTION_DAYS} hari) sejak kelulusan"
        )
    )
    return len(purged_ids)


_scheduler_started = False

def start_auto_backup_scheduler():
    """
    Menjalankan scheduler cadangan otomatis (Disaster Recovery) di background thread.
    Secara berkala memicu cadangan database otomatis jika belum dibuat dalam 20 jam terakhir (retensi 30 hari),
    pencatatan alpa harian, serta penghapusan otomatis akun alumni > 3 bulan (90 hari).
    """
    import threading
    import time
    global _scheduler_started
    if _scheduler_started:
        return
    _scheduler_started = True

    def _worker():
        from datetime import time as dt_time
        # Beri jeda 15 detik saat startup aplikasi sebelum evaluasi pertama
        time.sleep(15)
        last_backup_check = 0
        last_alpa_date = None
        last_alumni_purge_date = None

        while True:
            now_dt = now_wib()
            today_date = now_dt.date()

            # 0. Otomasi Penghapusan Akun Alumni Kedaluwarsa (> 3 bulan / 90 hari sejak lulus)
            if last_alumni_purge_date != today_date:
                try:
                    from app import app
                    with app.app_context():
                        purged_count = purge_expired_alumni_accounts()
                        last_alumni_purge_date = today_date
                        if purged_count > 0:
                            print(f"[AUTO ALUMNI RETENTION] Menghapus otomatis {purged_count} akun alumni (> 3 bulan).")
                except Exception as e_alu:
                    print(f"[AUTO ALUMNI RETENTION ERROR] Kendala pembersihan akun alumni: {e_alu}")

            # 1. Otomasi Pencatatan Alpa Harian Siswa (Setiap Hari Sekolah pukul >= 15:30 WIB)
            if last_alpa_date != today_date and now_dt.time() >= dt_time(15, 30):
                try:
                    from app import app
                    with app.app_context():
                        from routes.rekap_routes import execute_daily_alpa_generation
                        success, msg, count = execute_daily_alpa_generation()
                        last_alpa_date = today_date
                        if success and count > 0:
                            print(f"[AUTO ALPA SCHEDULER] {msg}")
                        elif not success and "dibatalkan" in msg:
                            print(f"[AUTO ALPA SCHEDULER] Dilewati hari ini ({msg})")
                except Exception as e_alpa:
                    print(f"[AUTO ALPA SCHEDULER ERROR] Kendala eksekusi alpa harian: {e_alpa}")

            # 2. Otomasi Cadangan Database (Disaster Recovery harian setiap ~20 jam)
            if time.time() - last_backup_check > 3600:
                last_backup_check = time.time()
                try:
                    from app import app
                    with app.app_context():
                        backups = list_db_backups().get('backups', [])
                        need_backup = True
                        if backups:
                            latest = backups[0]
                            latest_dt = datetime.strptime(latest['created_at'], "%Y-%m-%d %H:%M:%S")
                            if (now_dt - latest_dt).total_seconds() < 20 * 3600:
                                need_backup = False

                        if need_backup:
                            print("[AUTO BACKUP] Memulai pembuatan snapshot otomatis PostgreSQL SMKN 21...")
                            res = create_db_backup(max_keep=30)
                            print(f"[AUTO BACKUP] Selesai: {res.get('message')}")
                except Exception as e_bk:
                    print(f"[AUTO BACKUP ERROR] Kendala background scheduler: {e_bk}")

            time.sleep(60)

    t = threading.Thread(target=_worker, daemon=True)
    t.start()

