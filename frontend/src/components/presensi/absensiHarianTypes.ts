export type AttendanceErrorType =
  | "outside_school"
  | "location"
  | "time_tampered"
  | "face_mismatch"
  | "network"
  | "general";

export interface AttendanceResult {
  success: boolean;
  message: string;
  errorType?: AttendanceErrorType;
  is_flagged_proxy?: boolean;
  proxy_note?: string;
  is_medical_exempt?: boolean;
  isOfflineBuffer?: boolean;
  nama?: string;
  kelas?: string;
  statusKehadiran?: string;
  waktuAbsen?: string;
}

export interface HolidayInfoPayload {
  kategori?: string | null;
  keterangan?: string | null;
  lampiran_surat?: string | null;
  url?: string | null;
  nama?: string;
  judul?: string;
  nama_file_surat?: string | null;
  filename?: string | null;
  [key: string]: unknown;
}

export interface AttendanceTodayData {
  waktu?: string;
  status?: string;
  nama?: string;
}

export interface AttendanceTodayResponse {
  already_attended?: boolean;
  is_holiday?: boolean;
  is_special_school_day?: boolean;
  is_presensi_open?: boolean;
  mode_darurat?: boolean;
  hari?: string;
  holiday_name?: string;
  message?: string;
  jam_buka?: string;
  jam_batas?: string;
  server_timestamp?: string;
  holiday_info?: HolidayInfoPayload | null;
  data?: AttendanceTodayData | null;
}

export interface DisambiguationState {
  ticket: string;
  digits: number;
  error?: string;
}

export interface CaptureOverride {
  ticket: string;
  secondFactor: string;
}

export type ResultToneKey = "emerald" | "amber" | "rose";

export const RESULT_TONES = {
  emerald: {
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    iconWrap: "bg-emerald-50 border-emerald-200/80 text-emerald-600",
    dot: "bg-emerald-500",
  },
  amber: {
    badge: "bg-amber-50 text-amber-700 border-amber-200",
    iconWrap: "bg-amber-50 border-amber-200/80 text-amber-600",
    dot: "bg-amber-500",
  },
  rose: {
    badge: "bg-rose-50 text-rose-700 border-rose-200",
    iconWrap: "bg-rose-50 border-rose-200/80 text-rose-600",
    dot: "bg-rose-500",
  },
} as const;

/** Kelas gaya seragam dengan tema aplikasi SMKN 21 untuk seluruh overlay Presensi Harian */
export const ABSENSI_UI_CLASSES = {
  btnPrimary:
    "press inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-5 py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(37,99,235,0.26)] transition-all hover:from-[#1D4ED8] hover:to-[#1E40AF] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
  btnOutline:
    "press inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-[#DCE7FB] bg-white px-5 py-2.5 text-sm font-bold text-[#172554] shadow-2xs transition-colors hover:bg-[#F5F9FF] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
  btnDevSubtle:
    "inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full border border-dashed border-[#CBD8EE] bg-[#F5F9FF] px-4 py-2 text-xs font-semibold text-slate-500 transition-colors hover:bg-[#EAF2FF] hover:text-[#172554] cursor-pointer",
  chipCls:
    "inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 bg-black/60 backdrop-blur-xs px-3.5 text-xs font-semibold text-white",
  bannerCls:
    "inline-flex max-w-md items-center gap-2 rounded-2xl border border-white/15 bg-black/70 backdrop-blur-xs px-4 py-2 text-xs font-medium text-white",
  panelCls:
    "fixed inset-0 w-screen h-dvh flex select-none items-center justify-center overflow-y-auto bg-[#F3F7FF] p-4 animate-in fade-in duration-200",
  cardCls: "w-full max-w-md p-6 sm:p-7 space-y-5 my-auto",
  dlCls:
    "divide-y divide-[#E4ECFA] rounded-2xl border border-white/95 bg-white/90 shadow-[0_8px_24px_rgba(37,99,235,0.06)] text-xs sm:text-sm overflow-hidden",
  dlRowCls: "flex items-center justify-between gap-4 px-4 py-2.5",
} as const;

export function resolveResultToneKey(
  result: AttendanceResult | null,
): ResultToneKey {
  if (!result) return "emerald";
  const isLate = (result.statusKehadiran || "")
    .toLowerCase()
    .includes("terlambat");
  if (result.isOfflineBuffer || (result.success && isLate)) {
    return "amber";
  }
  return result.success ? "emerald" : "rose";
}

export function formatScheduleLabel(
  raw: string | undefined,
  fallback: string,
): string {
  return (raw || fallback).trimEnd().replace(/WIB$/i, "").trimEnd();
}

export function getClientTimestampMs(): number {
  return Date.now();
}
