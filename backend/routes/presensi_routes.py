"""Flask Blueprint router for attendance (harian, perpustakaan, lokasi, offline sync)."""

from flask import Blueprint, jsonify

from config import SEKOLAH_INFO
from utils.auth_middleware import token_required, role_required

from services.presensi.harian_service import handle_get_status_today, handle_verify_harian
from services.presensi.perpus_service import (
    handle_verify_perpus,
    handle_submit_perpus_tamu,
    handle_get_perpus_signature,
)
from services.presensi.offline_sync_service import handle_sync_offline

# Backward-compatible re-exports pointing to the shared singleton locks/stores & helpers
from services.presensi.tickets import (  # noqa: F401
    DISAMBIG_TTL_S,
    DISAMBIG_MAX_ATTEMPTS,
    DISAMBIG_DIGITS,
    _disambig_lock,
    _disambig,
    _create_disambig_ticket,
    _resolve_disambig,
    PERPUS_CONFIRM_TTL_S,
    _perpus_confirm_lock,
    _perpus_confirm,
    _create_perpus_confirm_ticket,
    _consume_perpus_confirm_ticket,
    _mode,
    _gate,
    _to_float,
    _resolve_siswa_signature_url,
    _build_perpus_siswa_payload,
    _ambiguity_response,
    _twin_pool,
)

presensi_bp = Blueprint('presensi', __name__)


@presensi_bp.route('/api/presensi/status_today', methods=['GET'])
@token_required
def get_status_today():
    """
    Memeriksa apakah siswa sudah melakukan presensi harian pada hari ini.
    Menyertakan server_timestamp untuk sinkronisasi Anti-NTP serta info Tahun Ajaran dan Semester aktif.
    """
    return handle_get_status_today()


@presensi_bp.route('/api/verify_harian', methods=['POST'])
@token_required
def verify_harian():
    """Verifikasi biometrik presensi harian (mandiri siswa & kiosk guru piket/admin)."""
    return handle_verify_harian()


@presensi_bp.route('/api/verify_perpus', methods=['POST'])
@presensi_bp.route('/api/perpustakaan/verify', methods=['POST'])
@token_required
def verify_perpus():
    """Verifikasi biometrik kunjungan perpustakaan (1-tahap & 2-tahap konfirmasi kiosk)."""
    return handle_verify_perpus()


@presensi_bp.route('/api/absensi_perpus/tamu', methods=['POST'])
@token_required
@role_required(['admin', 'piket', 'perpus'])
def submit_perpus_tamu():
    """Mencatat kunjungan Tamu Sekolah di Perpustakaan beserta tanda tangan digital terenkripsi."""
    return handle_submit_perpus_tamu()


@presensi_bp.route('/api/absensi_perpus/<int:visit_id>/signature', methods=['GET'])
@token_required
@role_required(['admin', 'piket', 'perpus'])
def get_perpus_signature(visit_id):
    """Mengambil tanda tangan digital pengunjung perpustakaan (anggota terdaftar maupun tamu) secara aman."""
    return handle_get_perpus_signature(visit_id)


@presensi_bp.route('/api/sekolah/lokasi', methods=['GET'])
def get_sekolah_lokasi():
    """Mengembalikan informasi koordinat & poligon area resmi SMKN 21 Jakarta."""
    return jsonify(SEKOLAH_INFO)


@presensi_bp.route('/api/presensi/sync_offline', methods=['POST'])
@token_required
def sync_offline():
    """Sinkronisasi batch antrean presensi offline darurat (kiosk & mandiri siswa)."""
    return handle_sync_offline()
