import re
from utils.response_utils import api_internal_error
from flask import Blueprint, request, jsonify
from sqlalchemy import func

from models import db, MasterKelas, Siswa, PenempatanPKL, AuditLog
from utils.auth_middleware import token_required, role_required, invalidate_account_cache
from utils.audit_trail import record_audit_log
from utils.realtime_bus import notify_data_changed

kelas_bp = Blueprint('kelas', __name__)

TINGKAT_ORDER = {"X": 1, "XI": 2, "XII": 3}
DEFAULT_JURUSAN_LABELS = {
    "PPLG": "Pengembangan Perangkat Lunak & Gim",
    "AKL": "Akuntansi & Keuangan Lembaga",
    "MPLB": "Manajemen Perkantoran & Layanan Bisnis",
    "BR": "Bisnis Ritel",
}
KELAS_REGEX = re.compile(r"^(X|XI|XII)\s+[A-Z0-9][A-Z0-9\-/]{1,24}(?:\s+[A-Z0-9\-]{1,10})?$")


def normalize_kelas_name(raw):
    return " ".join(str(raw or "").strip().upper().split())


def parse_kelas_parts(nama):
    norm = normalize_kelas_name(nama)
    parts = norm.split(" ")
    if len(parts) < 2 or parts[0] not in ("X", "XI", "XII"):
        return None, None, None
    tingkat = parts[0]
    jurusan = parts[1]
    return norm, tingkat, jurusan


def _extract_trailing_number(nama):
    text = nama or ""
    idx = len(text)
    while idx > 0 and text[idx - 1].isdigit():
        idx -= 1
    return int(text[idx:]) if idx < len(text) else 0


def _sort_key_kelas(item):
    # Urutkan jurusan default lebih dulu, lalu alfabetis, lalu tingkat X -> XI -> XII, lalu natural nama
    default_order = {"PPLG": 0, "AKL": 1, "MPLB": 2, "BR": 3}
    jur_rank = default_order.get(item.jurusan, 99)
    tingkat_rank = TINGKAT_ORDER.get(item.tingkat, 9)
    # Ekstrak angka akhir jika ada agar "2" sebelum "10"
    num = _extract_trailing_number(item.nama)
    return (jur_rank, item.jurusan or "", tingkat_rank, num, item.nama or "")


def _ensure_initial_kelas_seeded():
    if MasterKelas.query.count() > 0:
        return
    if AuditLog.query.filter(AuditLog.action.in_(['DELETE_KELAS', 'CREATE_KELAS'])).first():
        return
    from utils.db_migrations import seed_default_kelas
    seed_default_kelas()


def ensure_master_kelas_exists(raw_kelas):
    """
    Memastikan nama kelas yang baru dipakai siswa terdaftar di master_kelas
    agar dapat dikelola (diubah/dihapus) oleh Admin melalui menu Kelola Kelas.
    """
    norm, tk, jur = parse_kelas_parts(raw_kelas)
    if not norm or not KELAS_REGEX.match(norm):
        return None
    existing = MasterKelas.query.filter_by(nama=norm).first()
    if existing:
        return existing
    mk = MasterKelas(
        nama=norm,
        tingkat=tk,
        jurusan=jur,
        nama_jurusan=DEFAULT_JURUSAN_LABELS.get(jur) or None,
    )
    db.session.add(mk)
    return mk


@kelas_bp.route('/api/kelas', methods=['GET'])
@token_required
def list_kelas():
    """
    Mengembalikan daftar seluruh kelas dinamis dari MasterKelas beserta jumlah siswa aktif & total per kelas.
    """
    _ensure_initial_kelas_seeded()
    rows = MasterKelas.query.all()
    rows.sort(key=_sort_key_kelas)

    # Hitung siswa aktif & total per kelas dengan 1 query agregasi cepat
    aktif_counts = dict(
        db.session.query(Siswa.kelas, func.count(Siswa.id))
        .filter(
            (Siswa.is_deleted == False) | (Siswa.is_deleted == None),
            (Siswa.status == 'Aktif') | (Siswa.status == None),
        )
        .group_by(Siswa.kelas)
        .all()
    )
    total_counts = dict(
        db.session.query(Siswa.kelas, func.count(Siswa.id))
        .filter((Siswa.is_deleted == False) | (Siswa.is_deleted == None))
        .group_by(Siswa.kelas)
        .all()
    )

    data = [
        k.to_dict(
            jumlah_siswa_aktif=aktif_counts.get(k.nama, 0),
            jumlah_siswa_total=total_counts.get(k.nama, 0),
        )
        for k in rows
    ]

    return jsonify({"success": True, "data": data})


@kelas_bp.route('/api/kelas', methods=['POST'])
@token_required
@role_required(['admin'])
def create_kelas():
    """
    Menambahkan 1 kelas baru atau beberapa rombel sekaligus (batch per jurusan).
    - Mode satuan: {"nama": "X PPLG 3", "nama_jurusan": "..."} atau {"tingkat": "X", "jurusan": "PPLG", "rombel": "3"}
    - Mode batch : {"tingkat_list": ["X", "XI", "XII"], "jurusan": "DKV", "nama_jurusan": "Desain Komunikasi Visual", "jumlah_rombel": 2}
    """
    data = request.json or {}
    current_u = getattr(request, 'current_user', {}) or {}
    actor = current_u.get('identifier', 'Admin')

    nama_jurusan_input = str(data.get('nama_jurusan') or '').strip()
    candidates = []

    if isinstance(data.get('tingkat_list'), list) and data.get('jurusan'):
        jur = normalize_kelas_name(data.get('jurusan')).replace(" ", "")
        if not jur or len(jur) < 2 or len(jur) > 24 or not re.match(r"^[A-Z0-9\-/]+$", jur):
            return jsonify({"success": False, "message": "Kode jurusan harus 2-24 karakter huruf/angka tanpa spasi (misal: PPLG, DKV, TJKT)."}), 400
        try:
            jumlah_rombel = int(data.get('jumlah_rombel') or 1)
        except (TypeError, ValueError):
            jumlah_rombel = 1
        jumlah_rombel = max(1, min(10, jumlah_rombel))

        for tk_raw in data.get('tingkat_list'):
            tk = str(tk_raw or '').strip().upper()
            if tk not in ("X", "XI", "XII"):
                continue
            if jumlah_rombel == 1 and bool(data.get('tanpa_nomor', False)):
                candidates.append((f"{tk} {jur}", tk, jur))
            else:
                for num in range(1, jumlah_rombel + 1):
                    candidates.append((f"{tk} {jur} {num}", tk, jur))
    else:
        raw_nama = data.get('nama')
        if not raw_nama and data.get('tingkat') and data.get('jurusan'):
            tk = str(data.get('tingkat')).strip().upper()
            jur = normalize_kelas_name(data.get('jurusan')).replace(" ", "")
            rombel = str(data.get('rombel') or '').strip().upper()
            raw_nama = f"{tk} {jur} {rombel}".strip() if rombel else f"{tk} {jur}"

        norm, tk, jur = parse_kelas_parts(raw_nama)
        if not norm or not KELAS_REGEX.match(norm):
            return jsonify({
                "success": False,
                "message": "Format kelas tidak valid. Gunakan: Tingkat (X/XI/XII) + Kode Jurusan + Nomor opsional. Contoh: X PPLG 3 atau XI DKV."
            }), 400
        candidates.append((norm, tk, jur))

    if not candidates:
        return jsonify({"success": False, "message": "Pilih minimal satu tingkat dan jurusan yang valid."}), 400

    try:
        existing_names = {r[0] for r in db.session.query(MasterKelas.nama).all()}
        created_items = []
        skipped = []

        for norm, tk, jur in candidates:
            if norm in existing_names:
                skipped.append(norm)
                continue
            label_jur = nama_jurusan_input or DEFAULT_JURUSAN_LABELS.get(jur, "")
            # Jika jurusan sudah punya nama_jurusan di kelas lain, warisi bila input kosong
            if not label_jur:
                existing_same_jur = MasterKelas.query.filter(
                    MasterKelas.jurusan == jur,
                    MasterKelas.nama_jurusan != None,
                    MasterKelas.nama_jurusan != ""
                ).first()
                if existing_same_jur:
                    label_jur = existing_same_jur.nama_jurusan

            mk = MasterKelas(
                nama=norm,
                tingkat=tk,
                jurusan=jur,
                nama_jurusan=label_jur or None,
            )
            db.session.add(mk)
            existing_names.add(norm)
            created_items.append(mk)

        if not created_items:
            return jsonify({
                "success": False,
                "message": f"Kelas sudah terdaftar sebelumnya: {', '.join(skipped[:5])}."
            }), 409

        db.session.commit()
        notify_data_changed("kelas")
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=actor,
            action='CREATE_KELAS',
            target_type='MasterKelas',
            target_id=str(created_items[0].id),
            keterangan=f"Menambahkan {len(created_items)} kelas: {', '.join(c.nama for c in created_items[:6])}"
        )

        msg = (
            f"Kelas {created_items[0].nama} berhasil ditambahkan."
            if len(created_items) == 1
            else f"{len(created_items)} kelas baru berhasil ditambahkan."
        )
        if skipped:
            msg += f" ({len(skipped)} sudah ada sebelumnya dilewati.)"

        return jsonify({
            "success": True,
            "message": msg,
            "data": [c.to_dict() for c in created_items],
        }), 201
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@kelas_bp.route('/api/kelas/<int:id>', methods=['PUT'])
@token_required
@role_required(['admin'])
def update_kelas(id):
    """
    Mengubah nama kelas / nama jurusan dan (opsional, default aktif) menyinkronkan kelas seluruh siswa di dalamnya.
    """
    mk = MasterKelas.query.get(id)
    if not mk:
        return jsonify({"success": False, "message": "Data kelas tidak ditemukan."}), 404

    data = request.json or {}
    raw_nama = data.get('nama', mk.nama)
    norm, tk, jur = parse_kelas_parts(raw_nama)
    if not norm or not KELAS_REGEX.match(norm):
        return jsonify({
            "success": False,
            "message": "Format nama kelas tidak valid. Contoh: X PPLG 1 atau XII DKV 2."
        }), 400

    sinkronkan_siswa = bool(data.get('sinkronkan_siswa', True))
    nama_lama = mk.nama

    if norm != nama_lama:
        conflict = MasterKelas.query.filter(MasterKelas.nama == norm, MasterKelas.id != id).first()
        if conflict:
            return jsonify({"success": False, "message": f"Nama kelas '{norm}' sudah digunakan."}), 409

    current_u = getattr(request, 'current_user', {}) or {}
    actor = current_u.get('identifier', 'Admin')

    try:
        mk.nama = norm
        mk.tingkat = tk
        mk.jurusan = jur
        if 'nama_jurusan' in data:
            mk.nama_jurusan = str(data.get('nama_jurusan') or '').strip() or None

        moved_count = 0
        if sinkronkan_siswa and norm != nama_lama:
            siswa_rows = Siswa.query.filter(
                Siswa.kelas == nama_lama,
                (Siswa.is_deleted == False) | (Siswa.is_deleted == None),
            ).all()
            for s in siswa_rows:
                s.kelas = norm
                invalidate_account_cache('siswa', s.id)
                moved_count += 1

            PenempatanPKL.query.filter_by(kelas_saat_pkl=nama_lama, status='Aktif').update(
                {"kelas_saat_pkl": norm},
                synchronize_session=False,
            )

        db.session.commit()
        notify_data_changed(["kelas", "siswa"] if moved_count > 0 else "kelas")
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=actor,
            action='UPDATE_KELAS',
            target_type='MasterKelas',
            target_id=str(mk.id),
            keterangan=f"Mengubah kelas '{nama_lama}' menjadi '{norm}' ({moved_count} siswa disinkronkan)"
        )

        msg = f"Kelas berhasil diperbarui menjadi {norm}."
        if moved_count > 0:
            msg += f" {moved_count} data siswa ikut diperbarui."

        return jsonify({"success": True, "message": msg, "data": mk.to_dict()})
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)


@kelas_bp.route('/api/kelas/<int:id>', methods=['DELETE'])
@token_required
@role_required(['admin'])
def delete_kelas(id):
    """
    Menghapus kelas dari MasterKelas.
    - Jika kelas kosong (0 siswa aktif), langsung dihapus.
    - Jika masih ada siswa aktif, Admin dapat menyertakan `pindah_ke_kelas` agar seluruh siswa aktif
      otomatis dipindahkan ke kelas tujuan sebelum kelas lama dihapus.
    """
    mk = MasterKelas.query.get(id)
    if not mk:
        return jsonify({"success": False, "message": "Data kelas tidak ditemukan."}), 404

    body = request.get_json(silent=True) or {}
    pindah_ke = normalize_kelas_name(
        body.get('pindah_ke_kelas') or request.args.get('pindah_ke_kelas') or ''
    )

    active_students = Siswa.query.filter(
        Siswa.kelas == mk.nama,
        (Siswa.status == 'Aktif') | (Siswa.status == None),
        (Siswa.is_deleted == False) | (Siswa.is_deleted == None),
    ).all()

    if len(active_students) > 0 and not pindah_ke:
        return jsonify({
            "success": False,
            "active_students_count": len(active_students),
            "message": f"Kelas {mk.nama} masih memiliki {len(active_students)} siswa aktif. Pilih kelas tujuan pemindahan siswa terlebih dahulu sebelum menghapus kelas ini."
        }), 400

    if pindah_ke:
        if pindah_ke == mk.nama:
            return jsonify({"success": False, "message": "Kelas tujuan pemindahan tidak boleh sama dengan kelas yang dihapus."}), 400
        target_kelas = MasterKelas.query.filter_by(nama=pindah_ke).first()
        if not target_kelas:
            return jsonify({"success": False, "message": f"Kelas tujuan '{pindah_ke}' tidak ditemukan."}), 404

    current_u = getattr(request, 'current_user', {}) or {}
    actor = current_u.get('identifier', 'Admin')
    nama_dihapus = mk.nama

    try:
        moved_count = 0
        if active_students and pindah_ke:
            for s in active_students:
                s.kelas = pindah_ke
                # Reset jabatan ketua/wakil kelas lama agar batas maks 2 pengurus di kelas tujuan tetap terjaga
                if getattr(s, 'is_ketua_kelas', False):
                    s.is_ketua_kelas = False
                invalidate_account_cache('siswa', s.id)
                moved_count += 1

            PenempatanPKL.query.filter_by(kelas_saat_pkl=nama_dihapus, status='Aktif').update(
                {"kelas_saat_pkl": pindah_ke},
                synchronize_session=False,
            )

        db.session.delete(mk)
        db.session.commit()
        notify_data_changed(["kelas", "siswa"] if moved_count > 0 else "kelas")
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=actor,
            action='DELETE_KELAS',
            target_type='MasterKelas',
            target_id=str(id),
            keterangan=(
                f"Menghapus kelas {nama_dihapus} dan memindahkan {moved_count} siswa aktif ke {pindah_ke}"
                if moved_count > 0
                else f"Menghapus kelas kosong {nama_dihapus}"
            )
        )

        msg = (
            f"Kelas {nama_dihapus} berhasil dihapus dan {moved_count} siswa aktif dipindahkan ke {pindah_ke}."
            if moved_count > 0
            else f"Kelas {nama_dihapus} berhasil dihapus dari daftar kelas."
        )
        return jsonify({"success": True, "message": msg, "moved_count": moved_count})
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e)
