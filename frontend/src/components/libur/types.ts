import type { HolidayEvent, HolidayStatusResponse } from "../../types/libur";

export type { HolidayEvent, HolidayStatusResponse };

export type TabType = "daftar" | "import_file" | "tambah" | "quick_se";

export interface LiburCategoryOption {
  value: string;
  label: string;
  badgeColor: string;
}

export interface DampakPresensiOption {
  value: "libur" | "masuk_khusus";
  label: string;
}

export interface NotificationState {
  type: "success" | "error";
  message: string;
}

export interface HolidayFormData {
  nama: string;
  kategori: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  tipeHari: "libur" | "masuk_khusus";
  keterangan: string;
  fileSurat: File | null;
  lampiranUrl: string;
  lampiranNamaFile: string;
}

export interface ImportStats {
  message: string;
  added?: number;
  skipped?: number;
  errors?: string[];
  isError?: boolean;
}

export interface QuickOverridePayload {
  action: "libur" | "masuk_khusus";
  nama: string;
  keterangan: string;
}

export interface HolidayPreviewData {
  nama?: string;
  judul?: string;
  lampiran_surat?: string | null;
  url?: string | null;
  nama_file_surat?: string | null;
  filename?: string | null;
}

export interface ModalKalenderLiburProps {
  isOpen: boolean;
  onClose: () => void;
  onRefreshStatus?: () => void;
  initialTab?: TabType | string;
  embedded?: boolean;
}

