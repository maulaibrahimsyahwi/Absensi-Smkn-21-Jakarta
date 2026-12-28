import json
from datetime import datetime, date
from flask import Blueprint, request, jsonify
from models import db, PengaturanPJJ, Siswa
from utils.auth_middleware import token_required, role_required
from utils.helpers import is_kelas_pjj, get_holiday_status, is_school_day, invalidate_school_config_cache
from utils.realtime_bus import notify_data_changed
from utils.audit_trail import record_audit_log
from utils.response_utils import api_internal_error

pjj_bp = Blueprint('pjj', __name__)

# Daftar kelas resmi SMKN 21 Jakarta (Kurikulum Merdeka)
DAFTAR_KELAS_RESMI = [
    "X PPLG 1", "X PPLG 2", "XI PPLG 1", "XI PPLG 2", "XII PPLG 1", "XII PPLG 2",
    "X AKL 1", "X AKL 2", "XI AKL 1", "XI AKL 2", "XII AKL 1", "XII AKL 2",
    "X MPLB 1", "X MPLB 2", "XI MPLB 1", "XI MPLB 2", "XII MPLB 1", "XII MPLB 2",
    "X BR 1", "X BR 2", "XI BR 1", "XI BR 2", "XII BR 1", "XII BR 2"
]


def get_or_create_pjj_config():
    """Mengambil atau menginisialisasi baris konfigurasi PJJ (singleton)."""
    cfg = PengaturanPJJ.query.first()
    if not cfg:
        cfg = PengaturanPJJ(
            is_active=False,
            tipe_lingkup="tingkat",
            tingkat_aktif=json.dumps([]),
            kelas_aktif=json.dumps([]),
            keterangan="Normal PTM",
            updated_by="Sistem"
        )
        db.session.add(cfg)
        db.session.commit()
    return cfg


@pjj_bp.route('/api/pjj/status', methods=['GET'])
def get_pjj_status():
    """
    Mengambil status konfigurasi PJJ terkini beserta metadata tingkat dan kelas.
    Dapat diakses publik (termasuk oleh antarmuka presensi siswa dan kiosk).
    """
    try:
        cfg = get_or_create_pjj_config()
        now_dt = datetime.now()
        cur_date = now_dt.date()

        # Cek apakah konfigurasi secara kalender aktif hari ini
        is_active_today = cfg.is_active
        if is_active_today:
            if cfg.tanggal_mulai and cur_date < cfg.tanggal_mulai:
                is_active_today = False
            if cfg.tanggal_selesai and cur_date > cfg.tanggal_selesai:
                is_active_today = False
            # Jika hari ini libur sekolah atau akhir pekan, PJJ otomatis tidak aktif
            if not is_school_day(now_dt):
                is_active_today = False

        data = cfg.to_dict()
        data['is_active_today'] = is_active_today
        data['daftar_kelas_tersedia'] = DAFTAR_KELAS_RESMI
        data['tingkat_tersedia'] = ["X", "XI", "XII"]

        return jsonify({
            "success": True,
            "data": data
        })
    except Exception as e:
        return api_internal_error(e, "Gagal mengambil status PJJ. Silakan coba lagi.")


@pjj_bp.route('/api/pjj/cek_siswa', methods=['GET'])
@token_required
def cek_siswa_pjj():
    """
    Memeriksa apakah siswa atau kelas tertentu diizinkan melakukan presensi dari rumah (PJJ) hari ini.
    Query params:
    - siswa_id: ID siswa
    - kelas: Nama kelas siswa
    """
    current_user = getattr(request, 'current_user', {})
    user_role = str(current_user.get('role', '')).lower()
    user_id = current_user.get('user_id')

    siswa_id = request.args.get('siswa_id')
    kelas_str = request.args.get('kelas', '')

    # Anti-IDOR: Siswa hanya diizinkan memeriksa status PJJ akunnya sendiri
    if user_role == 'siswa':
        if siswa_id and str(siswa_id) != str(user_id):
            return jsonify({
                "success": False,
                "message": "Akses ditolak: Siswa hanya diperbolehkan memeriksa status PJJ miliknya sendiri."
            }), 403
        s = Siswa.query.get(user_id)
        kelas_str = s.kelas if s else ''
    elif siswa_id and not kelas_str:
        s = Siswa.query.get(siswa_id)
        if s:
            kelas_str = s.kelas

    pjj_active, pjj_info = is_kelas_pjj(kelas_str)
    return jsonify({
        "success": True,
        "kelas": kelas_str,
        "is_pjj": pjj_active,
        "keterangan": pjj_info
    })


@pjj_bp.route('/api/pjj/settings', methods=['POST'])
@token_required
@role_required(['admin'])
def update_pjj_settings():
    """
    Memperbarui konfigurasi Mode PJJ (Pembelajaran Jarak Jauh).
    Hanya dapat diakses secara eksklusif oleh Admin Sekolah.
    """
    data = request.json or {}
    current_user = getattr(request, 'current_user', {})
    updater_name = current_user.get('nama') or current_user.get('identifier') or 'Petugas'

    raw_active = data.get('is_active', False)
    if isinstance(raw_active, str):
        is_active = raw_active.strip().lower() in ('1', 'true', 'yes', 'on')
    else:
        is_active = bool(raw_active)
    tipe_lingkup = str(data.get('tipe_lingkup', 'tingkat')).strip().lower()
    if tipe_lingkup not in ['semua', 'tingkat', 'kelas']:
        tipe_lingkup = 'tingkat'

    tingkat_aktif = data.get('tingkat_aktif', [])
    if not isinstance(tingkat_aktif, list):
        tingkat_aktif = []
    # Validasi hanya tingkat X, XI, XII
    tingkat_aktif = [t for t in tingkat_aktif if str(t).upper() in ['X', 'XI', 'XII']]

    kelas_aktif = data.get('kelas_aktif', [])
    if not isinstance(kelas_aktif, list):
        kelas_aktif = []

    tgl_mulai_str = data.get('tanggal_mulai')
    tgl_selesai_str = data.get('tanggal_selesai')
    keterangan = str(data.get('keterangan', '')).strip()

    tgl_mulai = None
    tgl_selesai = None
    if tgl_mulai_str:
        try:
            tgl_mulai = datetime.strptime(str(tgl_mulai_str).strip(), "%Y-%m-%d").date()
        except ValueError:
            return jsonify({"success": False, "message": "Format tanggal_mulai tidak valid (YYYY-MM-DD)."}), 400

    if tgl_selesai_str:
        try:
            tgl_selesai = datetime.strptime(str(tgl_selesai_str).strip(), "%Y-%m-%d").date()
        except ValueError:
            return jsonify({"success": False, "message": "Format tanggal_selesai tidak valid (YYYY-MM-DD)."}), 400

    if tgl_mulai and tgl_selesai and tgl_selesai < tgl_mulai:
        return jsonify({"success": False, "message": "Tanggal selesai tidak boleh lebih awal dari tanggal mulai."}), 400

    today_curr = date.today()
    if is_active:
        if tgl_mulai and tgl_mulai < today_curr:
            return jsonify({"success": False, "message": "Tanggal mulai daring tidak boleh merupakan hari yang sudah berlalu."}), 400
        if tgl_selesai and tgl_selesai < today_curr:
            return jsonify({"success": False, "message": "Tanggal selesai daring tidak boleh merupakan hari yang sudah berlalu."}), 400
        if tgl_mulai and tgl_mulai.weekday() in [5, 6]:
            return jsonify({"success": False, "message": "Tanggal mulai daring tidak boleh jatuh pada hari Sabtu atau Minggu (hari libur akhir pekan)."}), 400
        if tgl_selesai and tgl_selesai.weekday() in [5, 6]:
            return jsonify({"success": False, "message": "Tanggal selesai daring tidak boleh jatuh pada hari Sabtu atau Minggu (hari libur akhir pekan)."}), 400

        # Validasi: Cek apakah tanggal mulai jatuh pada hari libur sekolah resmi / nasional
        if tgl_mulai:
            h_status_m = get_holiday_status(tgl_mulai)
            if not h_status_m["is_school_day"]:
                h_nama = h_status_m.get("holiday_event", {}).get("nama") or h_status_m.get("message") or "Hari Libur"
                return jsonify({
                    "success": False,
                    "message": f"Mode PJJ tidak dapat diaktifkan pada tanggal libur sekolah: {h_nama}. Seluruh kegiatan pembelajaran saat libur ditiadakan."
                }), 400

        # Validasi: Cek apakah tanggal selesai jatuh pada hari libur sekolah resmi / nasional
        if tgl_selesai:
            h_status_s = get_holiday_status(tgl_selesai)
            if not h_status_s["is_school_day"]:
                h_nama = h_status_s.get("holiday_event", {}).get("nama") or h_status_s.get("message") or "Hari Libur"
                return jsonify({
                    "success": False,
                    "message": f"Tanggal selesai PJJ bertepatan dengan hari libur sekolah: {h_nama}. Silakan pilih hari sekolah aktif."
                }), 400

        # Jika tanpa rentang tanggal spesifik (langsung aktif hari ini), cek apakah hari ini sedang libur sekolah
        if not tgl_mulai and not tgl_selesai:
            h_status_today = get_holiday_status(today_curr)
            if not h_status_today["is_school_day"]:
                h_nama = h_status_today.get("holiday_event", {}).get("nama") or h_status_today.get("message") or "Hari Libur"
                return jsonify({
                    "success": False,
                    "message": f"Hari ini adalah hari libur sekolah ({h_nama}). Mode PJJ tidak dapat diaktifkan saat sekolah sedang libur."
                }), 400

    try:
        cfg = get_or_create_pjj_config()
        cfg.is_active = is_active
        cfg.tipe_lingkup = tipe_lingkup
        cfg.tingkat_aktif = json.dumps(tingkat_aktif)
        cfg.kelas_aktif = json.dumps(kelas_aktif)
        cfg.tanggal_mulai = tgl_mulai
        cfg.tanggal_selesai = tgl_selesai
        cfg.keterangan = keterangan or ("PJJ Daring" if is_active else "Normal PTM")
        cfg.updated_by = updater_name
        cfg.updated_at = datetime.now()

        db.session.commit()
        invalidate_school_config_cache()
        notify_data_changed("pjj")
        notify_data_changed("presensi")

        # Rangkuman pesan respon
        if not is_active:
            msg = "Mode PJJ dinonaktifkan. Seluruh kelas kembali ke Pembelajaran Tatap Muka di sekolah"
        elif tipe_lingkup == 'semua':
            msg = "Mode PJJ diaktifkan untuk Seluruh Siswa SMKN 21 Jakarta"
        elif tipe_lingkup == 'tingkat':
            tingkat_str = ", ".join(tingkat_aktif) if tingkat_aktif else "Tidak ada"
            msg = f"Mode PJJ diaktifkan untuk Tingkat {tingkat_str}"
        else:
            msg = f"Mode PJJ diaktifkan untuk {len(kelas_aktif)} kelas pilihan"

        current_u = getattr(request, 'current_user', {})
        record_audit_log(
            user_id=current_u.get('user_id'),
            role='admin',
            user_name=updater_name,
            action='UPDATE_PJJ_SETTINGS',
            target_type='PengaturanPJJ',
            target_id='PJJ',
            keterangan=msg
        )

        return jsonify({
            "success": True,
            "message": msg,
            "data": cfg.to_dict()
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e, "Gagal menyimpan pengaturan PJJ. Silakan coba lagi.")

