import api from "./api";

/**
 * Konversi URL-safe Base64 ke Uint8Array (dibutuhkan oleh pushManager.subscribe)
 */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function uint8ArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(label)), ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function isSslServiceWorkerError(err: unknown): boolean {
  const msg = String(err || "").toLowerCase();
  return (
    msg.includes("ssl certificate") ||
    msg.includes("securityerror") ||
    msg.includes("certificate error") ||
    msg.includes("failed to register a serviceworker")
  );
}

const SSL_SW_HELP_MESSAGE =
  "Browser memblokir Service Worker karena sertifikat HTTPS lokal (self-signed). Untuk mengaktifkan Web Push, gunakan domain HTTPS resmi (produksi / Cloudflare Tunnel) atau jalankan lokal di http://localhost:5173 (VITE_NO_SSL=1).";

/**
 * Memastikan Service Worker (/sw.js) terdaftar & aktif dengan batas waktu aman
 * agar tidak pernah menggantung (hang) selamanya saat SW gagal teregistrasi.
 */
async function ensureServiceWorkerRegistration(
  timeoutMs = 5000,
): Promise<ServiceWorkerRegistration> {
  let reg = await navigator.serviceWorker.getRegistration("/");
  if (!reg) {
    reg = await navigator.serviceWorker.register("/sw.js");
  }
  if (reg.active) {
    return reg;
  }
  return await withTimeout(
    navigator.serviceWorker.ready,
    timeoutMs,
    "Service Worker tidak kunjung aktif. Muat ulang halaman lalu coba kembali.",
  );
}

export const isPushSupported = (): boolean => {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
};

export const getPushPermissionState = (): NotificationPermission => {
  if (!isPushSupported()) return "denied";
  return Notification.permission;
};

export interface PushDiagnostics {
  supported: boolean;
  permission: NotificationPermission;
  subscribed: boolean;
  swBlockedBySsl: boolean;
}

export const getPushDiagnostics = async (): Promise<PushDiagnostics> => {
  if (!isPushSupported()) {
    return {
      supported: false,
      permission: "denied",
      subscribed: false,
      swBlockedBySsl: false,
    };
  }

  const permission = Notification.permission;
  try {
    let reg = await navigator.serviceWorker.getRegistration("/");
    if (!reg) {
      reg = await withTimeout(
        navigator.serviceWorker.register("/sw.js"),
        4000,
        "SW_TIMEOUT",
      );
    }
    const sub = await reg.pushManager.getSubscription();
    return {
      supported: true,
      permission,
      subscribed: sub !== null,
      swBlockedBySsl: false,
    };
  } catch (err) {
    return {
      supported: true,
      permission,
      subscribed: false,
      swBlockedBySsl: isSslServiceWorkerError(err),
    };
  }
};

export const isSubscribedToPush = async (): Promise<boolean> => {
  if (!isPushSupported()) return false;
  try {
    const reg = await withTimeout(
      navigator.serviceWorker.getRegistration("/"),
      3000,
      "SW_CHECK_TIMEOUT",
    );
    if (!reg) return false;
    const sub = await reg.pushManager.getSubscription();
    return sub !== null;
  } catch {
    return false;
  }
};

export const subscribeToPush = async (): Promise<{
  success: boolean;
  message: string;
}> => {
  if (!isPushSupported()) {
    return {
      success: false,
      message: "Browser atau perangkat ini tidak mendukung Web Push Notification.",
    };
  }

  try {
    // 1. Minta Izin Notifikasi Sistem ke Pengguna
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return {
        success: false,
        message:
          permission === "denied"
            ? "Izin notifikasi ditolak di browser. Silakan izinkan notifikasi melalui ikon gembok di bilah alamat browser."
            : "Izin notifikasi dibatalkan.",
      };
    }

    // 2. Pastikan Service Worker Aktif (tangkap error sertifikat SSL lokal secara langsung)
    let reg: ServiceWorkerRegistration;
    try {
      reg = await ensureServiceWorkerRegistration(5000);
    } catch (swErr: any) {
      if (isSslServiceWorkerError(swErr)) {
        return { success: false, message: SSL_SW_HELP_MESSAGE };
      }
      return {
        success: false,
        message:
          swErr?.message ||
          "Service Worker belum siap. Muat ulang halaman lalu coba kembali.",
      };
    }

    // 3. Ambil VAPID Public Key dari Backend
    const keyRes = await api.get("/push/vapid_public_key");
    const vapidPublicKey = keyRes.data?.publicKey;
    if (!vapidPublicKey) {
      return {
        success: false,
        message:
          keyRes.data?.message ||
          "Kunci publik VAPID belum tersedia di server.",
      };
    }

    const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);

    // 4. Daftarkan Push Subscription melalui Service Worker
    // Jika langganan lama memakai kunci VAPID berbeda, lepas dulu lalu daftar ulang
    let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options?.applicationServerKey) {
      const existingKey = new Uint8Array(sub.options.applicationServerKey);
      if (!uint8ArraysEqual(existingKey, applicationServerKey)) {
        try {
          await sub.unsubscribe();
        } catch {
          // abaikan
        }
        sub = null;
      }
    }

    if (!sub) {
      try {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey as BufferSource,
        });
      } catch (subErr: any) {
        if (subErr?.name === "InvalidStateError") {
          const stale = await reg.pushManager.getSubscription();
          if (stale) await stale.unsubscribe();
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: applicationServerKey as BufferSource,
          });
        } else {
          throw subErr;
        }
      }
    }

    // 5. Kirim Data Subscription ke Backend
    const subJson = sub.toJSON();
    await api.post("/push/subscribe", {
      subscription: subJson,
    });

    return {
      success: true,
      message: "Notifikasi Web Push PWA berhasil diaktifkan!",
    };
  } catch (error: any) {
    console.error("[PUSH_SERVICE] Gagal mengaktifkan notifikasi:", error);
    if (isSslServiceWorkerError(error)) {
      return { success: false, message: SSL_SW_HELP_MESSAGE };
    }
    const rawMsg = String(
      error?.response?.data?.message || error?.message || "",
    );
    if (rawMsg.toLowerCase().includes("push service error")) {
      return {
        success: false,
        message:
          "Layanan Push Browser menolak koneksi (pastikan tidak memakai Brave/mode Incognito yang memblokir Google Push Service, dan koneksi internet stabil).",
      };
    }
    return {
      success: false,
      message: rawMsg || "Terjadi kesalahan saat mendaftar notifikasi.",
    };
  }
};

export const unsubscribeFromPush = async (): Promise<{
  success: boolean;
  message: string;
}> => {
  if (!isPushSupported()) return { success: true, message: "" };

  try {
    const reg = await withTimeout(
      navigator.serviceWorker.getRegistration("/"),
      3000,
      "SW_UNSUB_TIMEOUT",
    );
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe();
      await api.post("/push/unsubscribe", { endpoint });
    }
    return { success: true, message: "Notifikasi push telah dimatikan." };
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || "Gagal mematikan notifikasi.",
    };
  }
};

export const testPushNotification = async (): Promise<{
  success: boolean;
  message: string;
}> => {
  try {
    const res = await api.post("/push/test");
    return {
      success: Boolean(res.data?.success),
      message: res.data?.message || "Uji coba notifikasi dikirim.",
    };
  } catch (error: any) {
    return {
      success: false,
      message:
        error?.response?.data?.message ||
        "Gagal mengirim notifikasi uji coba.",
    };
  }
};
