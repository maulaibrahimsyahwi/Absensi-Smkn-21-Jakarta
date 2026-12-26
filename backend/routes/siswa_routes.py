from flask import Blueprint, request, jsonify
from utils.response_utils import api_internal_error
from datetime import datetime, time, date, timedelta
from models import db, Siswa, AbsensiHarian, AbsensiPerpustakaan, PengajuanIzin, IzinPiket, PelanggaranSiswa, PengaturanPJJ, PenempatanPKL, LogbookPKL
from utils.helpers import validate_siswa_input, invalidate_face_cache, is_kelas_pjj, is_school_day, is_presensi_open, today_wib, now_wib
from utils.auth_middleware import invalidate_account_cache
from utils.auth_middleware import token_required, role_required
from utils.audit_trail import record_audit_log
from utils.realtime_bus import notify_data_changed

siswa_bp = Blueprint('siswa', __name__)

# ================= ROUTES SISWA (CRUD & STATUS) =================

@siswa_bp.route('/api/siswa', methods=['GET'])
@token_required
@role_required(['admin', 'piket'])
def get_siswa():
    status_filter = request.args.get('status')
    include_deleted = request.args.get('include_deleted', 'false').lower() == 'true'
    search_q = (request.args.get('search') or request.args.get('q') or '').strip()
    limit_raw = request.args.get('limit')

    query = Siswa.query
    if not include_deleted:
        query = query.filter((Siswa.is_deleted == False) | (Siswa.is_deleted == None))
    if status_filter and status_filter != 'ALL':
        query = query.filter(Siswa.status == status_filter)
    if search_q:
        like_pat = f"%{search_q}%"
        query = query.filter(
            db.or_(
                Siswa.nama.ilike(like_pat),
                Siswa.nis.ilike(like_pat),
                Siswa.kelas.ilike(like_pat),
            )
        )

    query = query.order_by(Siswa.nama.asc())
    if limit_raw:
        try:
            limit_val = int(limit_raw)
            if 1 <= limit_val <= 200:
                query = query.limit(limit_val)
        except ValueError:
            pass

    siswa_list = query.all()
    return jsonify([s.to_dict() for s in siswa_list])


@siswa_bp.route('/api/siswa', methods=['POST'])
@token_required
@role_required(['admin'])
def add_siswa():
    data = request.json or {}
    nis = str(data.get('nis', '')).strip()
    nisn = str(data.get('nisn', '')).strip() or None
    nama = str(data.get('nama', '')).strip()
    kelas = str(data.get('kelas', '')).strip().upper()

    valid, err_msg = validate_siswa_input(nis, nama, kelas)
    if not valid:
        return jsonify({"success": False, "message": err_msg}), 400

    try:
        # Cek NIS unik
        existing = Siswa.query.filter_by(nis=nis).first()
        if existing:
            return jsonify({"success": False, "message": f"NIS {nis} sudah digunakan oleh {existing.nama} ({existing.kelas})"}), 400

        status_input = str(data.get('status', 'Aktif')).strip()
        if status_input not in ["Aktif", "Alumni", "Mutasi"]:
            status_input = "Aktif"

        jenis_kelamin_input = str(data.get('jenis_kelamin', 'Laki-laki')).strip()
        if jenis_kelamin_input not in ["Laki-laki", "Perempuan"]:
            jenis_kelamin_input = "Laki-laki"

        from utils.helpers import now_wib
        consent_flag = data.get('privacy_consent', True)
        consent_time = now_wib() if consent_flag else None

        baru = Siswa(
            nis=nis, 
            nisn=nisn, 
            nama=nama, 
            kelas=kelas, 
            status=status_input, 
            jenis_kelamin=jenis_kelamin_input,
            privacy_consent_at=consent_time,
            must_change_password=True
        )
        db.session.add(baru)
        from routes.kelas_routes import ensure_master_kelas_exists
        ensure_master_kelas_exists(kelas)
        db.session.commit()
        notify_data_changed(["siswa", "kelas"])
        gender_label = "Siswi" if jenis_kelamin_input == "Perempuan" else "Siswa"
        return jsonify({"success": True, "message": f"{gender_label} {nama} ({kelas}) berhasil didaftarkan", "id": baru.id})
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e, "Gagal mendaftarkan data siswa. Periksa kembali input Anda.", status_code=400)


@siswa_bp.route('/api/siswa/batch_import', methods=['POST'])
@token_required
@role_required(['admin'])
def batch_import_siswa():
    """
    Endpoint untuk mengimpor data siswa massal dari file Excel / Dapodik.
    Mendukung penambahan siswa baru dan pembaruan data jika NIS sudah terdaftar.
    """
    data = request.json or {}
    students = data.get('students', [])
    update_existing = bool(data.get('update_existing', True))

    if not isinstance(students, list) or len(students) == 0:
        return jsonify({"success": False, "message": "Daftar siswa untuk diimpor tidak boleh kosong."}), 400

    if len(students) > 2000:
        return jsonify({"success": False, "message": "Batas maksimal import per sesi adalah 2.000 siswa."}), 400

    existing_siswa_map = {s.nis: s for s in Siswa.query.all()}
    added_count = 0
    updated_count = 0
    skipped_count = 0
    errors = []

    try:
        for idx, item in enumerate(students):
            nis = str(item.get('nis', '')).strip()
            nisn = str(item.get('nisn', '')).strip() or None
            nama = str(item.get('nama', '')).strip()
            kelas = str(item.get('kelas', '')).strip().upper()
            jk_raw = str(item.get('jenis_kelamin', '')).strip().lower()

            if not nis or not nama:
                errors.append(f"Baris {idx + 1}: NIS atau Nama tidak boleh kosong.")
                continue

            # Validasi format dasar
            valid, err_msg = validate_siswa_input(nis, nama, kelas if kelas else "UMUM")
            if not valid:
                errors.append(f"Baris {idx + 1} (NIS {nis}): {err_msg}")
                continue

            # Normalisasi gender
            if jk_raw in ['p', 'perempuan', 'wanita', 'f', 'siswi']:
                jenis_kelamin = 'Perempuan'
            else:
                jenis_kelamin = 'Laki-laki'

            if nis in existing_siswa_map:
                if update_existing:
                    target = existing_siswa_map[nis]
                    target.nama = nama
                    if kelas:
                        target.kelas = kelas
                    target.jenis_kelamin = jenis_kelamin
                    if nisn:
                        target.nisn = nisn
                    updated_count += 1
                else:
                    skipped_count += 1
            else:
                from utils.helpers import now_wib
                baru = Siswa(
                    nis=nis,
                    nisn=nisn,
                    nama=nama,
                    kelas=kelas if kelas else "UMUM",
                    status="Aktif",
                    jenis_kelamin=jenis_kelamin,
                    privacy_consent_at=now_wib()
                )
                db.session.add(baru)
                existing_siswa_map[nis] = baru
                added_count += 1

        db.session.commit()
        invalidate_face_cache()
        notify_data_changed(["siswa", "kelas"])

        current_u = getattr(request, 'current_user', {})
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=current_u.get('identifier', 'Admin'),
            action='BATCH_IMPORT_SISWA',
            target_type='Siswa',
            target_id='Massal',
            keterangan=f"Impor data siswa: {added_count} ditambahkan, {updated_count} diperbarui, {skipped_count} dilewati dari total {len(students)} data"
        )

        msg = f"Import selesai {added_count} siswa baru ditambahkan, {updated_count} diperbarui"
        if skipped_count > 0:
            msg += f" {skipped_count} siswa dilewati."

        return jsonify({
            "success": True,
            "message": msg,
            "stats": {
                "total": len(students),
                "added": added_count,
                "updated": updated_count,
                "skipped": skipped_count,
                "failed": len(errors)
            },
            "errors": errors[:50]
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e, "Terjadi kesalahan saat menyimpan data. Silakan coba lagi.")


@siswa_bp.route('/api/siswa/<int:id>', methods=['PUT'])
@token_required
@role_required(['admin'])
def update_siswa(id):
    siswa = Siswa.query.get(id)
    if not siswa:
        return jsonify({"success": False, "message": "Siswa tidak ditemukan"}), 404
    data = request.json or {}
    nis = str(data.get('nis', siswa.nis)).strip()
    nama = str(data.get('nama', siswa.nama)).strip()
    kelas = str(data.get('kelas', siswa.kelas)).strip().upper()
    nisn = data.get('nisn')
    status_input = data.get('status')
    jenis_kelamin_input = data.get('jenis_kelamin')

    valid, err_msg = validate_siswa_input(nis, nama, kelas)
    if not valid:
        return jsonify({"success": False, "message": err_msg}), 400

    try:
        if nis != siswa.nis:
            existing = Siswa.query.filter_by(nis=nis).first()
            if existing and existing.id != id:
                return jsonify({"success": False, "message": f"NIS {nis} sudah terdaftar untuk siswa lain: {existing.nama}"}), 400
            siswa.nis = nis
        siswa.nama = nama
        if siswa.kelas != kelas:
            siswa.is_ketua_kelas = False
        siswa.kelas = kelas
        if nisn is not None:
            siswa.nisn = str(nisn).strip() or None
        if jenis_kelamin_input and jenis_kelamin_input in ["Laki-laki", "Perempuan"]:
            siswa.jenis_kelamin = jenis_kelamin_input
        if status_input and status_input in ["Aktif", "Alumni", "Mutasi"]:
            siswa.status = status_input
            if status_input == "Alumni":
                if not siswa.tanggal_lulus:
                    siswa.tanggal_lulus = now_wib()
                # Kepatuhan UU PDP No. 27/2022: Hapus data biometrik wajah siswa yang telah lulus
                siswa.face_encoding = None
            elif status_input in ["Aktif", "Mutasi"]:
                siswa.tanggal_lulus = None
            if status_input == "Mutasi":
                siswa.is_deleted = True
                siswa.active_session_token = None
            elif status_input == "Aktif":
                siswa.is_deleted = False
        from routes.kelas_routes import ensure_master_kelas_exists
        ensure_master_kelas_exists(kelas)
        db.session.commit()
        invalidate_account_cache('siswa', siswa.id)
        invalidate_face_cache()
        notify_data_changed(["siswa", "kelas"])
        return jsonify({"success": True, "message": f"Data {siswa.nama} berhasil diperbarui", "siswa": siswa.to_dict()})
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@siswa_bp.route('/api/siswa/<int:id>/status', methods=['PATCH'])
@token_required
@role_required(['admin'])
def update_siswa_status(id):
    siswa = Siswa.query.get(id)
    if not siswa:
        return jsonify({"success": False, "message": "Siswa tidak ditemukan"}), 404
    data = request.json or {}
    new_status = str(data.get('status', '')).strip()
    if new_status not in ["Aktif", "Alumni"]:
        return jsonify({"success": False, "message": "Status harus 'Aktif' atau 'Alumni'"}), 400
    try:
        siswa.status = new_status
        if new_status == "Alumni":
            if not siswa.tanggal_lulus:
                siswa.tanggal_lulus = now_wib()
            # Kepatuhan UU PDP No. 27/2022: Hapus data biometrik wajah siswa yang telah lulus
            siswa.face_encoding = None
            siswa.is_ketua_kelas = False
        elif new_status == "Aktif":
            siswa.tanggal_lulus = None
        db.session.commit()
        invalidate_account_cache('siswa', siswa.id)
        invalidate_face_cache()
        notify_data_changed("siswa")
        status_label = "Alumni / Lulus" if new_status == "Alumni" else "Aktif"
        return jsonify({
            "success": True,
            "message": f"Status {siswa.nama} berhasil diubah menjadi {status_label}.",
            "siswa": siswa.to_dict()
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@siswa_bp.route('/api/siswa/bulk_status', methods=['POST'])
@token_required
@role_required(['admin'])
def bulk_update_siswa_status():
    data = request.json or {}
    siswa_ids = data.get('siswa_ids', [])
    new_status = str(data.get('status', '')).strip()
    
    if not siswa_ids or not isinstance(siswa_ids, list):
        return jsonify({"success": False, "message": "Daftar siswa_ids wajib disertakan."}), 400
    if new_status not in ["Aktif", "Alumni"]:
        return jsonify({"success": False, "message": "Status harus 'Aktif' atau 'Alumni'"}), 400

    try:
        now = now_wib()
        target_records = Siswa.query.filter(Siswa.id.in_(siswa_ids)).all()
        for s in target_records:
            s.status = new_status
            if new_status == "Alumni":
                if not s.tanggal_lulus:
                    s.tanggal_lulus = now
                s.face_encoding = None
                s.is_ketua_kelas = False
            elif new_status == "Aktif":
                s.tanggal_lulus = None
        db.session.commit()
        for s in target_records:
            invalidate_account_cache('siswa', s.id)
        invalidate_face_cache()
        notify_data_changed("siswa")
        updated_count = len(target_records)
        status_label = "Alumni / Lulus" if new_status == "Alumni" else "Aktif"
        return jsonify({
            "success": True,
            "count": updated_count,
            "message": f"Berhasil mengubah status {updated_count} siswa menjadi {status_label}."
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@siswa_bp.route('/api/siswa/luluskan_tingkat', methods=['POST'])
@token_required
@role_required(['admin'])
def luluskan_tingkat():
    data = request.json or {}
    tingkat = str(data.get('tingkat', 'XII')).strip().upper()
    if tingkat not in ('X', 'XI', 'XII'):
        return jsonify({"success": False, "message": "Tingkat tidak valid (pilihan: X, XI, atau XII)."}), 400
    
    try:
        # Cari semua siswa aktif di tingkat tertentu (misal 'XII ' atau 'XII-')
        query = Siswa.query.filter(
            (Siswa.kelas.like(f"{tingkat} %")) | (Siswa.kelas.like(f"{tingkat}-%")),
            (Siswa.status == 'Aktif') | (Siswa.status == None)
        )
        target_siswa = query.all()
        target_count = len(target_siswa)
        
        if target_count == 0:
            return jsonify({
                "success": True,
                "count": 0,
                "message": f"Tidak ditemukan siswa aktif di tingkat {tingkat}."
            })
            
        now = now_wib()
        for s in target_siswa:
            s.status = "Alumni"
            if not s.tanggal_lulus:
                s.tanggal_lulus = now
            s.face_encoding = None
            s.is_ketua_kelas = False
            
        db.session.commit()
        for s in target_siswa:
            invalidate_account_cache('siswa', s.id)
        invalidate_face_cache()
        notify_data_changed("siswa")

        current_u = getattr(request, 'current_user', {})
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=current_u.get('identifier', 'Admin'),
            action='LULUSKAN_TINGKAT',
            target_type='Siswa',
            target_id=tingkat,
            keterangan=f"Meluluskan seluruh {target_count} siswa tingkat {tingkat} menjadi Alumni (data biometrik wajah dibersihkan)"
        )

        return jsonify({
            "success": True,
            "count": target_count,
            "message": f"Selamat! Seluruh {target_count} siswa tingkat {tingkat} berhasil diluluskan menjadi Alumni."
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@siswa_bp.route('/api/siswa/bulk_delete', methods=['POST'])
@token_required
@role_required(['admin'])
def bulk_delete_siswa():
    data = request.json or {}
    siswa_ids = data.get('siswa_ids', [])
    
    if not siswa_ids or not isinstance(siswa_ids, list):
        return jsonify({"success": False, "message": "Daftar siswa_ids wajib disertakan."}), 400

    try:
        target_records = Siswa.query.filter(Siswa.id.in_(siswa_ids)).all()
        if not target_records:
            return jsonify({"success": True, "count": 0, "message": "Tidak ada data siswa yang ditemukan untuk dihapus."})

        valid_ids = [s.id for s in target_records]

        # 1. Bersihkan seluruh riwayat foreign key secara berurutan
        AbsensiHarian.query.filter(AbsensiHarian.siswa_id.in_(valid_ids)).delete(synchronize_session=False)
        AbsensiPerpustakaan.query.filter(AbsensiPerpustakaan.siswa_id.in_(valid_ids)).delete(synchronize_session=False)
        PengajuanIzin.query.filter(PengajuanIzin.siswa_id.in_(valid_ids)).delete(synchronize_session=False)
        IzinPiket.query.filter(IzinPiket.siswa_id.in_(valid_ids)).delete(synchronize_session=False)
        PelanggaranSiswa.query.filter(PelanggaranSiswa.siswa_id.in_(valid_ids)).delete(synchronize_session=False)
        LogbookPKL.query.filter(LogbookPKL.siswa_id.in_(valid_ids)).delete(synchronize_session=False)
        PenempatanPKL.query.filter(PenempatanPKL.siswa_id.in_(valid_ids)).delete(synchronize_session=False)

        # 2. Hapus berkas fisik avatar dan tanda tangan siswa jika ada
        from utils.file_storage import delete_uploaded_file
        for s in target_records:
            if s.foto_profil:
                try:
                    delete_uploaded_file(s.foto_profil)
                except Exception:
                    pass
            db.session.delete(s)

        deleted_count = len(target_records)
        db.session.commit()

        invalidate_face_cache()
        for sid in valid_ids:
            invalidate_account_cache('siswa', sid)
        notify_data_changed("siswa")

        current_u = getattr(request, 'current_user', {})
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=current_u.get('identifier', 'Admin'),
            action='BULK_DELETE_SISWA_PERMANENT',
            target_type='Siswa',
            target_id=f"{deleted_count} siswa",
            keterangan=f"Menghapus permanen {deleted_count} data siswa beserta seluruh riwayat absensi & izin dari basis data"
        )

        return jsonify({
            "success": True,
            "count": deleted_count,
            "message": f"{deleted_count} data siswa berhasil dihapus permanen dari basis data."
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@siswa_bp.route('/api/siswa/<int:id>', methods=['DELETE'])
@token_required
@role_required(['admin'])
def delete_siswa(id):
    siswa = Siswa.query.get(id)
    if not siswa:
        return jsonify({"success": False, "message": "Siswa tidak ditemukan"}), 404
    try:
        nama_siswa = siswa.nama
        nis_siswa = siswa.nis

        # 1. Bersihkan seluruh riwayat foreign key secara berurutan
        AbsensiHarian.query.filter_by(siswa_id=id).delete(synchronize_session=False)
        AbsensiPerpustakaan.query.filter_by(siswa_id=id).delete(synchronize_session=False)
        PengajuanIzin.query.filter_by(siswa_id=id).delete(synchronize_session=False)
        IzinPiket.query.filter_by(siswa_id=id).delete(synchronize_session=False)
        PelanggaranSiswa.query.filter_by(siswa_id=id).delete(synchronize_session=False)
        LogbookPKL.query.filter_by(siswa_id=id).delete(synchronize_session=False)
        PenempatanPKL.query.filter_by(siswa_id=id).delete(synchronize_session=False)

        # 2. Hapus berkas fisik avatar siswa jika ada
        if siswa.foto_profil:
            try:
                from utils.file_storage import delete_uploaded_file
                delete_uploaded_file(siswa.foto_profil)
            except Exception:
                pass

        # 3. Hapus entitas siswa secara permanen dari database
        db.session.delete(siswa)
        db.session.commit()

        invalidate_face_cache()
        invalidate_account_cache('siswa', id)
        notify_data_changed("siswa")

        current_u = getattr(request, 'current_user', {})
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=current_u.get('identifier', 'Admin'),
            action='DELETE_SISWA_PERMANENT',
            target_type='Siswa',
            target_id=id,
            keterangan=f"Menghapus permanen siswa {nama_siswa} (NIS {nis_siswa}) beserta seluruh riwayat terkait dari basis data"
        )

        return jsonify({
            "success": True, 
            "message": f"Data siswa {nama_siswa} ({nis_siswa}) berhasil dihapus permanen dari basis data."
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@siswa_bp.route('/api/cek_siswa_nis/<nis>', methods=['GET'])
@token_required
def cek_siswa_nis(nis):
    nis = str(nis or '').strip()
    current_u = getattr(request, 'current_user', {})
    if current_u.get('role') == 'siswa' and str(current_u.get('identifier')) != str(nis):
        return jsonify({
            "success": False,
            "message": "Akses ditolak: Anda hanya memiliki wewenang untuk memeriksa data akun Anda sendiri."
        }), 403

    siswa = Siswa.query.filter_by(nis=nis).first()
    if not siswa or siswa.is_deleted:
        return jsonify({"success": False, "message": f"Siswa dengan NIS '{nis}' tidak ditemukan atau sudah dimutasi."}), 404
    if getattr(siswa, 'status', 'Aktif') in ['Alumni', 'Mutasi']:
        return jsonify({
            "success": False,
            "message": f"Siswa {siswa.nama} ({siswa.kelas}) sudah berstatus {siswa.status} dan tidak dapat melakukan presensi atau perizinan."
        }), 400
    return jsonify({
        "success": True,
        "siswa": {
            "id": siswa.id,
            "nis": siswa.nis,
            "nisn": siswa.nisn,
            "nama": siswa.nama,
            "kelas": siswa.kelas,
            "status": siswa.status or "Aktif"
        }
    })


# ================= NOTIFIKASI TERPADU SISWA =================

@siswa_bp.route('/api/siswa/notifikasi', methods=['GET'])
@token_required
def get_siswa_notifikasi():
    """
    Mengambil daftar notifikasi terpadu untuk siswa (PJJ, Pelanggaran, E-Slip Meja Piket,
    Kunjungan Perpustakaan, Status Surat Izin/Sakit, Pengingat Presensi Pagi, Keamanan Akun/Wajah).
    """
    current_user = getattr(request, 'current_user', {})
    user_role = current_user.get('role')
    user_id = current_user.get('user_id')

    siswa = None
    if user_role == 'siswa':
        siswa = Siswa.query.get(user_id)
    else:
        siswa_id = request.args.get('siswa_id', type=int)
        nis = request.args.get('nis')
        if siswa_id:
            siswa = Siswa.query.get(siswa_id)
        elif nis:
            siswa = Siswa.query.filter_by(nis=nis).first()

    if not siswa:
        return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404

    now_dt = datetime.now()
    cur_date = now_dt.date()
    cur_date_str = cur_date.strftime("%Y-%m-%d")
    notifikasi = []

    # 1. Mode Pembelajaran Jarak Jauh (PJJ)
    try:
        pjj_active, pjj_info = is_kelas_pjj(siswa.kelas, now_dt)
        if pjj_active:
            cfg = PengaturanPJJ.query.first()
            pjj_id_part = cfg.id if cfg else 1
            waktu_pjj = cfg.updated_at.strftime("%Y-%m-%d %H:%M:%S") if (cfg and cfg.updated_at) else now_dt.strftime("%Y-%m-%d %H:%M:%S")
            notifikasi.append({
                "id": f"pjj-{pjj_id_part}-{cur_date_str}",
                "type": "pjj",
                "category": "info",
                "judul": "Mode Daring (PJJ) Sedang Aktif",
                "pesan": f"Kelas Anda ({siswa.kelas}) terjadwal PJJ ({pjj_info or 'Belajar Dari Rumah'}). Anda diizinkan melakukan presensi mandiri dari rumah tanpa batasan radius sekolah.",
                "waktu": waktu_pjj,
                "badge": "PJJ Aktif",
                "action_url": "/harian",
                "action_label": "Buka Presensi"
            })
    except Exception:
        pass

    # 2. Pengingat Presensi Masuk Pagi (Hari Sekolah, Jam 05:00 - 06:30 WIB)
    try:
        if is_school_day(now_dt) and now_dt.time() >= time(5, 0) and now_dt.time() <= time(7, 30):
            today_start = datetime.combine(cur_date, time.min)
            today_end = datetime.combine(cur_date, time.max)
            absen_today = AbsensiHarian.query.filter(
                AbsensiHarian.siswa_id == siswa.id,
                AbsensiHarian.waktu >= today_start,
                AbsensiHarian.waktu <= today_end
            ).first()

            if not absen_today:
                is_past_gate = now_dt.time() > time(6, 30)
                notifikasi.append({
                    "id": f"reminder-presensi-{cur_date_str}",
                    "type": "presensi",
                    "category": "danger" if is_past_gate else "warning",
                    "judul": "Presensi Masuk Telah Lewat Batas" if is_past_gate else "Pengingat Presensi Pagi",
                    "pesan": "Gerbang batas tepat waktu telah ditutup pukul 06:30 WIB. Segera lakukan presensi kehadiran sekarang." if is_past_gate else "Presensi kehadiran pagi telah dibuka (05:00 - 06:30 WIB). Segera scan wajah sebelum pukul 06:30 WIB agar tidak tercatat terlambat.",
                    "waktu": now_dt.strftime("%Y-%m-%d %H:%M:%S"),
                    "badge": "Terlambat" if is_past_gate else "Presensi Pagi",
                    "action_url": "/harian",
                    "action_label": "Absen Sekarang"
                })
    except Exception:
        pass

    # 3. Catatan Pelanggaran & Apresiasi Prestasi Siswa (Buku Saku) & Milestone Poin (Hanya 7 Hari Terakhir)
    try:
        seven_days_ago = now_dt - timedelta(days=7)
        pelanggaran_records = PelanggaranSiswa.query.filter(
            ((PelanggaranSiswa.siswa_id == siswa.id) | (PelanggaranSiswa.nis == siswa.nis)),
            PelanggaranSiswa.tanggal_waktu >= seven_days_ago,
            PelanggaranSiswa.status_verifikasi == 'Disetujui'
        ).order_by(PelanggaranSiswa.tanggal_waktu.desc()).limit(5).all()

        all_records = PelanggaranSiswa.query.filter(
            ((PelanggaranSiswa.siswa_id == siswa.id) | (PelanggaranSiswa.nis == siswa.nis)),
            PelanggaranSiswa.status_verifikasi == 'Disetujui'
        ).all()

        poin_pelanggaran = sum(int(p.poin or 0) for p in all_records if p.kategori != 'Prestasi')
        poin_prestasi = sum(int(p.poin or 0) for p in all_records if p.kategori == 'Prestasi')
        poin_bersih = max(0, poin_pelanggaran - poin_prestasi)

        # Milestone akumulasi poin SP (Seragam dengan pelanggaran_routes: 30 / 50 / 100)
        if poin_bersih >= 100:
            notifikasi.append({
                "id": f"milestone-sp-100-{siswa.id}",
                "type": "milestone",
                "category": "danger",
                "judul": f"Peringatan Kritis: Akumulasi {poin_bersih} Poin (SP 3 / Sidang Pleno)",
                "pesan": f"Poin pelanggaran Anda mencapai {poin_bersih}. Silakan menghadap Guru BK dan Wali Kelas untuk pembinaan lanjutan.",
                "waktu": pelanggaran_records[0].tanggal_waktu.strftime("%Y-%m-%d %H:%M:%S") if pelanggaran_records else now_dt.strftime("%Y-%m-%d %H:%M:%S"),
                "badge": "SP 3"
            })
        elif poin_bersih >= 50:
            notifikasi.append({
                "id": f"milestone-sp-50-{siswa.id}",
                "type": "milestone",
                "category": "danger",
                "judul": f"Peringatan: {poin_bersih} Poin (SP 2 / Panggilan Orang Tua)",
                "pesan": f"Poin pelanggaran Anda mencapai {poin_bersih}. Wali kelas akan menghubungi orang tua/wali untuk pembinaan.",
                "waktu": pelanggaran_records[0].tanggal_waktu.strftime("%Y-%m-%d %H:%M:%S") if pelanggaran_records else now_dt.strftime("%Y-%m-%d %H:%M:%S"),
                "badge": "SP 2"
            })
        elif poin_bersih >= 30:
            notifikasi.append({
                "id": f"milestone-sp-30-{siswa.id}",
                "type": "milestone",
                "category": "warning",
                "judul": f"Perhatian: {poin_bersih} Poin (SP 1 / Peringatan Wali Kelas)",
                "pesan": f"Poin pelanggaran Anda mencapai {poin_bersih}. Mohon perhatikan kembali tata tertib sekolah.",
                "waktu": pelanggaran_records[0].tanggal_waktu.strftime("%Y-%m-%d %H:%M:%S") if pelanggaran_records else now_dt.strftime("%Y-%m-%d %H:%M:%S"),
                "badge": "SP 1"
            })

        for pel in pelanggaran_records:
            is_prestasi = pel.kategori == 'Prestasi'
            is_terlambat = "terlambat" in (pel.jenis_pelanggaran or "").lower()
            if is_prestasi:
                notifikasi.append({
                    "id": f"prestasi-{pel.id}",
                    "type": "prestasi",
                    "category": "success",
                    "judul": f"Catatan Prestasi (+{pel.poin} Poin)",
                    "pesan": f"{pel.jenis_pelanggaran} — {pel.nama_penanggung_jawab}" + (f". {pel.keterangan}" if pel.keterangan else ""),
                    "waktu": pel.tanggal_waktu.strftime("%Y-%m-%d %H:%M:%S"),
                    "badge": f"+{pel.poin} Prestasi",
                    "poin": pel.poin,
                    "petugas": pel.nama_penanggung_jawab
                })
            else:
                notifikasi.append({
                    "id": f"pelanggaran-{pel.id}",
                    "type": "pelanggaran",
                    "category": "danger" if pel.poin >= 25 else "warning",
                    "judul": f"Keterlambatan (+{pel.poin} Poin)" if is_terlambat else f"Catatan Pelanggaran (+{pel.poin} Poin)",
                    "pesan": f"{pel.jenis_pelanggaran} — {pel.nama_penanggung_jawab}" + (f". {pel.keterangan}" if pel.keterangan else ""),
                    "waktu": pel.tanggal_waktu.strftime("%Y-%m-%d %H:%M:%S"),
                    "badge": f"+{pel.poin} Poin",
                    "poin": pel.poin,
                    "petugas": pel.nama_penanggung_jawab
                })
    except Exception:
        pass

    # 4. Dispensasi Meja Guru Piket Terbaru (3 Hari Terakhir)
    try:
        three_days_ago = now_dt - timedelta(days=3)
        piket_records = IzinPiket.query.filter(
            IzinPiket.siswa_id == siswa.id,
            IzinPiket.created_at >= three_days_ago
        ).order_by(IzinPiket.created_at.desc()).limit(3).all()

        for ip in piket_records:
            notifikasi.append({
                "id": f"piket-{ip.id}",
                "type": "piket",
                "category": "info",
                "judul": f"Surat {ip.tipe} Diterbitkan",
                "pesan": f"Surat {ip.tipe} jam ke-{ip.jam_ke} ({ip.alasan}), disahkan {ip.petugas_piket}.",
                "waktu": ip.created_at.strftime("%Y-%m-%d %H:%M:%S"),
                "badge": ip.tipe,
                "petugas": ip.petugas_piket
            })
    except Exception:
        pass

    # 5. Status Surat Izin / Sakit Mandiri (Aktif / 7 Hari Terakhir)
    try:
        pengajuan_records = PengajuanIzin.query.filter(
            PengajuanIzin.siswa_id == siswa.id,
            (PengajuanIzin.created_at >= seven_days_ago) | (PengajuanIzin.status_pengajuan == 'Menunggu')
        ).order_by(PengajuanIzin.created_at.desc()).limit(5).all()

        for p in pengajuan_records:
            status = p.status_pengajuan
            tgl_rentang = f"{p.tanggal_mulai.strftime('%d/%m/%Y')}–{p.tanggal_selesai.strftime('%d/%m/%Y')}"
            if status == "Disetujui":
                cat = "success"
                judul = f"Pengajuan {p.jenis} Disetujui"
                pesan = f"Pengajuan {p.jenis.lower()} ({tgl_rentang}) disetujui."
            elif status == "Ditolak":
                cat = "danger"
                judul = f"Pengajuan {p.jenis} Ditolak"
                pesan = f"Pengajuan {p.jenis.lower()} ({tgl_rentang}) ditolak."
            else:
                cat = "warning"
                judul = f"Pengajuan {p.jenis} Menunggu"
                pesan = f"Pengajuan {p.jenis.lower()} ({tgl_rentang}) menunggu persetujuan."

            notifikasi.append({
                "id": f"izin-{p.id}",
                "type": "izin",
                "category": cat,
                "judul": judul,
                "pesan": pesan,
                "catatan": p.catatan_guru,
                "waktu": p.created_at.strftime("%Y-%m-%d %H:%M:%S"),
                "badge": p.jenis,
                "status_pengajuan": p.status_pengajuan,
                "tanggal_mulai": p.tanggal_mulai.strftime("%Y-%m-%d"),
                "tanggal_selesai": p.tanggal_selesai.strftime("%Y-%m-%d"),
                "alasan": p.alasan
            })
    except Exception:
        pass

    # 7. Keamanan Akun / Pendaftaran Wajah
    try:
        if not siswa.face_encoding:
            notifikasi.append({
                "id": "akun-face-unregistered",
                "type": "akun",
                "category": "warning",
                "judul": "Data Wajah Belum Terdaftar",
                "pesan": "Data wajah belum terdaftar. Hubungi Admin atau Tata Usaha untuk pendaftaran wajah.",
                "waktu": now_dt.strftime("%Y-%m-%d %H:%M:%S"),
                "badge": "Biometrik",
                "action_url": None,
                "action_label": None
            })
    except Exception:
        pass

    # Urutkan notifikasi dari yang terbaru ke terlama
    notifikasi.sort(key=lambda x: x.get('waktu', ''), reverse=True)

    return jsonify({
        "success": True,
        "total": len(notifikasi),
        "notifikasi": notifikasi
    })


# ================= KENAIKAN KELAS MASSAL & DISPENSASI MEDIS BIOMETRIK =================

@siswa_bp.route('/api/siswa/naik_kelas_massal', methods=['POST'])
@token_required
@role_required(['admin'])
def naik_kelas_massal():
    """
    Endpoint Kenaikan Kelas Massal & Pergantian Tahun Ajaran (Bulk Grade Promotion / Rollover).
    Memungkinkan admin menaikkan kelas seluruh siswa dalam satu rombel sekaligus (misal X PPLG 1 -> XI PPLG 1),
    atau meluluskan tingkat XII menjadi Alumni secara massal.
    """
    data = request.json or {}
    kelas_asal = str(data.get('kelas_asal', '')).strip().upper()
    kelas_tujuan = str(data.get('kelas_tujuan', '')).strip().upper()
    siswa_ids = data.get('siswa_ids', [])
    aksi = str(data.get('aksi', 'naik')).strip().lower()  # 'naik' atau 'lulus'

    if not kelas_asal:
        return jsonify({"success": False, "message": "Kelas asal wajib dipilih."}), 400

    if aksi == 'naik' and not kelas_tujuan:
        return jsonify({"success": False, "message": "Kelas tujuan kenaikan kelas wajib diisi."}), 400

    if aksi == 'naik' and kelas_tujuan != 'ALUMNI':
        if kelas_asal == kelas_tujuan:
            return jsonify({
                "success": False,
                "message": f"Kelas tujuan tidak boleh sama dengan kelas asal ({kelas_asal})."
            }), 400

        # Proteksi tabrakan rombel: Cek apakah kelas_tujuan masih memiliki siswa aktif
        active_in_target = Siswa.query.filter(
            Siswa.kelas == kelas_tujuan,
            (Siswa.is_deleted == False) | (Siswa.is_deleted == None),
            Siswa.status == 'Aktif'
        ).count()

        if active_in_target > 0:
            return jsonify({
                "success": False,
                "message": (
                    f"Gagal memproses: Kelas tujuan '{kelas_tujuan}' masih memiliki {active_in_target} siswa aktif! "
                    f"Untuk mencegah penggabungan rombel permanen, Anda wajib menaikkan/meluluskan siswa kelas '{kelas_tujuan}' "
                    f"terlebih dahulu (Urutan promosi berjenjang: Tingkat XII -> Alumni, Tingkat XI -> XII, lalu Tingkat X -> XI)."
                )
            }), 400

    try:
        query = Siswa.query.filter(
            Siswa.kelas == kelas_asal,
            (Siswa.is_deleted == False) | (Siswa.is_deleted == None),
            Siswa.status == 'Aktif'
        )

        # Jika diberikan filter daftar siswa terpilih (misal mengecualikan siswa yang tinggal kelas)
        if siswa_ids and isinstance(siswa_ids, list) and len(siswa_ids) > 0:
            query = query.filter(Siswa.id.in_(siswa_ids))

        target_students = query.all()
        if not target_students:
            return jsonify({
                "success": False,
                "message": f"Tidak ditemukan siswa aktif di kelas {kelas_asal} untuk diproses."
            }), 404

        count = len(target_students)
        now_dt = now_wib()

        for s in target_students:
            s.is_ketua_kelas = False
            if aksi == 'lulus' or kelas_tujuan == 'ALUMNI':
                s.status = 'Alumni'
                s.tanggal_lulus = now_dt
                s.face_encoding = None
            else:
                s.kelas = kelas_tujuan

        if kelas_tujuan and kelas_tujuan != "ALUMNI":
            from routes.kelas_routes import ensure_master_kelas_exists
            ensure_master_kelas_exists(kelas_tujuan)
        db.session.commit()
        for s in target_students:
            invalidate_account_cache('siswa', s.id)
        invalidate_face_cache()
        notify_data_changed(["siswa", "kelas"])

        current_u = getattr(request, 'current_user', {})
        aksi_desc = f"Kelulusan ({count} siswa menjadi Alumni)" if (aksi == 'lulus' or kelas_tujuan == 'ALUMNI') else f"Kenaikan kelas dari {kelas_asal} ke {kelas_tujuan} ({count} siswa)"
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=current_u.get('identifier', 'Admin'),
            action='KENAIKAN_KELAS_MASSAL',
            target_type='Siswa',
            target_id=f"ROMBEL_{kelas_asal}",
            keterangan=f"Memproses {aksi_desc}"
        )

        return jsonify({
            "success": True,
            "message": f"Berhasil memproses {aksi_desc}.",
            "updated_count": count
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@siswa_bp.route('/api/siswa/<int:id>/medical_exemption', methods=['POST'])
@token_required
@role_required(['admin', 'piket'])
def set_medical_exemption(id):
    """
    Endpoint Pengecualian Medis Khusus Biometrik (Medical Exemption Pass).
    Digunakan untuk siswa dengan kondisi medis (misal: perban luka bakar, pasca operasi wajah/rahang)
    yang untuk sementara waktu tidak dapat dideteksi oleh algoritma face recognition.
    """
    siswa = Siswa.query.get(id)
    if not siswa:
        return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404

    data = request.json or {}
    exempt_until_str = data.get('exempt_until')  # "YYYY-MM-DD" or None to clear
    alasan = str(data.get('alasan', '')).strip()

    try:
        if exempt_until_str:
            exempt_date = datetime.strptime(exempt_until_str, "%Y-%m-%d").date()
            siswa.medical_exemption_until = exempt_date
            siswa.medical_exemption_alasan = alasan or "Dispensasi medis biometrik wajah disetujui sekolah"
            status_msg = f"Dispensasi medis wajah aktif hingga {exempt_date.strftime('%d/%m/%Y')}."
        else:
            siswa.medical_exemption_until = None
            siswa.medical_exemption_alasan = None
            status_msg = "Dispensasi medis wajah berhasil dinonaktifkan."

        db.session.commit()
        invalidate_face_cache(siswa.id)
        invalidate_account_cache('siswa', siswa.id)
        notify_data_changed("siswa")

        current_u = getattr(request, 'current_user', {})
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'piket'),
            user_name=current_u.get('identifier', 'Petugas'),
            action='DISPENSASI_MEDIS_BIOMETRIK',
            target_type='Siswa',
            target_id=str(siswa.id),
            keterangan=f"Mengatur dispensasi medis wajah siswa {siswa.nama} ({siswa.nis}): {status_msg}"
        )

        return jsonify({
            "success": True,
            "message": f"{status_msg} ({siswa.nama} - {siswa.kelas})",
            "data": siswa.to_dict()
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@siswa_bp.route('/api/siswa/privacy_consent', methods=['POST'])
@token_required
def set_privacy_consent():
    """
    Endpoint perekaman bukti persetujuan pemrosesan data biometrik & data pribadi
    sesuai amanat UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP Pasal 22 & 25).
    """
    current_u = getattr(request, 'current_user', {}) or {}
    role = current_u.get('role')
    user_id = current_u.get('user_id')

    if role not in ['siswa', 'admin', 'piket']:
        return jsonify({"success": False, "message": "Persetujuan privasi biometrik hanya dapat dicatat oleh siswa atau staf berwenang."}), 403

    target_siswa_id = user_id if role == 'siswa' else (request.json or {}).get('siswa_id')
    if not target_siswa_id:
        return jsonify({"success": False, "message": "Parameter siswa_id wajib diisi untuk pencatatan oleh staf."}), 400

    siswa = Siswa.query.get(target_siswa_id)
    if not siswa:
        return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404

    try:
        from utils.helpers import now_wib
        now = now_wib()
        siswa.privacy_consent_at = now
        db.session.commit()
        invalidate_account_cache('siswa', siswa.id)

        actor_name = current_u.get('identifier', 'Admin') if role != 'siswa' else siswa.nama
        record_audit_log(
            user_id=current_u.get('user_id', siswa.id),
            role=role,
            user_name=actor_name,
            action='BIOMETRIC_PRIVACY_CONSENT',
            target_type='Siswa',
            target_id=str(siswa.id),
            keterangan=f"Persetujuan pemrosesan biometrik wajah siswa {siswa.nama} ({siswa.nis}) diverifikasi oleh {role} (UU PDP Pasal 22 & 25)"
        )

        return jsonify({
            "success": True,
            "message": "Persetujuan pemrosesan data biometrik berhasil dicatat sesuai UU PDP.",
            "data": {
                "privacy_consent_at": now.strftime("%Y-%m-%d %H:%M:%S"),
                "has_privacy_consent": True
            }
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e, "Gagal mencatat persetujuan privasi. Silakan coba lagi.")


# ================= KETUA & WAKIL/SEKRETARIS KELAS (MAKS 2 PER KELAS, READ-ONLY) =================

@siswa_bp.route('/api/siswa/<int:id>/ketua_kelas', methods=['PATCH'])
@token_required
@role_required(['admin'])
def set_ketua_kelas(id):
    """
    Menetapkan atau melepas hak akses pemantau kehadiran kelas (Ketua / Wakil / Sekretaris Kelas).
    Batas maksimal: 2 siswa aktif per kelas.
    """
    siswa = Siswa.query.get(id)
    if not siswa or getattr(siswa, 'is_deleted', False):
        return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404

    if getattr(siswa, 'status', 'Aktif') != 'Aktif':
        return jsonify({"success": False, "message": "Hanya siswa berstatus Aktif yang dapat ditetapkan sebagai Ketua / Wakil Kelas."}), 400

    data = request.json or {}
    next_val = bool(data.get('is_ketua_kelas', False))

    try:
        if next_val:
            # Cegah race condition TOCTOU batas maks 2 pengurus per kelas di bawah 16 threads Waitress (AUD-10)
            if db.engine.dialect.name == 'postgresql':
                db.session.execute(
                    db.text("SELECT pg_advisory_xact_lock(hashtext(:lock_key))"),
                    {"lock_key": f"ketua_kelas:{siswa.kelas}"}
                )
            existing_count = Siswa.query.filter(
                Siswa.kelas == siswa.kelas,
                Siswa.is_ketua_kelas == True,
                Siswa.id != siswa.id,
                (Siswa.status == 'Aktif') | (Siswa.status == None),
                (Siswa.is_deleted == False) | (Siswa.is_deleted == None),
            ).count()
            if existing_count >= 2:
                return jsonify({
                    "success": False,
                    "message": f"Kelas {siswa.kelas} sudah memiliki 2 pengurus (Ketua & Wakil/Sekretaris). Lepas salah satu terlebih dahulu."
                }), 400

        siswa.is_ketua_kelas = next_val
        db.session.commit()
        invalidate_account_cache('siswa', siswa.id)
        notify_data_changed("siswa")

        current_u = getattr(request, 'current_user', {}) or {}
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=current_u.get('identifier', 'Admin'),
            action='SET_KETUA_KELAS' if next_val else 'UNSET_KETUA_KELAS',
            target_type='Siswa',
            target_id=str(siswa.id),
            keterangan=f"{'Menetapkan' if next_val else 'Melepas'} {siswa.nama} ({siswa.kelas}) sebagai pengurus pemantau kehadiran kelas"
        )

        msg = (
            f"{siswa.nama} berhasil ditetapkan sebagai Ketua / Wakil Kelas {siswa.kelas}."
            if next_val
            else f"Status Ketua / Wakil Kelas pada {siswa.nama} ({siswa.kelas}) berhasil dilepas."
        )
        return jsonify({
            "success": True,
            "message": msg,
            "siswa": siswa.to_dict()
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@siswa_bp.route('/api/siswa/kelas/kehadiran_hari_ini', methods=['GET'])
@token_required
@role_required(['siswa'])
def get_kelas_kehadiran_hari_ini():
    """
    Endpoint khusus Ketua / Wakil Ketua Kelas (Read-Only & Anti-IDOR):
    Hanya menampilkan status kehadiran hari ini untuk teman satu kelasnya sendiri,
    tanpa membocorkan alasan izin medis, koordinat GPS, atau poin pelanggaran.
    """
    current_u = getattr(request, 'current_user', {}) or {}
    user_id = current_u.get('user_id')

    siswa = Siswa.query.get(user_id)
    if not siswa or getattr(siswa, 'is_deleted', False) or getattr(siswa, 'status', 'Aktif') != 'Aktif':
        return jsonify({"success": False, "message": "Akun siswa tidak aktif."}), 403

    if not getattr(siswa, 'is_ketua_kelas', False):
        return jsonify({
            "success": False,
            "message": "Akses ditolak: fitur ini khusus untuk Ketua atau Wakil/Sekretaris Kelas."
        }), 403

    today = today_wib()
    start_today = datetime.combine(today, time.min)
    end_today = datetime.combine(today, time.max)

    classmates = Siswa.query.filter(
        Siswa.kelas == siswa.kelas,
        (Siswa.status == 'Aktif') | (Siswa.status == None),
        (Siswa.is_deleted == False) | (Siswa.is_deleted == None),
    ).order_by(Siswa.nama.asc()).all()

    classmate_ids = [s.id for s in classmates]
    absensi_rows = []
    if classmate_ids:
        absensi_rows = AbsensiHarian.query.filter(
            AbsensiHarian.siswa_id.in_(classmate_ids),
            AbsensiHarian.waktu >= start_today,
            AbsensiHarian.waktu <= end_today
        ).order_by(AbsensiHarian.waktu.asc()).all()

    absen_map = {}
    for ab in absensi_rows:
        if ab.siswa_id not in absen_map:
            absen_map[ab.siswa_id] = ab

    daftar = []
    tepat_count = 0
    telat_count = 0
    izin_sakit_count = 0
    alpa_count = 0
    belum_count = 0

    for m in classmates:
        ab = absen_map.get(m.id)
        if not ab:
            status_label = "Belum Presensi"
            kategori = "belum"
            jam_masuk = None
            belum_count += 1
        else:
            st = ab.status or ""
            status_label = st
            jam_masuk = ab.waktu.strftime("%H:%M") if ab.waktu else None
            if 'Tepat Waktu' in st or 'Dispensasi' in st:
                kategori = "hadir"
                tepat_count += 1
            elif 'Terlambat' in st:
                kategori = "hadir"
                telat_count += 1
            elif st in ('Sakit', 'Izin'):
                kategori = "izin"
                izin_sakit_count += 1
                jam_masuk = None
            elif st == 'Alpa':
                kategori = "alpa"
                alpa_count += 1
                jam_masuk = None
            else:
                kategori = "hadir"
                tepat_count += 1

        daftar.append({
            "id": m.id,
            "nis": m.nis,
            "nama": m.nama,
            "is_ketua_kelas": bool(getattr(m, 'is_ketua_kelas', False)),
            "status": status_label,
            "kategori": kategori,
            "jam_masuk": jam_masuk,
        })

    return jsonify({
        "success": True,
        "kelas": siswa.kelas,
        "tanggal": today.strftime("%Y-%m-%d"),
        "ringkasan": {
            "total": len(classmates),
            "hadir": tepat_count + telat_count,
            "tepat_waktu": tepat_count,
            "terlambat": telat_count,
            "izin_sakit": izin_sakit_count,
            "alpa": alpa_count,
            "belum": belum_count,
        },
        "daftar": daftar,
    })



