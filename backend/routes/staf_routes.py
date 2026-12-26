from flask import Blueprint, request, jsonify
from utils.response_utils import api_internal_error
from werkzeug.security import generate_password_hash
from models import db, User
from utils.auth_middleware import token_required, role_required, invalidate_account_cache
from utils.passwords import generate_initial_password, validate_new_password
from utils.audit_trail import record_audit_log
from utils.file_storage import generate_signed_file_url

staf_bp = Blueprint('staf', __name__)


def _normalize_jenis_kelamin(val, default="Laki-laki"):
    s = str(val or "").strip().lower()
    if s in ("perempuan", "p", "wanita", "female", "f"):
        return "Perempuan"
    if s in ("laki-laki", "l", "pria", "male", "m"):
        return "Laki-laki"
    return default

@staf_bp.route('/api/staf', methods=['GET'])
@token_required
@role_required(['admin'])
def get_all_staf():
    """
    Mengambil seluruh data akun staf (Guru Piket & Admin) untuk manajemen oleh Admin.
    Mengirim ringkasan profil tanpa memuat data gambar tanda tangan base64 besar.
    """
    try:
        users = User.query.order_by(User.role.asc(), User.nama.asc()).all()
        result = []
        for u in users:
            # Untuk akun perpus, hanya laporkan terkunci di perangkat bila masih memiliki sesi aktif
            has_active_session = bool(getattr(u, 'active_session_token', None))
            active_dev = getattr(u, 'active_device_id', None) if (u.role != 'perpus' or has_active_session) else None
            result.append({
                "id": u.id,
                "username": u.username,
                "nama": u.nama,
                "role": u.role,
                "jenis_kelamin": getattr(u, 'jenis_kelamin', 'Laki-laki') or 'Laki-laki',
                "active_device_id": active_dev,
                "is_session_active": has_active_session,
                "last_active_at": u.last_active_at.strftime("%Y-%m-%d %H:%M:%S") if getattr(u, 'last_active_at', None) else None,
                "has_signature": bool(u.tanda_tangan),
                "foto_profil": generate_signed_file_url(u.foto_profil) if u.foto_profil else None,
                "must_change_password": bool(getattr(u, 'must_change_password', False)),
                "created_at": u.created_at.strftime("%Y-%m-%d %H:%M:%S") if u.created_at else None
            })
        return jsonify({
            "success": True,
            "data": result,
            "total": len(result)
        })
    except Exception as e:
        return api_internal_error(e)


@staf_bp.route('/api/staf', methods=['POST'])
@token_required
@role_required(['admin'])
def create_staf():
    """
    Admin mendaftarkan akun Guru Piket atau Admin baru menggunakan NIP/Username.
    Kata sandi awal otomatis ditandai must_change_password = True.
    """
    data = request.json or {}
    nama = str(data.get('nama', '')).strip()
    username = str(data.get('nip') or data.get('username') or '').strip().lower()
    password = str(data.get('password', '')).strip()
    role = str(data.get('role', 'piket')).strip().lower()
    jenis_kelamin = _normalize_jenis_kelamin(data.get('jenis_kelamin'), default='Laki-laki')

    if not nama:
        return jsonify({"success": False, "message": "Nama lengkap guru/staf wajib diisi."}), 400
    if not username:
        return jsonify({"success": False, "message": "NIP / Username staf wajib diisi."}), 400
    if role not in ('admin', 'piket', 'perpus'):
        return jsonify({"success": False, "message": "Role staf tidak valid (pilihan: admin, piket, atau perpus)."}), 400

    # Kata sandi awal otomatis sama dengan NIP/Username jika kosong
    if not password:
        password = username

    if len(password) < 4:
        return jsonify({"success": False, "message": "Kata sandi / NIP minimal 4 karakter."}), 400

    # Cek apakah username/NIP sudah dipakai
    if User.query.filter_by(username=username).first():
        return jsonify({"success": False, "message": f"NIP / Username '{username}' sudah terdaftar di sistem."}), 400

    try:
        new_user = User(
            username=username,
            password=generate_password_hash(password, method='scrypt'),
            nama=nama,
            role=role,
            jenis_kelamin=jenis_kelamin,
            must_change_password=True
        )
        db.session.add(new_user)
        db.session.commit()

        current_u = getattr(request, 'current_user', {})
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=current_u.get('identifier', 'Admin'),
            action='CREATE_STAF',
            target_type='User',
            target_id=new_user.id,
            keterangan=f"Membuat akun staf baru: {new_user.nama} ({new_user.username}, role: {role})"
        )

        return jsonify({
            "success": True,
            "message": f"Akun {new_user.role.upper()} {new_user.nama} ({username}) berhasil dibuat dengan kata sandi awal.",
            "user": new_user.to_dict()
        }), 201
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@staf_bp.route('/api/staf/<int:id>', methods=['PUT'])
@token_required
@role_required(['admin'])
def update_staf(id):
    """
    Admin memperbarui profil akun Guru Piket atau Admin.
    Jika kata sandi diubah oleh Admin, sesi aktif lama dicabut dan wajib ganti kata sandi.
    """
    user = User.query.get(id)
    if not user:
        return jsonify({"success": False, "message": "Data akun tidak ditemukan."}), 404

    data = request.json or {}
    old_role = user.role
    nama = str(data.get('nama', '')).strip()
    username = str(data.get('username', '')).strip().lower()
    password = str(data.get('password', '')).strip()
    role = str(data.get('role', '')).strip().lower()
    jenis_kelamin_raw = data.get('jenis_kelamin')

    if nama:
        user.nama = nama
    if jenis_kelamin_raw is not None and str(jenis_kelamin_raw).strip():
        user.jenis_kelamin = _normalize_jenis_kelamin(
            jenis_kelamin_raw,
            default=getattr(user, 'jenis_kelamin', 'Laki-laki') or 'Laki-laki',
        )
    if role and role in ('admin', 'piket', 'perpus'):
        # Lindungi akun admin utama agar tidak berubah role secara tidak sengaja
        if user.username == 'admin' and role != 'admin':
            return jsonify({"success": False, "message": "Role akun Administrator utama tidak dapat diubah."}), 403
        if user.role != role:
            user.role = role
            user.active_session_token = None  # Cabut sesi lama agar token role lama tidak bertahan (AUD-02)
            user.active_device_id = None
    if username and username != user.username:
        if User.query.filter_by(username=username).first():
            return jsonify({"success": False, "message": f"Username '{username}' sudah digunakan akun lain."}), 400
        user.username = username
    if password:
        if len(password) < 8:
            return jsonify({"success": False, "message": "Kata sandi baru minimal 8 karakter."}), 400
        user.password = generate_password_hash(password, method='scrypt')
        user.must_change_password = True
        user.active_session_token = None  # Invalidate sesi yang sedang berjalan

    try:
        db.session.commit()
        invalidate_account_cache(old_role, user.id)
        if user.role != old_role:
            invalidate_account_cache(user.role, user.id)
        current_u = getattr(request, 'current_user', {})
        record_audit_log(
            user_id=current_u.get('user_id'),
            role='admin',
            user_name=current_u.get('identifier', 'Admin'),
            action='UPDATE_STAF',
            target_type='User',
            target_id=user.id,
            keterangan=f"Memperbarui profil akun staf {user.nama} ({user.username}), role: {user.role}"
        )
        return jsonify({
            "success": True,
            "message": f"Data akun {user.nama} berhasil diperbarui.",
            "user": user.to_dict()
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@staf_bp.route('/api/staf/<int:id>', methods=['DELETE'])
@token_required
@role_required(['admin'])
def delete_staf(id):
    """
    Admin menghapus akun Guru Piket.
    """
    user = User.query.get(id)
    if not user:
        return jsonify({"success": False, "message": "Data akun tidak ditemukan."}), 404

    if user.username == 'admin' or user.role == 'admin':
        return jsonify({"success": False, "message": "Akun Administrator utama tidak dapat dihapus demi keamanan sistem."}), 403

    try:
        nama_guru = user.nama
        username_guru = user.username
        role_guru = user.role
        db.session.delete(user)
        db.session.commit()
        invalidate_account_cache(role_guru, id)
        current_u = getattr(request, 'current_user', {})
        record_audit_log(
            user_id=current_u.get('user_id'),
            role='admin',
            user_name=current_u.get('identifier', 'Admin'),
            action='DELETE_STAF',
            target_type='User',
            target_id=id,
            keterangan=f"Menghapus akun staf {nama_guru} ({username_guru}, role: {role_guru}) dari sistem"
        )
        return jsonify({
            "success": True,
            "message": f"Akun Guru Piket {nama_guru} berhasil dihapus dari sistem."
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@staf_bp.route('/api/staf/<int:id>/reset_password', methods=['POST'])
@token_required
@role_required(['admin'])
def reset_staf_password(id):
    """
    Admin mereset kata sandi akun Guru Piket / Admin dengan kata sandi acak yang aman.
    Menandai akun wajib mengganti kata sandi pada login pertama dan mencabut sesi aktif lama.
    """
    user = User.query.get(id)
    if not user:
        return jsonify({"success": False, "message": "Data akun tidak ditemukan."}), 404

    data = request.json or {}
    new_password = str(data.get('new_password', '')).strip()
    if not new_password:
        new_password = generate_initial_password(10)

    try:
        user.password = generate_password_hash(new_password, method='scrypt')
        user.must_change_password = True
        user.active_session_token = None  # Cabut sesi aktif lama
        db.session.commit()
        invalidate_account_cache(user.role, user.id)

        current_u = getattr(request, 'current_user', {})
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=current_u.get('identifier', 'Admin'),
            action='RESET_PASSWORD_STAF',
            target_type='User',
            target_id=user.id,
            keterangan=f"Mereset kata sandi staf {user.nama} ({user.username})"
        )

        return jsonify({
            "success": True,
            "message": f"Kata sandi untuk {user.nama} berhasil direset.",
            "default_password": new_password
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@staf_bp.route('/api/staf/<int:id>/reset_signature', methods=['POST'])
@token_required
@role_required(['admin'])
def reset_staf_signature(id):
    """
    Admin mereset tanda tangan digital akun Guru Piket agar guru dapat membuat tanda tangan baru.
    """
    user = User.query.get(id)
    if not user:
        return jsonify({"success": False, "message": "Data akun tidak ditemukan."}), 404

    try:
        user.tanda_tangan = None
        db.session.commit()

        current_u = getattr(request, 'current_user', {})
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=current_u.get('identifier', 'Admin'),
            action='RESET_SIGNATURE_STAF',
            target_type='User',
            target_id=user.id,
            keterangan=f"Mereset tanda tangan digital staf {user.nama} ({user.username})"
        )

        return jsonify({
            "success": True,
            "message": f"Tanda tangan digital untuk {user.nama} berhasil direset. Guru dapat menggambar tanda tangan baru saat login."
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@staf_bp.route('/api/admin/perpus/reset-device', methods=['POST'])
@token_required
@role_required(['admin'])
def reset_perpus_device():
    """
    Admin mereset kunci perangkat perpustakaan (active_device_id)
    apabila komputer perpustakaan diganti, browser di-clear cache, atau terjadi session lock.
    Mendukung reset user_id spesifik atau seluruh akun perpus jika tidak ada user_id.
    """
    from utils.auth_middleware import invalidate_account_cache
    data = request.get_json(silent=True) or {}
    target_user_id = data.get('user_id')
    current_u = getattr(request, 'current_user', {})

    try:
        if target_user_id:
            user = User.query.get(target_user_id)
            if not user or user.role != 'perpus':
                return jsonify({
                    "status": "error",
                    "success": False,
                    "message": "Akun perpustakaan tidak ditemukan."
                }), 404
            
            user.active_device_id = None
            user.active_session_token = None  # Cabut sesi kiosk lama agar perangkat terlepas tuntas (AUD-05)
            db.session.commit()
            invalidate_account_cache(user.role, user.id)

            record_audit_log(
                user_id=current_u.get('user_id'),
                role=current_u.get('role', 'admin'),
                user_name=current_u.get('identifier', 'Admin'),
                action='RESET_PERPUS_DEVICE',
                target_type='User',
                target_id=user.id,
                keterangan=f"Mereset kunci perangkat perpustakaan untuk staf {user.nama} ({user.username})"
            )

            return jsonify({
                "status": "success",
                "success": True,
                "message": f"Kunci perangkat perpustakaan untuk '{user.nama}' ({user.username}) berhasil direset."
            }), 200

        perpus_users = User.query.filter_by(role="perpus").all()
        for p_user in perpus_users:
            p_user.active_device_id = None
            p_user.active_session_token = None
            invalidate_account_cache(p_user.role, p_user.id)
        db.session.commit()

        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=current_u.get('identifier', 'Admin'),
            action='RESET_PERPUS_DEVICE_ALL',
            target_type='User',
            keterangan="Mereset seluruh kunci perangkat perpustakaan"
        )

        return jsonify({
            "status": "success",
            "success": True,
            "message": "Kunci seluruh perangkat perpustakaan berhasil direset."
        }), 200
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)



