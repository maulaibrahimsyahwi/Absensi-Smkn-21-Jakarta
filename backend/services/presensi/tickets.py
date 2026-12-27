"""Security gates, thread-safe ticket stores, and twin/signature helpers for presensi."""

import logging
import math
import os
import secrets
import threading
import time as time_module
from flask import jsonify

import face_utils as _face_utils
from config import SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE, MAX_RADIUS_SEKOLAH, SEKOLAH_POLYGON
from models import Siswa
from utils.crypto_utils import decrypt_field
from utils.file_storage import generate_signed_file_url
from utils.helpers import (
    GPS_MIN_ACCURACY_M,
    calculate_distance_meters,
    is_point_in_polygon,
    get_student_decrypted_encodings,
)

try:
    from utils.helpers import get_twin_groups, get_twin_peer_ids
except ImportError:  # patch cache wajah (Tahap 2) belum dipasang: fitur kembar nonaktif
    def get_twin_groups():
        return {}

    def get_twin_peer_ids(siswa_id):
        return []


# ================= GERBANG KEAMANAN BERTAHAP (enforce | warn | off) =================
# warn = catat ke log "presensi gate=..." tetapi tetap meloloskan; dipakai untuk memantau klien sebelum ditegakkan.
_gate_log = logging.getLogger("presensi")


def _mode(name, default):
    v = str(os.environ.get(name, default)).strip().lower()
    return v if v in ("enforce", "warn", "off") else default


def _gate(name, mode, ok, msg, user_id=None, status=403):
    """Mengembalikan (response, status) bila harus memblokir, selain itu None."""
    if ok or mode == "off":
        return None
    _gate_log.info("presensi gate=%s mode=%s user=%s blocked=%s", name, mode, user_id, int(mode == "enforce"))
    if mode == "enforce":
        return jsonify({"success": False, "message": msg}), status
    return None


def _to_float(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _check_definitely_outside_school(latitude, longitude, accuracy, is_mock=False):
    """
    Mengembalikan jarak (meter) bila koordinat sah, bukan mock/emulator, dan bahkan batas terdekat
    lingkaran akurasi GPS (dist - acc) jelas berada di luar area SMKN 21.
    Mencegah pengguna yang jauh di luar sekolah mendapat pesan 'Sinyal GPS terlalu lemah dekat gerbang'
    hanya karena akurasi Wi-Fi/jaringan > 120m.
    """
    if is_mock:
        return None
    try:
        lat = float(latitude)
        lon = float(longitude)
        has_acc = accuracy is not None and str(accuracy).strip() != ''
        acc = float(accuracy) if has_acc else 0.0
    except (TypeError, ValueError):
        return None

    if not (math.isfinite(lat) and math.isfinite(lon) and math.isfinite(acc)):
        return None
    if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
        return None
    if has_acc and (acc <= 0 or acc < GPS_MIN_ACCURACY_M):
        return None

    if is_point_in_polygon(lat, lon, SEKOLAH_POLYGON):
        return None

    dist = calculate_distance_meters(lat, lon, SEKOLAH_LATITUDE, SEKOLAH_LONGITUDE)
    if dist is not None and dist > (MAX_RADIUS_SEKOLAH + max(0.0, acc)):
        return dist
    return None


# ================= TIKET DISAMBIGUASI (kembar / wajah sangat mirip) =================
# Saat 1:N di kiosk tidak bisa memastikan siapa (kembar identik), server TIDAK menolak mentah-mentah: server
# menerbitkan tiket sekali pakai berisi kandidat, lalu operator/siswa memasukkan faktor kedua (digit terakhir NIS).
# Tiket terikat ke akun operator, kedaluwarsa 90 dtk, maksimal 3 percobaan. Nama kandidat TIDAK dibocorkan.
DISAMBIG_TTL_S = 90
DISAMBIG_MAX_ATTEMPTS = 3
DISAMBIG_DIGITS = 3
_disambig_lock = threading.Lock()
_disambig = {}


def _create_disambig_ticket(user_id, candidates, scores):
    now = time_module.time()
    with _disambig_lock:
        for k in [k for k, v in _disambig.items() if v["exp"] < now]:
            _disambig.pop(k, None)
        if len(_disambig) > 500:
            for k in sorted(_disambig, key=lambda x: _disambig[x]["exp"])[:100]:
                _disambig.pop(k, None)
        t = secrets.token_urlsafe(16)
        _disambig[t] = {
            "user_id": user_id,
            "cands": list(candidates),
            "scores": dict(scores),
            "exp": now + DISAMBIG_TTL_S,
            "attempts": 0,
        }
    return t


def _resolve_disambig(ticket, user_id, second_factor):
    """Mengembalikan ({"siswa_id","confidence"}, None) bila berhasil, atau (None, (payload, http_status))."""
    now = time_module.time()
    with _disambig_lock:
        tk = _disambig.get(ticket)
        if tk and tk["exp"] < now:
            _disambig.pop(ticket, None)
            tk = None
        if not tk or str(tk["user_id"]) != str(user_id):  # tiket milik akun lain tidak dihapus oleh permintaan ini
            return None, ({"success": False, "message": "Sesi pemilihan identitas kedaluwarsa. Pindai wajah ulang."}, 400)
        sf = "".join(ch for ch in str(second_factor or "") if ch.isdigit())
        match_ids = []
        if len(sf) >= DISAMBIG_DIGITS:
            for cid in tk["cands"]:
                sw = Siswa.query.get(cid)
                if sw and str(sw.nis or "").strip().endswith(sf):
                    match_ids.append(cid)
        thr = getattr(_face_utils, "COSINE_THRESHOLD", 0.363)
        if len(match_ids) == 1 and tk["scores"].get(match_ids[0], 0.0) >= thr:
            sid = match_ids[0]
            score = tk["scores"][sid]
            _disambig.pop(ticket, None)
            conf = round(min(99.5, max(80.0, 80.0 + (score - thr) / (1.0 - thr) * 19.5)), 1)
            return {"siswa_id": sid, "confidence": conf}, None
        tk["attempts"] += 1
        left = DISAMBIG_MAX_ATTEMPTS - tk["attempts"]
        if left <= 0:
            _disambig.pop(ticket, None)
            return None, ({"success": False, "message": "Terlalu banyak percobaan. Pindai wajah ulang."}, 400)
        return None, ({
            "success": False,
            "needs_disambiguation": True,
            "retry": True,
            "ticket": ticket,
            "digits": DISAMBIG_DIGITS,
            "message": f"Digit NIS tidak cocok. Coba lagi (sisa {left} percobaan).",
        }, 400)


# ================= TIKET KONFIRMASI PERPUSTAKAAN (2 Tahap: Scan Wajah -> Pilih Keperluan) =================
# Tahap 1 (identify_only=True) mengenali wajah tanpa langsung menyimpan kunjungan, lalu menerbitkan tiket
# sekali pakai (berlaku 90 detik, terikat sesi kiosk) agar Tahap 2 cukup mengirim confirm_ticket + keperluan.
PERPUS_CONFIRM_TTL_S = 90
_perpus_confirm_lock = threading.Lock()
_perpus_confirm = {}


def _create_perpus_confirm_ticket(user_id, siswa_id, confidence):
    now = time_module.time()
    with _perpus_confirm_lock:
        for k in [k for k, v in _perpus_confirm.items() if v["exp"] < now]:
            _perpus_confirm.pop(k, None)
        if len(_perpus_confirm) > 500:
            for k in sorted(_perpus_confirm, key=lambda x: _perpus_confirm[x]["exp"])[:100]:
                _perpus_confirm.pop(k, None)
        t = secrets.token_urlsafe(16)
        _perpus_confirm[t] = {
            "user_id": user_id,
            "siswa_id": siswa_id,
            "confidence": confidence,
            "exp": now + PERPUS_CONFIRM_TTL_S,
        }
    return t


def _consume_perpus_confirm_ticket(ticket, user_id):
    """Mengembalikan ({"siswa_id","confidence"}, None) bila valid, atau (None, (payload, http_status))."""
    now = time_module.time()
    with _perpus_confirm_lock:
        tk = _perpus_confirm.get(ticket)
        if tk and tk["exp"] < now:
            _perpus_confirm.pop(ticket, None)
            tk = None
        if not tk or str(tk["user_id"]) != str(user_id):
            return None, ({"success": False, "message": "Sesi konfirmasi kunjungan kedaluwarsa. Silakan pindai wajah ulang."}, 400)
        _perpus_confirm.pop(ticket, None)
        return {"siswa_id": tk["siswa_id"], "confidence": tk["confidence"]}, None


def _resolve_siswa_signature_url(siswa):
    """Mengembalikan URL/Data URI tanda tangan digital terdaftar siswa (aman untuk <img>)."""
    if not siswa or not siswa.tanda_tangan:
        return None
    val = decrypt_field(siswa.tanda_tangan)
    if val and str(val).startswith('/static/uploads/'):
        return generate_signed_file_url(val)
    return val


def _build_perpus_siswa_payload(siswa):
    sig_url = _resolve_siswa_signature_url(siswa)
    return {
        "id": siswa.id,
        "nama": siswa.nama,
        "kelas": siswa.kelas,
        "nis": siswa.nis,
        "has_signature": bool(siswa.tanda_tangan),
        "tanda_tangan": sig_url,
    }


def _ambiguity_response(result, expected_siswa_id, user_id):
    """Respons untuk hasil verify_face ambigu: tiket faktor kedua (kiosk) atau rujukan ke Guru Piket (mandiri)."""
    if expected_siswa_id:
        return jsonify({
            "success": False,
            "needs_piket": True,
            "message": "Wajah Anda terlalu mirip dengan saudara kembar yang terdaftar sehingga sistem tidak dapat memastikan identitas. Hubungi Guru Piket untuk verifikasi manual.",
        }), 400
    ticket = _create_disambig_ticket(user_id, result.get("candidates", []), result.get("candidate_scores", {}))
    return jsonify({
        "success": False,
        "needs_disambiguation": True,
        "ticket": ticket,
        "digits": DISAMBIG_DIGITS,
        "message": f"Wajah mirip lebih dari satu siswa. Masukkan {DISAMBIG_DIGITS} digit terakhir NIS untuk memastikan.",
    }), 409


def _twin_pool(siswa_id, own_encs):
    """(encodings, ids) milik siswa + saudara kembarnya, agar 1:1 mandiri tidak bisa dimenangkan saudara kembar."""
    own = own_encs if own_encs is not None else []
    peers = get_twin_peer_ids(siswa_id)
    if not peers:
        return own, [siswa_id] * len(own)
    encs = [list(e) for e in own]
    ids = [siswa_id] * len(encs)
    for pid in peers:
        pe, _ = get_student_decrypted_encodings(pid)
        for e in (pe or []):
            encs.append(list(e))
            ids.append(pid)
    return encs, ids
