import type { StudentPlacementRecord } from "./FormPengajuanPklSiswa";

export interface PlacementInfo {
  id: number;
  nama_perusahaan: string;
  bidang_usaha?: string;
  alamat_perusahaan?: string;
  kota_perusahaan?: string;
  tahun_ajaran: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  pembimbing_sekolah?: string;
  pembimbing_dudi?: string;
  status: string;
}

export interface LogbookItem {
  id: number;
  tanggal: string;
  waktu_absen: string;
  jam_absen: string;
  status_kehadiran: string;
  nama_perusahaan: string;
  kota_perusahaan?: string;
  maps_url?: string | null;
  kegiatan: string;
  kendala?: string;
  foto_kegiatan?: string | null;
  has_foto?: boolean;
  catatan_pembimbing?: string;
}

export interface PklMeResponse {
  success: boolean;
  is_kelas_xii?: boolean;
  pendaftaran_pkl_dibuka?: boolean;
  has_active_pkl: boolean;
  in_active_period: boolean;
  cutoff_time: string;
  is_school_day: boolean;
  holiday_message?: string | null;
  active_placement: PlacementInfo | null;
  pending_placement?: StudentPlacementRecord | null;
  rejected_placement?: StudentPlacementRecord | null;
  today_logbook: LogbookItem | null;
  recent_logbooks: LogbookItem[];
}

export interface VerifiedSession {
  token: string;
  jam_scan: string;
  status_kehadiran: string;
  latitude: number;
  longitude: number;
  maps_url: string;
}

export interface PklGeoState {
  loading: boolean;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  isMock: boolean;
  error: string | null;
}

/** Kompresi gambar client-side ke JPEG max 1024px agar hemat kuota & cepat diunggah. */
export function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca berkas gambar."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Berkas gambar tidak valid."));
      img.onload = () => {
        const MAX_DIM = 1024;
        let { width, height } = img;
        if (width > MAX_DIM || height > MAX_DIM) {
          if (width >= height) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Kanvas browser tidak tersedia."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}
