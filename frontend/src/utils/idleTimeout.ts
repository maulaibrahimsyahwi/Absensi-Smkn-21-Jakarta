/**
 * Utility untuk manajemen pengaturan waktu idle layar (Idle Lock Screen)
 * SMKN 21 Jakarta.
 */

export type IdleTimeoutOption = 5 | 10 | 15 | 30 | 60 | 0;

export const IDLE_TIMEOUT_STORAGE_KEY = "smkn21_idle_timeout_minutes";
export const IDLE_TIMEOUT_CHANGE_EVENT = "smkn21_idle_timeout_change";

export interface IdleOptionDetail {
  value: IdleTimeoutOption;
  label: string;
}

export const IDLE_TIMEOUT_OPTIONS: IdleOptionDetail[] = [
  {
    value: 5,
    label: "5 Menit",
  },
  {
    value: 10,
    label: "10 Menit",
  },
  {
    value: 15,
    label: "15 Menit",
  },
  {
    value: 30,
    label: "30 Menit",
  },
  {
    value: 60,
    label: "60 Menit",
  },
  {
    value: 0,
    label: "Nonaktif",
  },
];

/**
 * Membaca nilai timeout idle yang tersimpan di localStorage.
 * Nilai default: 15 menit.
 */
export function getStoredIdleTimeout(): IdleTimeoutOption {
  if (typeof window === "undefined") return 15;
  try {
    const raw = localStorage.getItem(IDLE_TIMEOUT_STORAGE_KEY);
    if (raw === null) return 15;
    const num = Number(raw);
    const valid = [0, 5, 10, 15, 30, 60];
    if (valid.includes(num)) {
      return num as IdleTimeoutOption;
    }
    return 15;
  } catch {
    return 15;
  }
}

/**
 * Menyimpan nilai timeout idle ke localStorage dan memicu event sinkronisasi.
 */
export function setStoredIdleTimeout(minutes: IdleTimeoutOption): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(IDLE_TIMEOUT_STORAGE_KEY, String(minutes));
    window.dispatchEvent(
      new CustomEvent<IdleTimeoutOption>(IDLE_TIMEOUT_CHANGE_EVENT, {
        detail: minutes,
      }),
    );
  } catch {
    // Abaikan jika private browsing atau quota storage penuh
  }
}

/**
 * Format label ringkas untuk tampilan status.
 */
export function formatIdleTimeoutLabel(minutes: IdleTimeoutOption): string {
  if (minutes === 0) return "Tidak usah (Nonaktif)";
  if (minutes === 60) return "60 Menit (1 Jam)";
  return `${minutes} Menit`;
}
