import type { LiburCategoryOption, DampakPresensiOption } from "./types";

export const KATEGORI_OPTIONS: LiburCategoryOption[] = [
  {
    value: "libur_semester",
    label: "Libur Semester / Kenaikan Kelas",
    badgeColor: "bg-purple-100 text-purple-800 border-purple-200",
  },
  {
    value: "libur_nasional",
    label: "Hari Libur Nasional",
    badgeColor: "bg-rose-100 text-rose-800 border-rose-200",
  },
  {
    value: "cuti_bersama",
    label: "Cuti Bersama Pemerintah",
    badgeColor: "bg-amber-100 text-amber-800 border-amber-200",
  },
  {
    value: "khusus",
    label: "Libur Khusus / Kegiatan Sekolah",
    badgeColor: "bg-blue-100 text-blue-800 border-blue-200",
  },
];

export const DAMPAK_PRESENSI_OPTIONS: DampakPresensiOption[] = [
  {
    value: "libur",
    label: "Liburkan Sekolah (Tutup Presensi)",
  },
  {
    value: "masuk_khusus",
    label: "Wajib Masuk Khusus (Presensi Dibuka)",
  },
];

export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const ACCEPTED_IMPORT_EXTENSIONS = [".xlsx", ".xls", ".csv"] as const;
export const ACCEPTED_ATTACHMENT_EXTENSIONS = [
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
] as const;

/* Kelas CSS bersama agar seluruh form dan dialog konsisten dengan tema SMKN 21 */
export const UI_CLASSES = {
  input:
    "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-hidden transition-all",
  label: "block text-xs font-bold text-slate-700 mb-1.5",
  primaryButton:
    "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-2xs transition-colors cursor-pointer",
  ghostButton:
    "px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer",
  outlineButton:
    "inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-colors cursor-pointer",
} as const;

