"""
Modul Endpoint Web Push Notification (PWA Push) SMKN 21 Jakarta.
"""

from flask import Blueprint, request, jsonify
from config import VAPID_PUBLIC_KEY
from models import PushSubscription
from utils.push_service import (
    save_subscription,
    remove_subscription,
    send_push_to_user,
    is_push_configured,
)
from utils.auth_middleware import token_required

push_bp = Blueprint('push', __name__)


@push_bp.route('/api/push/vapid_public_key', methods=['GET'])
def get_vapid_public_key():
    """
    Mengembalikan VAPID Public Key untuk inisialisasi Web Push di Service Worker browser.
    """
    if not is_push_configured():
        return jsonify({
            "success": False,
            "message": "Kunci VAPID Web Push belum dikonfigurasi di server."
        }), 503

    return jsonify({
        "success": True,
        "publicKey": VAPID_PUBLIC_KEY
    }), 200


@push_bp.route('/api/push/status', methods=['GET'])
@token_required
def get_push_status():
    """
    Mengembalikan status kesiapan Web Push server dan jumlah perangkat terdaftar untuk akun aktif.
    """
    curr = getattr(request, 'current_user', {})
    user_id = curr.get('user_id')
    role = curr.get('role', 'siswa')
    sub_count = PushSubscription.query.filter_by(user_id=user_id, role=role).count() if user_id else 0
    return jsonify({
        "success": True,
        "configured": is_push_configured(),
        "subscription_count": sub_count,
    }), 200


@push_bp.route('/api/push/subscribe', methods=['POST'])
@token_required
def subscribe():
    """
    Mendaftarkan subscription push endpoint dari browser pengguna (PWA).
    Dilindungi @token_required agar sesi aktif & identitas pengguna terverifikasi penuh.
    """
    data = request.get_json(silent=True) or {}
    subscription = data.get('subscription') or {}
    endpoint = subscription.get('endpoint') or data.get('endpoint')
    keys = subscription.get('keys') or data.get('keys') or {}
    p256dh = keys.get('p256dh')
    auth = keys.get('auth')

    if not endpoint or not p256dh or not auth:
        return jsonify({
            "success": False,
            "message": "Parameter subscription tidak lengkap (endpoint, p256dh, auth diperlukan)."
        }), 400

    curr = getattr(request, 'current_user', {})
    user_id = curr.get('user_id')
    role = curr.get('role', 'siswa')

    user_agent = request.headers.get('User-Agent', '')[:250]
    success, msg = save_subscription(
        user_id=user_id,
        role=role,
        endpoint=endpoint,
        p256dh=p256dh,
        auth=auth,
        user_agent=user_agent
    )

    if success:
        return jsonify({
            "success": True,
            "message": "Notifikasi Web Push berhasil diaktifkan."
        }), 200
    else:
        status_code = 403 if "akun lain" in (msg or "").lower() else (
            500 if "kesalahan saat menyimpan" in (msg or "").lower() else 400
        )
        return jsonify({
            "success": False,
            "message": f"Gagal mengaktifkan notifikasi: {msg}"
        }), status_code


@push_bp.route('/api/push/unsubscribe', methods=['POST'])
@token_required
def unsubscribe():
    """
    Menghapus subscription push endpoint dari basis data dengan validasi kepemilikan (Anti-IDOR).
    """
    data = request.get_json(silent=True) or {}
    endpoint = data.get('endpoint')
    if not endpoint:
        return jsonify({
            "success": False,
            "message": "Endpoint diperlukan untuk unsubscribe."
        }), 400

    curr = getattr(request, 'current_user', {})
    user_id = curr.get('user_id')
    role = str(curr.get('role', '')).lower()

    existing = PushSubscription.query.filter_by(endpoint=endpoint).first()
    if existing and role != 'admin':
        if str(existing.user_id) != str(user_id) or str(existing.role).lower() != role:
            return jsonify({
                "success": False,
                "message": "Akses ditolak: Anda tidak berwenang menghapus langganan notifikasi milik pengguna lain."
            }), 403

    success = remove_subscription(endpoint)
    return jsonify({
        "success": success,
        "message": "Langganan notifikasi berhasil dihapus." if success else "Gagal menghapus langganan."
    }), 200


@push_bp.route('/api/push/test', methods=['POST'])
@token_required
def test_push():
    """
    Endpoint uji coba untuk mengirim satu notifikasi push langsung ke perangkat pengguna yang sedang login.
    """
    if not is_push_configured():
        return jsonify({
            "success": False,
            "sent_count": 0,
            "message": "Layanan Web Push belum dikonfigurasi (VAPID key tidak tersedia)."
        }), 503

    curr = getattr(request, 'current_user', {})
    user_id = curr.get('user_id')
    role = str(curr.get('role', 'siswa')).lower()

    target_url = (
        "/portal-siswa"
        if role == 'siswa'
        else "/portal-piket"
        if role == 'piket'
        else "/perpus"
        if role == 'perpus'
        else "/portal-admin"
    )

    sent = send_push_to_user(
        user_id=user_id,
        role=role,
        title="Notifikasi SMKN 21 Aktif",
        body="Notifikasi SMKN 21 Jakarta sudah aktif di perangkat ini.",
        url=target_url,
        tag="smkn21-test-push"
    )

    if sent > 0:
        return jsonify({
            "success": True,
            "sent_count": sent,
            "message": f"Notifikasi uji coba berhasil dikirim ke {sent} perangkat aktif Anda."
        }), 200

    return jsonify({
        "success": False,
        "sent_count": 0,
        "message": "Gagal mengirim notifikasi uji coba: belum ada perangkat aktif terdaftar atau langganan browser kedaluwarsa. Coba matikan lalu aktifkan ulang notifikasi."
    }), 200

