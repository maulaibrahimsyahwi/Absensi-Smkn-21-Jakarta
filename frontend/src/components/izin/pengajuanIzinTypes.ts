export type JenisIzin = "Sakit" | "Izin";

export interface SiswaRingkas {
  id?: number | string;
  nama: string;
  nis: string;
  kelas?: string;
}

export interface GeoLocationState {
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  loading: boolean;
  error: string | null;
  simulated?: boolean;
}

export interface SuratMeta {
  name: string;
  size: number;
  isPdf: boolean;
}

export interface SubmittedIzinReceipt {
  id?: number | string;
  nama: string;
  nis: string;
  kelas: string;
  jenis: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  alasan: string;
  durasi?: number;
  latitude?: number | null;
  longitude?: number | null;
  status_pengajuan?: string;
  [key: string]: unknown;
}

export interface ChecklistItem {
  label: string;
  ok: boolean;
}

export const MAX_SURAT_BYTES = 3 * 1024 * 1024; // Maksimal 3 MB
const MAX_IMAGE_DIMENSION = 1280;
const JPEG_QUALITY = 0.78;

export const SIMULATED_DEV_COORDS = {
  latitude: -6.158,
  longitude: 106.852,
  accuracy: 15,
} as const;

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getTodayWibDateString(): string {
  return new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Jakarta",
  });
}

export function hitungDurasiHari(
  tanggalMulai: string,
  tanggalSelesai: string,
): number {
  if (!tanggalMulai || !tanggalSelesai) return 1;
  const start = new Date(tanggalMulai);
  const end = new Date(tanggalSelesai);
  const diffTime = end.getTime() - start.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
  return diffDays > 0 ? diffDays : 1;
}

export type ProcessedSuratResult =
  | { ok: true; dataUrl: string; meta: SuratMeta }
  | { ok: false; error: string };

/**
 * Validasi format berkas lampiran (JPG, PNG, atau PDF · Maks. 3 MB),
 * serta kompresi citra ke maksimum 1280×1280 JPEG kualitas 0.78.
 */
export function processSuratAttachmentFile(
  file: File,
): Promise<ProcessedSuratResult> {
  const lowerName = file.name.toLowerCase();
  const isJpg =
    file.type === "image/jpeg" ||
    file.type === "image/jpg" ||
    lowerName.endsWith(".jpg") ||
    lowerName.endsWith(".jpeg");
  const isPng = file.type === "image/png" || lowerName.endsWith(".png");
  const isPdf = file.type === "application/pdf" || lowerName.endsWith(".pdf");

  if (!isJpg && !isPng && !isPdf) {
    return Promise.resolve({
      ok: false,
      error:
        "Format berkas tidak didukung. Lampiran bukti hanya boleh berupa JPG, PNG, atau PDF.",
    });
  }

  if (file.size > MAX_SURAT_BYTES) {
    return Promise.resolve({
      ok: false,
      error: `Ukuran berkas (${formatFileSize(file.size)}) melebihi batas maksimal 3 MB.`,
    });
  }

  if (isPdf) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const dataUrl = event.target?.result;
        if (typeof dataUrl === "string") {
          resolve({
            ok: true,
            dataUrl,
            meta: { name: file.name, size: file.size, isPdf: true },
          });
        } else {
          resolve({ ok: false, error: "Gagal membaca berkas PDF." });
        }
      };
      reader.onerror = () =>
        resolve({ ok: false, error: "Gagal membaca berkas PDF." });
      reader.readAsDataURL(file);
    });
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const rawSrc = event.target?.result;
      if (typeof rawSrc !== "string") {
        resolve({ ok: false, error: "Gagal membaca berkas gambar." });
        return;
      }
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_IMAGE_DIMENSION) {
            height *= MAX_IMAGE_DIMENSION / width;
            width = MAX_IMAGE_DIMENSION;
          }
        } else if (height > MAX_IMAGE_DIMENSION) {
          width *= MAX_IMAGE_DIMENSION / height;
          height = MAX_IMAGE_DIMENSION;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({ ok: false, error: "Gagal memproses pratinjau gambar." });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedDataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
        resolve({
          ok: true,
          dataUrl: compressedDataUrl,
          meta: { name: file.name, size: file.size, isPdf: false },
        });
      };
      img.onerror = () =>
        resolve({ ok: false, error: "Berkas gambar tidak valid atau rusak." });
      img.src = rawSrc;
    };
    reader.onerror = () =>
      resolve({ ok: false, error: "Gagal membaca berkas gambar." });
    reader.readAsDataURL(file);
  });
}
