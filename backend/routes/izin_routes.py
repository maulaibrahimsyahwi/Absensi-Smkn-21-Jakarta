import os
from utils.response_utils import api_internal_error
import uuid
import base64
from datetime import datetime, time, timedelta, date
from flask import Blueprint, request, jsonify, send_from_directory, current_app
from sqlalchemy.orm import joinedload
from config import BASE_DIR
from models import db, Siswa, AbsensiHarian, PengajuanIzin, PengaturanJadwal
from utils.auth_middleware import token_required, role_required
from utils.audit_trail import record_audit_log
from utils.helpers import is_school_day, get_holiday_status
from utils.realtime_bus import notify_data_changed

izin_bp = Blueprint('izin', __name__)

UPLOAD_SURAT_DIR = os.path.join(BASE_DIR, 'static', 'uploads', 'surat')
os.makedirs(UPLOAD_SURAT_DIR, exist_ok=True)

from utils.file_storage import save_base64_file

def save_base64_surat(base64_str, folder=UPLOAD_SURAT_DIR, prefix='surat', watermark_text=None):
    """
    Menyimpan data URI base64 ke berkas file fisik di disk server.
    Mengembalikan path relatif URL untuk disimpan di database (misal: /static/uploads/surat/surat_xxx.jpg).
    Menyematkan watermark proteksi konteks SMKN 21 otomatis untuk kepatuhan UU PDP No. 27/2022.
    """
    if watermark_text is None:
        watermark_text = f"HANYA UNTUK VERIFIKASI IZIN SMKN 21 - {datetime.now().strftime('%d/%m/%Y')}"
    return save_base64_file(base64_str, subfolder='surat', prefix=prefix, watermark_text=watermark_text)

# ================= PENGAJUAN IZIN & SAKIT (PORTAL MANDIRI & VERIFIKASI) =================

@izin_bp.route('/api/pengajuan_izin', methods=['POST'])
@token_required
def submit_pengajuan_izin():
    data = request.json or {}
    nis = str(data.get('nis', '')).strip()
    jenis = str(data.get('jenis', '')).strip()  # "Sakit" atau "Izin"
    tgl_mulai_str = str(data.get('tanggal_mulai', '')).strip()
    tgl_selesai_str = str(data.get('tanggal_selesai', '')).strip()
    alasan = str(data.get('alasan', '')).strip()
    surat_bukti = data.get('surat_bukti')  # base64 data uri string
    latitude = data.get('latitude')
    longitude = data.get('longitude')
    lokasi_teks = data.get('lokasi_teks')

    try:
        if latitude is not None and latitude != '':
            latitude = float(latitude)
        else:
            latitude = None
        if longitude is not None and longitude != '':
            longitude = float(longitude)
        else:
            longitude = None
    except (ValueError, TypeError):
        latitude = None
        longitude = None

    if not nis:
        return jsonify({"success": False, "message": "NIS siswa wajib diisi."}), 400
    
    siswa = Siswa.query.filter_by(nis=nis).first()
    if not siswa:
        return jsonify({"success": False, "message": f"Siswa dengan NIS '{nis}' tidak ditemukan dalam database."}), 404

    # Proteksi Anti-Impersonasi: Siswa hanya boleh mengajukan izin untuk dirinya sendiri
    current_user = getattr(request, 'current_user', {})
    if current_user.get('role') == 'siswa':
        if str(siswa.id) != str(current_user.get('user_id')) and str(siswa.nis) != str(current_user.get('identifier', '')):
            return jsonify({
                "success": False,
                "message": "Akses ditolak: Anda hanya dapat mengajukan perizinan atas nama akun Anda sendiri."
            }), 403

    if getattr(siswa, 'status', 'Aktif') == 'Alumni':
        return jsonify({
            "success": False,
            "message": f"Siswa {siswa.nama} ({siswa.kelas}) sudah berstatus Alumni / Lulus dan tidak dapat mengajukan perizinan."
        }), 400

    if not siswa.face_encoding:
        return jsonify({
            "success": False,
            "message": "Pengajuan izin ditolak: Akun Anda belum terdaftar biometrik wajah resmi. Perekaman biometrik wajah wajib dilakukan melalui Administrator / Tata Usaha Sekolah terlebih dahulu."
        }), 403

    if jenis not in ["Sakit", "Izin", "Dispensasi"]:
        return jsonify({"success": False, "message": "Jenis pengajuan harus 'Sakit', 'Izin', atau 'Dispensasi'."}), 400

    if not tgl_mulai_str or not tgl_selesai_str:
        return jsonify({"success": False, "message": "Tanggal mulai dan selesai harus diisi."}), 400

    try:
        tgl_mulai = datetime.strptime(tgl_mulai_str, "%Y-%m-%d").date()
        tgl_selesai = datetime.strptime(tgl_selesai_str, "%Y-%m-%d").date()
    except ValueError:
        return jsonify({"success": False, "message": "Format tanggal tidak valid. Gunakan format YYYY-MM-DD."}), 400

    if tgl_selesai < tgl_mulai:
        return jsonify({"success": False, "message": "Tanggal selesai tidak boleh sebelum tanggal mulai."}), 400

    if (tgl_selesai - tgl_mulai).days > 30:
        return jsonify({"success": False, "message": "Rentang tanggal pengajuan izin maksimal 30 hari."}), 400

    # Batasi tanggal mundur (backdate): maksimal H-3 dari hari ini
    today_date = date.today()
    if tgl_mulai < today_date - timedelta(days=3):
        return jsonify({
            "success": False,
            "message": "Pengajuan izin tidak dapat diajukan mundur lebih dari 3 hari yang lalu (maksimal H-3)."
        }), 400

    # Pastikan terdapat minimal satu hari sekolah efektif dalam rentang pengajuan
    cur_check = tgl_mulai
    has_school_day = False
    while cur_check <= tgl_selesai:
        check_dt = datetime.combine(cur_check, time(8, 0, 0))
        h_st = get_holiday_status(check_dt)
        if h_st.get("is_school_day"):
            has_school_day = True
            break
        cur_check += timedelta(days=1)

    if not has_school_day:
        return jsonify({
            "success": False,
            "message": "Rentang tanggal pengajuan izin tidak memiliki hari sekolah efektif (seluruhnya jatuh pada hari libur atau akhir pekan)."
        }), 400

    if not alasan:
        return jsonify({"success": False, "message": "Alasan / keterangan ketidakhadiran wajib diisi."}), 400

    MAX_ALASAN_LENGTH = 200
    if len(alasan) > MAX_ALASAN_LENGTH:
        return jsonify({
            "success": False,
            "message": f"Alasan ketidakhadiran terlalu panjang (maksimal {MAX_ALASAN_LENGTH} karakter, terisi {len(alasan)} karakter)."
        }), 400

    # Validasi Wajib Foto Surat Keterangan / Bukti
    if not surat_bukti:
        bukti_label = "Surat Keterangan Dokter / Resep Obat" if jenis == "Sakit" else "Surat Permohonan Izin dari Orang Tua"
        return jsonify({
            "success": False,
            "message": f"Foto Surat Keterangan / Bukti wajib dilampirkan ({bukti_label}). Harap unggah foto bukti dokumen Anda."
        }), 400

    # Validasi Wajib GPS
    if latitude is None or longitude is None:
        return jsonify({
            "success": False,
            "message": "Titik koordinat lokasi GPS wajib disertakan saat mengajukan surat izin / sakit. Harap aktifkan sensor lokasi (GPS) pada perangkat Anda."
        }), 400

    tanda_tangan_siswa = data.get('tanda_tangan_siswa')
    if not tanda_tangan_siswa:
        return jsonify({
            "success": False,
            "message": "Siswa wajib membubuhkan tanda tangan digital pada surat pengajuan izin / sakit."
        }), 400

    try:
        # Simpan foto surat keterangan fisik di folder disk server (menghemat RAM & database)
        file_path_surat = save_base64_surat(surat_bukti, prefix=f"surat_{siswa.nis}")
        if not file_path_surat:
            return jsonify({
                "success": False,
                "message": "Format atau isi berkas Surat Bukti tidak valid! Hanya berkas gambar asli (JPG/PNG/WEBP) atau PDF resmi (maksimal 3 MB) yang diizinkan."
            }), 400

        saved_ttd = save_base64_file(tanda_tangan_siswa, subfolder='signatures', prefix=f"sig_izin_{siswa.nis}")
        if not saved_ttd:
            return jsonify({
                "success": False,
                "message": "Format tanda tangan digital tidak valid (wajib citra PNG/JPG maksimal 250 KB)."
            }), 400

        pengajuan = PengajuanIzin(
            siswa_id=siswa.id,
            kelas=siswa.kelas,
            jenis=jenis,
            tanggal_mulai=tgl_mulai,
            tanggal_selesai=tgl_selesai,
            alasan=alasan,
            surat_bukti=file_path_surat,
            tanda_tangan_siswa=saved_ttd,
            latitude=latitude,
            longitude=longitude,
            lokasi_teks=lokasi_teks,
            status_pengajuan="Menunggu"
        )
        db.session.add(pengajuan)
        db.session.commit()
        notify_data_changed("izin")

        # Kirim Web Push Notification ke Guru Piket & Admin yang mengaktifkan notifikasi
        try:
            from utils.push_service import send_push_broadcast
            send_push_broadcast(
                title=f"Pengajuan {jenis} Baru",
                body=f"{siswa.nama} ({siswa.kelas}) mengajukan {jenis} untuk diverifikasi.",
                role="piket",
                url="/portal-piket",
                tag="pengajuan-izin-baru",
            )
            send_push_broadcast(
                title=f"Pengajuan {jenis} Baru",
                body=f"{siswa.nama} ({siswa.kelas}) mengajukan {jenis} untuk diverifikasi.",
                role="admin",
                url="/dashboard?tab=verifikasi_izin",
                tag="pengajuan-izin-baru",
            )
        except Exception as push_err:
            current_app.logger.warning(f"Push notification skipped for new izin: {push_err}")

        return jsonify({
            "success": True,
            "message": f"Pengajuan {jenis} atas nama {siswa.nama} ({siswa.kelas}) berhasil dikirim dan sedang menunggu verifikasi guru.",
            "data": pengajuan.to_dict()
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@izin_bp.route('/api/pengajuan_izin', methods=['GET'])
@token_required
@role_required(['piket', 'admin'])
def get_pengajuan_izin():
    status = request.args.get('status')
    include_sig = request.args.get('include_signature', '').strip().lower() in ['1', 'true']
    query = PengajuanIzin.query.options(joinedload(PengajuanIzin.siswa))
    if status and status != 'ALL':
        query = query.filter_by(status_pengajuan=status)
    pengajuan_list = query.order_by(PengajuanIzin.created_at.desc()).all()
    return jsonify([p.to_dict(include_signature=include_sig) for p in pengajuan_list])


@izin_bp.route('/api/pengajuan_izin/<int:id>', methods=['GET'])
@token_required
@role_required(['piket', 'admin', 'siswa'])
def get_single_pengajuan_izin(id):
    """Mengambil rincian pengajuan izin dengan validasi kepemilikan ketat (Anti-IDOR)."""
    pengajuan = PengajuanIzin.query.options(joinedload(PengajuanIzin.siswa)).filter_by(id=id).first()
    if not pengajuan:
        return jsonify({"success": False, "message": "Data pengajuan tidak ditemukan."}), 404

    current_u = getattr(request, 'current_user', {})
    role = str(current_u.get('role', '')).lower()
    user_id = current_u.get('user_id')

    # FIX IDOR-01: Siswa hanya diizinkan melihat pengajuan miliknya sendiri
    if role == 'siswa' and str(pengajuan.siswa_id) != str(user_id):
        return jsonify({
            "success": False,
            "message": "Akses ditolak: Anda tidak memiliki izin untuk melihat dokumen medis/perizinan siswa lain."
        }), 403

    return jsonify({"success": True, "data": pengajuan.to_dict(include_signature=True)})


@izin_bp.route('/api/pengajuan_izin/<int:id>/verifikasi', methods=['POST'])
@token_required
@role_required(['piket', 'admin'])
def verifikasi_pengajuan_izin(id):
    pengajuan = PengajuanIzin.query.get(id)
    if not pengajuan:
        return jsonify({"success": False, "message": "Data pengajuan tidak ditemukan."}), 404

    data = request.json or {}
    raw_aksi = str(data.get('aksi', '')).strip()
    catatan = str(data.get('catatan', '')).strip()

    if raw_aksi.upper() in ["SETUJUI", "DISETUJUI"]:
        aksi = "Disetujui"
    elif raw_aksi.upper() in ["TOLAK", "DITOLAK"]:
        aksi = "Ditolak"
    else:
        return jsonify({"success": False, "message": "Aksi harus 'Disetujui' atau 'Ditolak'."}), 400

    if pengajuan.status_pengajuan != "Menunggu":
        return jsonify({
            "success": False,
            "message": f"Pengajuan izin ini sudah diverifikasi sebelumnya ({pengajuan.status_pengajuan})."
        }), 400

    try:
        # Klaim transisi status secara atomik (anti-TOCTOU race condition di 16 threads Waitress / AUD-10)
        claimed = db.session.query(PengajuanIzin).filter(
            PengajuanIzin.id == pengajuan.id,
            PengajuanIzin.status_pengajuan == "Menunggu"
        ).update(
            {"status_pengajuan": aksi, "catatan_guru": catatan},
            synchronize_session=False
        )
        if claimed != 1:
            db.session.rollback()
            return jsonify({
                "success": False,
                "message": "Pengajuan izin ini sudah diverifikasi oleh petugas lain secara bersamaan."
            }), 409
        db.session.refresh(pengajuan)

        # Jika disetujui, generasikan rekaman AbsensiHarian untuk rentang tanggal tersebut (HANYA pada hari sekolah aktif)
        if aksi == "Disetujui":
            cfg = PengaturanJadwal.query.first()
            curr_ta = cfg.tahun_ajaran if cfg and cfg.tahun_ajaran else "2026/2027"
            curr_sem = cfg.semester if cfg and cfg.semester else "Ganjil"

            curr = pengajuan.tanggal_mulai
            while curr <= pengajuan.tanggal_selesai:
                # Validasi: Akhir pekan (Sabtu/Minggu) dan Hari Libur Nasional TIDAK digenerate presensi
                if is_school_day(curr):
                    start_day = datetime.combine(curr, time.min)
                    end_day = datetime.combine(curr, time.max)
                    
                    # Cek apakah sudah ada presensi harian untuk siswa di hari ini
                    existing = AbsensiHarian.query.filter(
                        AbsensiHarian.siswa_id == pengajuan.siswa_id,
                        AbsensiHarian.waktu >= start_day,
                        AbsensiHarian.waktu <= end_day
                    ).first()

                    if existing:
                        # Hanya perbarui jika status sebelumnya adalah 'Alpa' (jangan timpa kehadiran fisik Tepat Waktu/Terlambat)
                        if "Alpa" in (existing.status or ""):
                            existing.status = pengajuan.jenis
                            if not existing.tahun_ajaran:
                                existing.tahun_ajaran = curr_ta
                            if not existing.semester:
                                existing.semester = curr_sem
                    else:
                        absensi_baru = AbsensiHarian(
                            siswa_id=pengajuan.siswa_id,
                            kelas=pengajuan.kelas or (pengajuan.siswa.kelas if pengajuan.siswa else None),
                            waktu=datetime.combine(curr, time(7, 0, 0)),
                            status=pengajuan.jenis,
                            tahun_ajaran=curr_ta,
                            semester=curr_sem,
                            sumber="surat_izin"
                        )
                        db.session.add(absensi_baru)
                
                curr += timedelta(days=1)

        db.session.commit()
        notify_data_changed("izin")
        notify_data_changed("presensi")

        # Kirim Web Push Notification ke Siswa
        try:
            from utils.push_service import send_push_to_user
            send_push_to_user(
                user_id=pengajuan.siswa_id,
                role='siswa',
                title=f"Pengajuan Izin {aksi}",
                body=f"Pengajuan izin {pengajuan.jenis} Anda telah {aksi.lower()} oleh Guru Piket.",
                url="/portal-siswa",
                tag="pengajuan-izin"
            )
        except Exception as push_err:
            current_app.logger.warning(f"Push notification skipped for izin: {push_err}")

        # Catat jejak audit aktivitas verifikasi izin
        current_u = getattr(request, 'current_user', {})
        siswa_nama = getattr(pengajuan.siswa, 'nama', 'Siswa') if pengajuan.siswa else "Siswa"
        siswa_nis = getattr(pengajuan.siswa, 'nis', '-') if pengajuan.siswa else "-"
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'piket'),
            user_name=current_u.get('identifier', 'Guru Piket'),
            action='VERIFIKASI_IZIN',
            target_type='PengajuanIzin',
            target_id=pengajuan.id,
            keterangan=f"{aksi} pengajuan {pengajuan.jenis} siswa {siswa_nama} ({siswa_nis}). Catatan: {catatan or '-'}"
        )

        return jsonify({
            "success": True,
            "message": f"Pengajuan {pengajuan.jenis} siswa {siswa_nama} berhasil di-{aksi.lower()}.",
            "data": pengajuan.to_dict()
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@izin_bp.route('/api/pengajuan_izin/dokumen/<path:filename>', methods=['GET'])
@token_required
def get_dokumen_surat(filename):
    """
    Endpoint terproteksi untuk mengambil berkas surat izin dokter/orang tua (UU PDP).
    Hanya dapat diakses oleh Admin/Piket atau Siswa pemilik surat.
    """
    current_u = getattr(request, 'current_user', {})
    role = str(current_u.get('role', '')).lower()
    safe_fname = os.path.basename(filename)  # Cegah path traversal & wildcard injection
    expected_path = f"/static/uploads/surat/{safe_fname}"

    response = None
    if role in ['admin', 'piket', 'staf']:
        response = send_from_directory(UPLOAD_SURAT_DIR, safe_fname)
    elif role == 'siswa':
        siswa_id = current_u.get('user_id')
        owned = PengajuanIzin.query.filter(
            PengajuanIzin.siswa_id == siswa_id,
            (PengajuanIzin.surat_bukti == expected_path) | (PengajuanIzin.surat_bukti.like(f"%{safe_fname}%"))
        ).first()
        if owned:
            response = send_from_directory(UPLOAD_SURAT_DIR, safe_fname)
        else:
            return jsonify({
                "success": False,
                "message": "Akses ditolak: Dokumen medis ini dilindungi UU PDP dan hanya dapat diakses oleh pemiliknya."
            }), 403
    else:
        return jsonify({"success": False, "message": "Akses ditolak."}), 403

    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['Content-Security-Policy'] = "default-src 'none'"
    response.headers['Cache-Control'] = 'private, no-cache, no-store, must-revalidate'
    return response


@izin_bp.route('/api/izin/<int:id>/lampiran', methods=['GET'])
@izin_bp.route('/api/pengajuan_izin/<int:id>/lampiran', methods=['GET'])
@token_required
def get_lampiran_izin(id):
    """
    Endpoint Akses Lampiran Medis / Surat Dokter Resmi Berbasis ID Pengajuan (Kepatuhan UU PDP No. 27/2022).
    Mencegah kebocoran data kesehatan siswa ke pihak ketiga atau siswa lain.
    """
    pengajuan = PengajuanIzin.query.get(id)
    if not pengajuan:
        return jsonify({"success": False, "message": "Data pengajuan izin tidak ditemukan."}), 404

    if not pengajuan.surat_bukti:
        return jsonify({"success": False, "message": "Surat bukti lampiran tidak tersedia."}), 404

    current_u = getattr(request, 'current_user', {})
    role = str(current_u.get('role', '')).lower()
    user_id = current_u.get('user_id')

    # Validasi Hak Akses (Prinsip Need-to-Know UU PDP)
    is_authorized = (role in ['admin', 'piket', 'staf']) or (role == 'siswa' and user_id == pengajuan.siswa_id)
    if not is_authorized:
        return jsonify({
            "success": False,
            "message": "Akses Ditolak: Dokumen medis dan surat dokter ini diklasifikasikan sebagai data pribadi spesifik kesehatan yang dilindungi UU Perlindungan Data Pribadi (UU PDP)."
        }), 403

    # Jika file fisik tersimpan di disk
    surat_str = str(pengajuan.surat_bukti).strip()
    if surat_str.startswith('/static/uploads/surat/'):
        fname = os.path.basename(surat_str)
        resp = send_from_directory(UPLOAD_SURAT_DIR, fname)
        resp.headers['X-Content-Type-Options'] = 'nosniff'
        resp.headers['Content-Security-Policy'] = "default-src 'none'"
        resp.headers['Cache-Control'] = 'private, no-cache, no-store, must-revalidate'
        return resp

    # Jika base64 data uri
    return jsonify({
        "success": True,
        "surat_bukti": surat_str
    })


