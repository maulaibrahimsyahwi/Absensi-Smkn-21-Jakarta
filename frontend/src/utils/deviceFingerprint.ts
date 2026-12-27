/**
 * Device Fingerprint Identifier untuk SMKN 21 Jakarta.
 * Menghasilkan UUID unik persisten per perangkat browser untuk mendeteksi
 * titip absen (1 HP dipakai bergantian oleh banyak siswa).
 */

const STORAGE_KEY = "smkn21_device_id";
let fallbackCounter = 0;

function generateSecureToken(byteLength = 8): string {
  if (typeof crypto !== "undefined") {
    if (typeof crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(byteLength);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    }
    if (typeof crypto.randomUUID === "function") {
      return crypto.randomUUID().replace(/-/g, "").slice(0, byteLength * 2);
    }
  }
  fallbackCounter += 1;
  return `${Date.now().toString(36)}${fallbackCounter.toString(36)}`;
}

export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(STORAGE_KEY);
    if (!id || typeof id !== "string" || id.length < 16) {
      // Generate crypto-random UUID
      if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        id = "dev_" + crypto.randomUUID();
      } else {
        id = `dev_${generateSecureToken(8)}_${Date.now().toString(36)}`;
      }
      localStorage.setItem(STORAGE_KEY, id);
    }
    return id;
  } catch {
    // Fallback jika localStorage diblokir
    return `dev_fallback_${generateSecureToken(6)}`;
  }
}

/**
 * Identifier unik perangkat khusus Kiosk Perpustakaan (Device Binding).
 * Disimpan permanen di localStorage perpus_device_id untuk mengunci terminal absensi.
 */
export function getOrCreateDeviceId(): string {
  try {
    let deviceId = localStorage.getItem("perpus_device_id");
    if (!deviceId) {
      deviceId = `DEV-PERPUS-${generateSecureToken(6).toUpperCase()}-${Date.now()}`;
      localStorage.setItem("perpus_device_id", deviceId);
    }
    return deviceId;
  } catch {
    return `DEV-PERPUS-FALLBACK-${Date.now()}`;
  }
}

