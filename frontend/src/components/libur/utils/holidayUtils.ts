import {
  ACCEPTED_IMPORT_EXTENSIONS,
  MAX_ATTACHMENT_SIZE_BYTES,
} from "../constants";

/**
 * Mengirimkan sinyal sinkronisasi antar-tab browser saat kalender libur diperbarui.
 */
export function notifyHolidaySyncChannels(): void {
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const bcAuth = new BroadcastChannel("smkn21_auth_channel");
      bcAuth.postMessage({ type: "HOLIDAY_CHANGED" });
      setTimeout(() => bcAuth.close(), 100);

      const bcAbsensi = new BroadcastChannel("smkn21_absensi_channel");
      bcAbsensi.postMessage({ type: "HOLIDAY_CHANGED" });
      setTimeout(() => bcAbsensi.close(), 100);
    }
  } catch (error) {
    console.warn("BroadcastChannel gagal diinisialisasi:", error);
  }
}

/**
 * Format ukuran berkas ke satuan KB atau MB dengan 1 desimal.
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Validasi ekstensi berkas impor jadwal (Excel / CSV).
 */
export function validateImportFile(file: File): { isValid: boolean; error?: string } {
  const fileNameLower = file.name.toLowerCase();
  const isValidExtension = ACCEPTED_IMPORT_EXTENSIONS.some((ext) =>
    fileNameLower.endsWith(ext)
  );

  if (!isValidExtension) {
    return {
      isValid: false,
      error: "Format berkas harus berupa Excel (.xlsx, .xls) atau CSV (.csv).",
    };
  }

  return { isValid: true };
}

/**
 * Validasi berkas lampiran surat edaran.
 */
export function validateAttachmentFile(file: File): { isValid: boolean; error?: string } {
  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return {
      isValid: false,
      error: "Ukuran berkas melebihi batas 10MB.",
    };
  }
  return { isValid: true };
}

/**
 * Ekstraksi pesan kesalahan dari respons API / Axios error secara aman tanpa tipe `any`.
 */
export function extractErrorMessage(error: unknown, fallbackMessage: string): string {
  if (typeof error === "object" && error !== null) {
    const errObj = error as {
      response?: {
        data?: {
          message?: string;
          error?: string;
        };
      };
      message?: string;
    };

    if (errObj.response?.data?.message) {
      return errObj.response.data.message;
    }
    if (errObj.response?.data?.error) {
      return errObj.response.data.error;
    }
    if (errObj.message) {
      return errObj.message;
    }
  }
  return fallbackMessage;
}

