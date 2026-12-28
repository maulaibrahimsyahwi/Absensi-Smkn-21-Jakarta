"""
Modul Layanan Notifikasi Web Push (PWA Push Service) SMKN 21 Jakarta.
Menggunakan protokol standar W3C Web Push & RFC 8292 (VAPID).
Mendukung notifikasi ke Siswa, Admin, Petugas Piket, dan Perpustakaan.
"""

import ipaddress
import json
import logging
import secrets
import socket
from urllib.parse import urlparse
from pywebpush import webpush, WebPushException
from config import VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_CLAIM_EMAIL, now_wib
from models import db, PushSubscription

logger = logging.getLogger(__name__)

# Daftar resmi domain penyedia layanan W3C Web Push (Anti-SSRF / AUD-01)
ALLOWED_PUSH_EXACT_HOSTS = frozenset({
    "fcm.googleapis.com",
    "android.googleapis.com",
    "updates.push.services.mozilla.com",
    "push.services.mozilla.com",
    "web.push.apple.com",
})

ALLOWED_PUSH_HOST_SUFFIXES = (
    ".push.services.mozilla.com",
    ".push.apple.com",
    ".notify.windows.com",
    ".push.samsungosp.com",
)

PUSH_REQUEST_TIMEOUT_SECONDS = 5


def _is_global_ip(ip_str: str) -> bool:
    """Memastikan alamat IP bersifat publik global (bukan private/loopback/link-local/reserved)."""
    try:
        ip_obj = ipaddress.ip_address(ip_str)
    except ValueError:
        return False
    return bool(
        ip_obj.is_global
        and not ip_obj.is_private
        and not ip_obj.is_loopback
        and not ip_obj.is_link_local
        and not ip_obj.is_multicast
        and not ip_obj.is_reserved
        and not ip_obj.is_unspecified
    )


def validate_push_endpoint(endpoint: str) -> tuple[bool, str]:
    """
    Validasi ketat URL endpoint Web Push untuk mencegah SSRF (CWE-918):
    1. Wajib HTTPS tanpa kredensial inline dan port standar (443).
    2. Menolak alamat IP literal.
    3. Host wajib cocok allowlist resmi layanan Web Push browser (FCM, Mozilla, Apple, WNS, Samsung).
    4. Jika DNS dapat diresolusi, setiap IP tujuan wajib bersifat global (anti DNS rebinding).
    """
    if not endpoint or not isinstance(endpoint, str):
        return False, "Endpoint Web Push wajib berupa teks URL yang sah."

    endpoint = endpoint.strip()
    if len(endpoint) > 2048 or any(ch in endpoint for ch in ("\r", "\n", "\x00", " ")):
        return False, "Format endpoint Web Push tidak valid."

    try:
        parsed = urlparse(endpoint)
    except Exception:
        return False, "URL endpoint Web Push tidak dapat diurai."

    if parsed.scheme.lower() != "https":
        return False, "Endpoint Web Push wajib menggunakan protokol HTTPS."

    if parsed.username or parsed.password:
        return False, "Endpoint Web Push tidak boleh menyertakan kredensial pada URL."

    try:
        port = parsed.port
    except ValueError:
        return False, "Port pada endpoint Web Push tidak valid."
    if port not in (None, 443):
        return False, "Endpoint Web Push hanya diizinkan pada port HTTPS standar (443)."

    host = (parsed.hostname or "").strip().lower().rstrip(".")
    if not host:
        return False, "Host endpoint Web Push tidak valid."

    # Tolak semua IP literal (IPv4 maupun IPv6)
    try:
        ipaddress.ip_address(host)
        return False, "Endpoint Web Push tidak boleh berupa alamat IP langsung."
    except ValueError:
        pass

    is_allowed_host = (
        host in ALLOWED_PUSH_EXACT_HOSTS
        or any(host.endswith(suffix) and len(host) > len(suffix) for suffix in ALLOWED_PUSH_HOST_SUFFIXES)
    )
    if not is_allowed_host:
        return False, "Domain endpoint Web Push tidak termasuk penyedia layanan push browser yang diizinkan."

    # Validasi resolusi DNS terhadap IP non-global (anti DNS rebinding ke jaringan internal)
    try:
        addr_infos = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
        for info in addr_infos:
            resolved_ip = info[4][0]
            if not _is_global_ip(resolved_ip):
                safe_host = str(host).replace("\r", "").replace("\n", "")[:120]
                safe_ip = str(resolved_ip).replace("\r", "").replace("\n", "")[:64]
                logger.warning("[SECURITY] Push endpoint '%s' meresolusi ke IP non-publik: %s", safe_host, safe_ip)
                return False, "Endpoint Web Push mengarah ke alamat jaringan yang tidak diizinkan."
    except socket.gaierror:
        # Jika lingkungan offline/test tanpa DNS keluar, allowlist domain resmi tetap menjadi pembatas utama
        pass
    except Exception:
        return False, "Gagal memvalidasi tujuan jaringan endpoint Web Push."

    return True, "OK"


def is_push_configured():
    """Memeriksa apakah pasangan kunci VAPID Web Push telah dikonfigurasi."""
    return bool(VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY)


def save_subscription(user_id, role, endpoint, p256dh, auth, user_agent=None):
    """
    Menyimpan atau memperbarui langganan Web Push pengguna dengan validasi anti-SSRF
    serta proteksi kepemilikan langganan (anti-hijacking).
    """
    if not endpoint or not p256dh or not auth:
        return False, "Data langganan tidak lengkap"

    endpoint = str(endpoint).strip()
    p256dh = str(p256dh).strip()
    auth = str(auth).strip()

    is_valid_ep, ep_msg = validate_push_endpoint(endpoint)
    if not is_valid_ep:
        return False, ep_msg

    if len(p256dh) > 256 or len(auth) > 128:
        return False, "Kunci enkripsi langganan Web Push tidak valid."

    try:
        sub = PushSubscription.query.filter_by(endpoint=endpoint).first()
        if not sub:
            sub = PushSubscription(
                user_id=user_id,
                role=role or 'siswa',
                endpoint=endpoint,
                p256dh=p256dh,
                auth=auth,
                user_agent=user_agent
            )
            db.session.add(sub)
        else:
            same_owner = (
                str(sub.user_id) == str(user_id)
                and str(sub.role or '').lower() == str(role or 'siswa').lower()
            )
            same_browser_keys = (
                bool(sub.p256dh and sub.auth)
                and secrets.compare_digest(str(sub.p256dh), p256dh)
                and secrets.compare_digest(str(sub.auth), auth)
            )
            if not same_owner and not same_browser_keys:
                return False, "Endpoint langganan sudah terdaftar pada akun lain."

            sub.user_id = user_id
            sub.role = role or sub.role
            sub.p256dh = p256dh
            sub.auth = auth
            sub.user_agent = user_agent
            sub.updated_at = now_wib()

        db.session.commit()
        return True, "Langganan notifikasi berhasil disimpan"
    except Exception as e:
        db.session.rollback()
        logger.error(f"[PUSH_SERVICE] Gagal menyimpan subscription: {e}")
        return False, "Terjadi kesalahan saat menyimpan langganan notifikasi."


def remove_subscription(endpoint):
    """
    Menghapus langganan Web Push (saat logout atau izin dicabut).
    """
    try:
        sub = PushSubscription.query.filter_by(endpoint=endpoint).first()
        if sub:
            db.session.delete(sub)
            db.session.commit()
        return True
    except Exception as e:
        db.session.rollback()
        logger.error(f"[PUSH_SERVICE] Gagal menghapus subscription: {e}")
        return False


def _send_to_sub(sub, payload_json):
    """
    Mengirim satu notifikasi ke satu endpoint PushSubscription.
    Jika subscription sudah kadaluarsa (HTTP 404 / 410 Gone), otomatis dihapus.
    """
    if not is_push_configured():
        logger.warning("[PUSH_SERVICE] VAPID key belum dikonfigurasi, pengiriman dilewati.")
        return False

    # Defense-in-depth: validasi ulang endpoint sebelum koneksi keluar (cegah SSRF dari baris DB lama)
    is_valid_ep, ep_msg = validate_push_endpoint(sub.endpoint)
    if not is_valid_ep:
        logger.warning(f"[SECURITY] Memblokir pengiriman Web Push ke endpoint tidak sah (sub #{sub.id}): {ep_msg}")
        return False

    subscription_info = {
        "endpoint": sub.endpoint,
        "keys": {
            "p256dh": sub.p256dh,
            "auth": sub.auth
        }
    }
    try:
        webpush(
            subscription_info=subscription_info,
            data=payload_json,
            vapid_private_key=VAPID_PRIVATE_KEY,
            vapid_claims={"sub": VAPID_CLAIM_EMAIL},
            timeout=PUSH_REQUEST_TIMEOUT_SECONDS,
        )
        return True
    except WebPushException as ex:
        # Jika endpoint sudah kadaluarsa atau tidak valid di browser push service
        if ex.response is not None and ex.response.status_code in [404, 410]:
            logger.info(f"[PUSH_SERVICE] Langganan usang ({ex.response.status_code}), menghapus endpoint: {sub.endpoint[:40]}...")
            try:
                db.session.delete(sub)
                db.session.commit()
            except Exception:
                db.session.rollback()
        else:
            logger.warning(f"[PUSH_SERVICE] Gagal mengirim webpush ke sub #{sub.id}: {ex}")
        return False
    except Exception as e:
        logger.error(f"[PUSH_SERVICE] Kesalahan tak terduga saat webpush ke sub #{sub.id}: {e}")
        return False


def send_push_to_user(user_id, role, title, body, icon=None, badge=None, url="/portal-siswa", tag=None, data=None):
    """
    Mengirim notifikasi push ke semua perangkat aktif milik seorang user_id & role tertentu.
    """
    if not user_id or not is_push_configured():
        return 0

    subs = PushSubscription.query.filter_by(user_id=user_id, role=role).all()
    if not subs:
        return 0

    payload = {
        "title": title,
        "body": body,
        "icon": icon or "/icon-192.png",
        "badge": badge or "/icon-192.png",
        "url": url or "/portal-siswa",
        "tag": tag or "smkn21-general",
        "data": data or {}
    }
    payload_json = json.dumps(payload)

    success_count = 0
    for sub in subs:
        if _send_to_sub(sub, payload_json):
            success_count += 1

    return success_count


def send_push_broadcast(title, body, role=None, icon=None, badge=None, url="/portal-siswa", tag=None, data=None):
    """
    Mengirim notifikasi broadcast ke seluruh subscriber atau peran tertentu.
    """
    if not is_push_configured():
        return 0

    query = PushSubscription.query
    if role:
        query = query.filter_by(role=role)
    subs = query.all()

    if not subs:
        return 0

    payload = {
        "title": title,
        "body": body,
        "icon": icon or "/icon-192.png",
        "badge": badge or "/icon-192.png",
        "url": url or "/portal-siswa",
        "tag": tag or "smkn21-broadcast",
        "data": data or {}
    }
    payload_json = json.dumps(payload)

    success_count = 0
    for sub in subs:
        if _send_to_sub(sub, payload_json):
            success_count += 1

    return success_count

