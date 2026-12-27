import json
from utils.response_utils import api_internal_error
import numpy as np
from datetime import datetime, date
from flask import Blueprint, request, jsonify
from models import db, Siswa
from face_utils import (
    get_face_encoding, check_face_present, analyze_liveness, verify_face, update_blink_state,
    get_face_encoding_ex, validate_enrollment_samples,
)

biometrik_bp = Blueprint('biometrik', __name__)

from utils.auth_middleware import decode_token, token_required, role_required
from utils.crypto_utils import decrypt_field
from utils.audit_trail import record_audit_log

def is_admin_caller():
    """
    Memeriksa apakah pemanggil adalah Admin HANYA melalui token JWT valid.
    Header spoofing ditolak sepenuhnya.
    """
    auth_header = request.headers.get('Authorization')
    if auth_header and auth_header.strip().startswith('Bearer '):
        try:
            token = auth_header.strip().split(' ')[1]
            payload = decode_token(token)
            return payload.get('role', '').lower() == 'admin'
        except Exception:
            return False
    return False


from utils.helpers import invalidate_face_cache, now_wib, get_student_decrypted_encodings
try:
    from utils.helpers import get_twin_peer_ids
except ImportError:  # patch cache wajah (Tahap 2) belum dipasang
    def get_twin_peer_ids(siswa_id):
        return []
import uuid


def twin_supported():
    """Fitur kembar aktif hanya bila kolom `twin_group_id` sudah ada di model Siswa (lihat migrasi SQL)."""
    return hasattr(Siswa, 'twin_group_id')


def _link_twins(a, b):
    """Tautkan dua siswa ke satu grup kembar. Mengembalikan (ok, pesan)."""
    ga, gb = getattr(a, 'twin_group_id', None), getattr(b, 'twin_group_id', None)
    if ga and gb and ga != gb:
        return False, "Kedua siswa sudah tergabung di grup kembar yang berbeda. Lepas salah satunya terlebih dahulu."
    gid = ga or gb or uuid.uuid4().hex
    a.twin_group_id = gid
    b.twin_group_id = gid
    if hasattr(a, 'is_twin'):
        a.is_twin = True
    if hasattr(b, 'is_twin'):
        b.is_twin = True
    return True, gid

@biometrik_bp.route('/api/register_face', methods=['POST'])
@token_required
@role_required(['admin'])
def register_face():
    data = request.json or {}
    siswa_id = data.get('siswa_id')
    
    # Mendukung array beberapa foto sampel (images) atau single (image)
    images = data.get('images', [])
    if not images and data.get('image'):
        images = [data.get('image')]
        
    # Batasi sampel maksimal 5 foto untuk mencegah DoS beban inferensi neural network
    if len(images) > 5:
        images = images[:5]
        
    siswa = Siswa.query.get(siswa_id)
    if not siswa:
        return jsonify({"success": False, "message": "Siswa tidak ditemukan"}), 404

    current_u = getattr(request, 'current_user', {}) or {}
    role = current_u.get('role')

    # Validasi Hak Persetujuan Pemrosesan Biometrik (UU PDP No. 27/2022 Pasal 20, 22, & 25)
    if not siswa.privacy_consent_at:
        if role in ['admin', 'piket']:
            # Perekaman dilakukan oleh otoritas sekolah berdasarkan formulir persetujuan fisik orang tua saat admisi
            siswa.privacy_consent_at = now_wib()
            db.session.commit()
            record_audit_log(
                user_id=current_u.get('user_id'),
                role=role,
                user_name=current_u.get('identifier', 'Admin'),
                action='ADMIN_VERIFIED_BIOMETRIC_CONSENT',
                target_type='Siswa',
                target_id=str(siswa.id),
                keterangan=f"Otoritas sekolah ({role}) mengonfirmasi persetujuan fisik orang tua siswa {siswa.nama} ({siswa.nis}) untuk registrasi biometrik"
            )
        else:
            return jsonify({
                "success": False,
                "message": (
                    f"Registrasi biometrik ditolak: Siswa {siswa.nama} (dan Orang Tua/Wali) "
                    "belum menyetujui lembar persetujuan pemrosesan data biometrik (UU PDP Pasal 22 & 25)."
                )
            }), 403
        
    # Deklarasi saudara kembar (hanya admin; endpoint ini sudah admin-only)
    twin_of = None
    twin_siswa = None
    if data.get('twin_of_siswa_id') not in (None, ''):
        if not twin_supported():
            return jsonify({"success": False, "message": "Fitur saudara kembar belum aktif di server (kolom twin_group_id belum dimigrasi)."}), 400
        try:
            twin_of = int(data.get('twin_of_siswa_id'))
        except (TypeError, ValueError):
            return jsonify({"success": False, "message": "twin_of_siswa_id tidak valid."}), 400
        twin_siswa = Siswa.query.get(twin_of)
        if twin_of == siswa.id or not twin_siswa:
            return jsonify({"success": False, "message": "Saudara kembar yang dipilih tidak ditemukan."}), 404

    try:
        samples = []
        no_face = []
        for idx, img_data in enumerate(images):
            r = get_face_encoding_ex(img_data)
            if r is None:
                no_face.append(idx + 1)
                continue
            r['label'] = idx + 1
            samples.append(r)

        if not samples:
            return jsonify({
                "success": False,
                "message": "Tidak ada wajah terdeteksi pada foto yang diambil. Pastikan pencahayaan cukup dan wajah menghadap kamera."
            }), 400

        # Validasi mutu & konsistensi sampel (satu wajah, cukup besar, tidak menoleh, saling cocok, jumlah minimum)
        val = validate_enrollment_samples(samples)
        if not val['ok']:
            msg = " ".join(val['errors'])
            if no_face:
                msg += f" Foto {', '.join(map(str, no_face))} tidak mendeteksi wajah."
            return jsonify({"success": False, "message": msg, "details": {"dropped": val['dropped'], "no_face": no_face}}), 400
        warnings = list(val['warnings'])
        if no_face:
            warnings.insert(0, f"Foto {', '.join(map(str, no_face))} dibuang karena wajah tidak terdeteksi.")
        encodings = [samples[i]['encoding'] for i in val['keep']]

        # Validasi Anti-Joki / Anti-Duplikasi: Cek apakah sampel wajah cocok dengan siswa lain yang sudah terdaftar.
        # Saudara kembar yang SUDAH tertaut (atau yang dideklarasikan admin pada permintaan ini) dikecualikan.
        allowed_similar = set(get_twin_peer_ids(siswa.id))
        if twin_of is not None:
            allowed_similar.add(twin_of)
            allowed_similar.update(get_twin_peer_ids(twin_of))   # anggota lain di grup yang sama (kembar tiga dst.)

        other_students = Siswa.query.filter(
            Siswa.id != siswa.id,
            Siswa.face_encoding != None,
            (Siswa.status == 'Aktif') | (Siswa.status == None),
            (Siswa.is_deleted == False) | (Siswa.is_deleted == None)
        ).all()

        if other_students:
            other_encs = []
            other_s_ids = []
            for ot in other_students:
                try:
                    raw = ot.get_encoding()
                    if isinstance(raw, list) and len(raw) > 0 and isinstance(raw[0], list):
                        for e in raw:
                            other_encs.append(e)
                            other_s_ids.append(ot.id)
                    elif isinstance(raw, list):
                        other_encs.append(raw)
                        other_s_ids.append(ot.id)
                except Exception:
                    continue

            if len(other_encs) > 0:
                other_mat = np.array(other_encs, dtype=np.float32)
                norms = np.linalg.norm(other_mat, axis=1, keepdims=True)
                norms[norms == 0] = 1.0
                other_mat_norm = other_mat / norms

                conflicts = {}   # {siswa_id: kemiripan tertinggi}
                for sample_enc in encodings:
                    q = np.array(sample_enc, dtype=np.float32)
                    nq = np.linalg.norm(q)
                    if nq > 0:
                        q = q / nq
                    sims = np.dot(other_mat_norm, q)
                    for j in np.nonzero(sims >= 0.45)[0]:
                        sid_j = other_s_ids[int(j)]
                        conflicts[sid_j] = max(conflicts.get(sid_j, 0.0), float(sims[int(j)]))

                blocking = {k: v for k, v in conflicts.items() if k not in allowed_similar}
                if blocking:
                    conflicting_id = max(blocking, key=blocking.get)
                    max_sim = blocking[conflicting_id]
                    conflict_siswa = Siswa.query.get(conflicting_id)
                    conflict_name = conflict_siswa.nama if conflict_siswa else "Siswa Lain"
                    conflict_nis = conflict_siswa.nis if conflict_siswa else "-"
                    conflict_kelas = conflict_siswa.kelas if conflict_siswa else "-"
                    return jsonify({
                        "success": False,
                        "message": (
                            f"Registrasi biometrik ditolak! Wajah pada foto terdeteksi sangat mirip ({round(max_sim*100, 1)}%) "
                            f"dengan siswa lain yang sudah terdaftar di sistem: {conflict_name} (NIS: {conflict_nis}, Kelas: {conflict_kelas}). "
                            f"Satu wajah tidak dapat didaftarkan untuk dua akun siswa berbeda demi mencegah kecurangan presensi. "
                            f"Jika keduanya saudara kembar, daftarkan sebagai kembar."
                        ),
                        "conflict": {
                            "siswa_id": conflicting_id,
                            "nama": conflict_name,
                            "nis": conflict_nis,
                            "kelas": conflict_kelas,
                            "similarity": round(max_sim, 3),
                        },
                        "can_declare_twin": bool(twin_supported()),
                    }), 400

        # Tautkan grup kembar bila dideklarasikan
        if twin_siswa is not None:
            ok_link, info = _link_twins(siswa, twin_siswa)
            if not ok_link:
                return jsonify({"success": False, "message": info}), 409

        # Simpan array multi-sample biometrik wajah ke database secara terenkripsi (UU PDP Pasal 35)
        siswa.set_encoding(encodings)
        db.session.commit()
        invalidate_face_cache(siswa.id)
        if twin_siswa is not None:
            invalidate_face_cache(twin_siswa.id)

        # Audit Log: Rekam aktivitas pendaftaran biometrik spesifik (UU PDP & ISO 27001)
        current_u = getattr(request, 'current_user', {})
        record_audit_log(
            user_id=current_u.get('user_id'),
            role=current_u.get('role', 'admin'),
            user_name=current_u.get('identifier', 'Admin'),
            action='REGISTER_FACE_BIOMETRIC',
            target_type='Siswa',
            target_id=str(siswa.id),
            keterangan=f"Merekam {len(encodings)} sampel vektor biometrik wajah untuk {siswa.nama} ({siswa.nis})"
        )
        if twin_siswa is not None:
            record_audit_log(
                user_id=current_u.get('user_id'),
                role=current_u.get('role', 'admin'),
                user_name=current_u.get('identifier', 'Admin'),
                action='LINK_TWIN',
                target_type='Siswa',
                target_id=str(siswa.id),
                keterangan=f"Admin menautkan {siswa.nama} ({siswa.nis}) sebagai saudara kembar {twin_siswa.nama} ({twin_siswa.nis})"
            )

        return jsonify({
            "success": True,
            "message": f"Berhasil menyimpan {len(encodings)} sampel biometrik wajah untuk {siswa.nama}.",
            "samples_used": len(encodings),
            "warnings": warnings,
            "twin_linked": bool(twin_siswa is not None),
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e, "Gagal menyimpan data biometrik. Silakan coba lagi.")


@biometrik_bp.route('/api/siswa/<int:id>/twin', methods=['POST'])
@token_required
@role_required(['admin'])
def link_twin(id):
    """Admin: tandai dua siswa sebagai saudara kembar tanpa merekam ulang wajah."""
    if not twin_supported():
        return jsonify({"success": False, "message": "Fitur saudara kembar belum aktif di server (kolom twin_group_id belum dimigrasi)."}), 400
    data = request.json or {}
    try:
        other_id = int(data.get('twin_of_siswa_id'))
    except (TypeError, ValueError):
        return jsonify({"success": False, "message": "twin_of_siswa_id wajib diisi."}), 400
    a, b = Siswa.query.get(id), Siswa.query.get(other_id)
    if id == other_id or not a or not b:
        return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404
    ok, info = _link_twins(a, b)
    if not ok:
        return jsonify({"success": False, "message": info}), 409
    try:
        db.session.commit()
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e, "Gagal menyimpan. Silakan coba lagi.")
    invalidate_face_cache(a.id)
    invalidate_face_cache(b.id)
    cu = getattr(request, 'current_user', {}) or {}
    record_audit_log(
        user_id=cu.get('user_id'), role=cu.get('role', 'admin'), user_name=cu.get('identifier', 'Admin'),
        action='LINK_TWIN', target_type='Siswa', target_id=str(a.id),
        keterangan=f"Admin menautkan {a.nama} ({a.nis}) dan {b.nama} ({b.nis}) sebagai saudara kembar"
    )
    return jsonify({"success": True, "message": f"{a.nama} dan {b.nama} ditandai sebagai saudara kembar."})


@biometrik_bp.route('/api/siswa/<int:id>/twin', methods=['DELETE'])
@token_required
@role_required(['admin'])
def unlink_twin(id):
    """Admin: lepas siswa dari grup kembar (grup yang tersisa 1 anggota otomatis dibubarkan)."""
    if not twin_supported():
        return jsonify({"success": False, "message": "Fitur saudara kembar belum aktif di server."}), 400
    s_ = Siswa.query.get(id)
    if not s_:
        return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404
    gid = getattr(s_, 'twin_group_id', None)
    if not gid:
        return jsonify({"success": True, "message": "Siswa ini tidak berada di grup kembar."})
    s_.twin_group_id = None
    if hasattr(s_, 'is_twin'):
        s_.is_twin = False
    remaining = Siswa.query.filter(Siswa.twin_group_id == gid, Siswa.id != s_.id).all()
    if len(remaining) <= 1:
        for r in remaining:
            r.twin_group_id = None
            if hasattr(r, 'is_twin'):
                r.is_twin = False
    try:
        db.session.commit()
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e, "Gagal menyimpan. Silakan coba lagi.")
    for sid in [s_.id] + [r.id for r in remaining]:
        invalidate_face_cache(sid)
    cu = getattr(request, 'current_user', {}) or {}
    record_audit_log(
        user_id=cu.get('user_id'), role=cu.get('role', 'admin'), user_name=cu.get('identifier', 'Admin'),
        action='UNLINK_TWIN', target_type='Siswa', target_id=str(s_.id),
        keterangan=f"Admin melepas {s_.nama} ({s_.nis}) dari grup kembar"
    )
    return jsonify({"success": True, "message": f"{s_.nama} dilepas dari grup kembar."})


@biometrik_bp.route('/api/siswa/<int:id>/reset_face', methods=['POST'])
@token_required
@role_required(['admin'])
def reset_siswa_face(id):
    """
    Fitur khusus Admin: Mereset data biometrik wajah siswa agar siswa dapat mendaftarkan ulang sampel wajahnya.
    """
    try:
        siswa = Siswa.query.get(id)
        if not siswa:
            return jsonify({"success": False, "message": "Data siswa tidak ditemukan."}), 404
        
        siswa.face_encoding = None
        db.session.commit()
        invalidate_face_cache(id)
        return jsonify({
            "success": True, 
            "message": f"Biometrik wajah {siswa.nama} ({siswa.kelas}) berhasil direset. Siswa kini dapat mendaftarkan ulang wajahnya."
        })
    except Exception as e:
        db.session.rollback()
        return api_internal_error(e, "Gagal mereset biometrik wajah. Silakan coba lagi.")


# ================= DETEKSI KEHADIRAN ORANG & LIVENESS KEDIPAN =================

import hmac
import hashlib
import secrets
import threading
import time as time_module
import logging
from collections import defaultdict
from config import SECRET_KEY

# Telemetri liveness: baris "liveness event=... key=value" untuk kalibrasi ambang dan audit penolakan.
# Hanya metrik numerik + user_id; TIDAK ada gambar/embedding.
_liveness_logger = logging.getLogger("liveness")
_liveness_log_ts = {}  # {(user_id, event): timestamp} pembatas laju log
LIVENESS_LOG_MIN_INTERVAL_S = 2.0

def _liveness_log(event, user_id, force=False, **metrics):
    now_t = time_module.time()
    key = (user_id, event)
    if not force and now_t - _liveness_log_ts.get(key, 0) < LIVENESS_LOG_MIN_INTERVAL_S:
        return
    _liveness_log_ts[key] = now_t
    if len(_liveness_log_ts) > 5000:  # batasi memori
        cutoff = now_t - 120
        for k in [k for k, t in list(_liveness_log_ts.items()) if t < cutoff]:
            _liveness_log_ts.pop(k, None)
    kv = " ".join(f"{k}={v}" for k, v in metrics.items() if v is not None)
    _liveness_logger.info("liveness event=%s user=%s %s", event, user_id, kv)

# Pelacak sesi liveness kedipan server-side terproteksi thread lock
_liveness_lock = threading.Lock()
# {user_id: {"initial_open": float, "last_closed": float, "last_open": float, "last_update": float}}
_liveness_tracker = defaultdict(dict)
_used_liveness_nonces = {}  # {nonce: timestamp}
_last_nonce_cleanup = 0
_last_tracker_cleanup = 0

def create_liveness_token(user_id, session_token=""):
    """
    Membuat token tantangan liveness sekali pakai (single-use) terenkripsi (HMAC-SHA256) berdurasi 60 detik.
    Menyertakan nonce acak kriptografis dan session_token aktif untuk mencegah replay attack lintas sesi (AUTH-02).
    """
    ts = int(time_module.time())
    nonce = secrets.token_hex(8)
    raw = f"liveness:{user_id}:{session_token}:{ts}:{nonce}"
    sig = hmac.new(SECRET_KEY.encode(), raw.encode(), hashlib.sha256).hexdigest()[:32]
    return f"{user_id}:{ts}:{nonce}:{sig}"

def verify_liveness_token(token, expected_user_id, max_age_seconds=60, consume=True, session_token=""):
    """
    Memverifikasi keabsahan dan masa berlaku liveness token dari kamera serta mencegah replay attack.
    Thread-safe dan menggunakan pembersihan TTL parsial (tidak menghapus nonce aktif).
    """
    global _last_nonce_cleanup
    if not token or not isinstance(token, str):
        return False, "Token verifikasi liveness tidak ditemukan."
    parts = token.split(":")
    if len(parts) != 4:
        return False, "Format token liveness tidak valid."
    uid, ts_str, nonce, sig = parts
    try:
        ts = int(ts_str)
    except ValueError:
        return False, "Timestamp token liveness tidak valid."

    now = int(time_module.time())
    if now - ts > max_age_seconds or ts > now + 10:
        return False, "Sesi verifikasi wajah telah kedaluwarsa (> 60 detik). Mohon ulangi kedipan di depan kamera."

    if str(uid) != str(expected_user_id):
        return False, "Token liveness tidak cocok dengan identitas akun siswa."

    expected_raw = f"liveness:{uid}:{session_token}:{ts}:{nonce}"
    expected_sig = hmac.new(SECRET_KEY.encode(), expected_raw.encode(), hashlib.sha256).hexdigest()[:32]
    if not hmac.compare_digest(sig, expected_sig):
        # Fallback kompatibilitas jika format tanpa session_token/prefix
        legacy_raw = f"{uid}:{ts}:{nonce}"
        legacy_sig = hmac.new(SECRET_KEY.encode(), legacy_raw.encode(), hashlib.sha256).hexdigest()[:32]
        if not hmac.compare_digest(sig, legacy_sig):
            return False, "Tanda tangan token liveness tidak valid (terindikasi pemalsuan)."

    with _liveness_lock:
        # Cegah penggunaan token berulang (Replay Attack)
        if nonce in _used_liveness_nonces:
            return False, "Token liveness sudah pernah digunakan. Mohon ulangi verifikasi kamera."

        if consume:
            _used_liveness_nonces[nonce] = now
            # Pembersihan berkala hanya untuk nonce yang sudah kedaluwarsa (> 120 detik)
            if now - _last_nonce_cleanup > 60:
                cutoff = now - 120
                expired_nonces = [k for k, v in _used_liveness_nonces.items() if v < cutoff]
                for k in expired_nonces:
                    del _used_liveness_nonces[k]
                _last_nonce_cleanup = now

    return True, "Valid"


@biometrik_bp.route('/api/detect_face', methods=['POST'])
@token_required
def detect_face():
    data = request.json or {}
    image_data = data.get('image')
    if not image_data:
        return jsonify({"face_detected": False})
    
    is_present = check_face_present(image_data)
    return jsonify({"face_detected": is_present})


@biometrik_bp.route('/api/detect_liveness', methods=['POST'])
@token_required
def detect_liveness():
    global _last_tracker_cleanup
    data = request.json or {}
    image_data = data.get('image')
    if not image_data:
        return jsonify({"face_detected": False, "eye_state": "UNKNOWN", "openness_score": 0.0})
    
    current_user = getattr(request, 'current_user', {})
    user_id = current_user.get('user_id', 0)
    user_role = str(current_user.get('role', '')).lower()

    # Ambil baseline openness & sharpness sebelumnya (jika ada) untuk ambang relatif adaptif
    with _liveness_lock:
        prev_state = _liveness_tracker.get(user_id, {})
        prev_baseline = prev_state.get('baseline_open')
        prev_sharp = prev_state.get('sharp_baseline')

    try:
        result = analyze_liveness(image_data, baseline_open=prev_baseline, sharp_baseline=prev_sharp)
    except TypeError:
        result = analyze_liveness(image_data, baseline_open=prev_baseline)
    now_t = time_module.time()
    need_face_verification = False
    session_info = {}

    # Jika terdeteksi spoofing layar / replika, segera batalkan sesi
    if result.get('is_spoof'):
        with _liveness_lock:
            _liveness_tracker.pop(user_id, None)
        _liveness_log("spoof_glare", user_id, glare=result.get('glare_ratio'))
        return jsonify(result)

    if result.get('eye_state') == 'MOTION_BLUR':
        _liveness_log(
            "blur_reject", user_id,
            sharp=result.get('face_sharpness'), sharp_crop=result.get('face_sharpness_crop'),
            sharp_base=prev_sharp, score=result.get('openness_score'),
        )

    # Fase 1: Lock super singkat (<0.05ms) HANYA untuk membaca/memperbarui state mata di RAM
    with _liveness_lock:
        # Pembersihan otomatis memori RAM (TTL Eviction) untuk sesi tidak aktif > 120 detik
        if now_t - _last_tracker_cleanup > 30:
            cutoff_tracker = now_t - 120
            stale_uids = [
                uid for uid, st in list(_liveness_tracker.items())
                if not st or st.get('last_update', 0) < cutoff_tracker
            ]
            for uid in stale_uids:
                _liveness_tracker.pop(uid, None)
            _last_tracker_cleanup = now_t

        if result.get('face_detected'):
            eye_state = result.get('eye_state')
            user_state = _liveness_tracker[user_id]

            # Mesin status kedipan (face_utils.update_blink_state): reset otomatis bila sesi idle > 15 dtk
            # dan re-arm bila kedipan lama kedaluwarsa (mencegah sesi macet).
            outcome = update_blink_state(
                user_state, eye_state, now_t,
                score=float(result.get('openness_score', 0.0)),
                sharp=result.get('face_sharpness'),
            )
            if outcome == 'complete':
                need_face_verification = True
                session_info = {
                    "frames": user_state.get('frames'),
                    "elapsed": round(now_t - user_state.get('started', now_t), 2),
                }
                _liveness_tracker.pop(user_id, None)
            elif outcome == 'stale_reset':
                _liveness_log("stale_reset", user_id)
            elif eye_state == 'MOTION_BLUR':
                result['message'] = "Kamera bergoyang atau wajah buram. Tahan posisi tenang di depan kamera."

    # Fase 2: Eksekusi verifikasi wajah di LUAR _liveness_lock (100% paralel antar worker thread)
    if need_face_verification:
        can_issue = True
        if user_role == 'siswa':
            encs, is_med_exempt = get_student_decrypted_encodings(user_id)
            if not is_med_exempt:
                if encs is None or len(encs) == 0:
                    can_issue = False
                    result['liveness_verified'] = False
                    result['message'] = "Data biometrik wajah belum terdaftar."
                    _liveness_log("no_enrollment", user_id, force=True)
                else:
                    try:
                        match = verify_face(image_data, encs, [user_id] * len(encs))
                        if not match.get('success'):
                            can_issue = False
                            result['liveness_verified'] = False
                            result['message'] = "Wajah di kamera tidak cocok dengan data biometrik akun siswa yang login."
                            _liveness_log("identity_mismatch", user_id, force=True, score=match.get('score'),
                                          detail=str(match.get('message', ''))[:60].replace(' ', '_'), **session_info)
                    except Exception:
                        # Fail-closed: Jangan pernah menerbitkan token jika inferensi/verifikasi error
                        can_issue = False
                        result['liveness_verified'] = False
                        result['message'] = "Gagal memverifikasi data biometrik wajah siswa."

        if can_issue:
            session_tok = current_user.get('session_token', '')
            token = create_liveness_token(user_id, session_token=session_tok)
            result['liveness_token'] = token
            result['liveness_verified'] = True
            result['message'] = "Verifikasi liveness berhasil."
            _liveness_log("verified", user_id, force=True, **session_info)

    return jsonify(result)
