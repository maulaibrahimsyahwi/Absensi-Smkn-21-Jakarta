import type { LiburEvent } from "../../types/libur";
import type { Pelanggaran } from "../../types/pelanggaran";

export interface RekapStatistik {
  total_hadir: number;
  tepat_waktu: number;
  terlambat: number;
  sakit: number;
  izin: number;
  alpa?: number;
  dispensasi?: number;
  kunjungan_perpus?: number;
}

export interface PengajuanIzinItem {
  id: string | number;
  jenis: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  alasan: string;
  status_pengajuan: "Menunggu" | "Disetujui" | "Ditolak";
  catatan_guru?: string;
  [key: string]: any;
}

export interface PersonalDataResponse {
  siswa?: any;
  periode?: {
    tahun_ajaran?: string;
    semester?: string;
    is_active_semester?: boolean;
  };
  statistik?: RekapStatistik;
  riwayat_pengajuan?: PengajuanIzinItem[];
  status_hari_ini?: {
    is_holiday?: boolean;
    is_school_day?: boolean;
    is_special_school_day?: boolean;
    message?: string;
    holiday_event?: LiburEvent;
  };
  [key: string]: any;
}

export interface PresensiTodayStatus {
  already_attended: boolean;
  is_pjj?: boolean;
  pjj_info?: string;
  is_presensi_open?: boolean;
  hari?: string;
  jam_buka?: string;
  jam_batas?: string;
  mode_darurat?: boolean;
  tahun_ajaran?: string;
  semester?: string;
  data?: {
    id?: number | string;
    waktu?: string;
    status?: string;
  } | null;
}

export interface PklStatusSummary {
  is_kelas_xii?: boolean;
  pendaftaran_pkl_dibuka?: boolean;
  has_active_pkl: boolean;
  in_active_period: boolean;
  cutoff_time?: string;
  active_placement?: {
    nama_perusahaan: string;
    kota_perusahaan?: string;
    tanggal_mulai?: string;
    tanggal_selesai?: string;
  } | null;
  pending_placement?: {
    nama_perusahaan: string;
    kota_perusahaan?: string;
    tanggal_mulai?: string;
    tanggal_selesai?: string;
  } | null;
  today_logbook?: {
    jam_absen?: string;
    status_kehadiran?: string;
  } | null;
}

export interface PortalSiswaCachePayload {
  personalData: PersonalDataResponse | null;
  todayPresensi: PresensiTodayStatus | null;
  pklStatus: PklStatusSummary | null;
  pelanggaranList: Pelanggaran[];
  notifikasiList: any[];
}

export interface WibNowParts {
  minutes: number;
  hhmm: string;
  dateLabel: string;
}

export interface MorningWindowInfo {
  bukaStr: string;
  batasStr: string;
  pct: number;
  isBeforeOpen: boolean;
  isPastCutoff: boolean;
  headline: string;
}

export interface AlumniExpiryInfo {
  tanggalLulus: string;
  tanggalKadaluarsa: string;
  sisaHari: number;
}

export interface DisciplineSummary {
  totalPoinPelanggaran: number;
  totalPoinPrestasi: number;
  netPoinKedisiplinan: number;
}

export type PushSubscriptionStatus =
  | "checking"
  | "subscribed"
  | "unsubscribed"
  | "unsupported";

export const PORTAL_CARD_SHELL =
  "rounded-[22px] border border-white/95 bg-white shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)]";

export const PORTAL_OUTLINE_BTN =
  "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full border border-white/95 bg-white/95 hover:bg-white text-xs sm:text-[13px] font-bold text-[#172554] shadow-[0_6px_18px_rgba(37,99,235,0.09)] hover:border-blue-100 hover:-translate-y-0.5 transition-all cursor-pointer whitespace-nowrap";

export const PORTAL_SOLID_BTN =
  "inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] active:scale-[0.99] text-xs sm:text-[13px] font-bold text-white shadow-[0_8px_20px_rgba(37,99,235,0.28)] transition-all cursor-pointer whitespace-nowrap";

/* ------------------------------------------------------------------ */
/* Helpers waktu WIB & kalkulasi turunan                               */
/* ------------------------------------------------------------------ */

export function parseMinutes(hhmm?: string, fallbackMinutes = 390): number {
  if (!hhmm) return fallbackMinutes;
  const match = hhmm.match(/(\d{1,2}):(\d{2})/);
  if (!match) return fallbackMinutes;
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
}

export function getNowWibParts(): WibNowParts {
  const now = new Date();
  const fmtTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  const [h, m] = fmtTime.split(":").map((n) => Number.parseInt(n, 10));
  const dateLabel = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
  return {
    minutes: (Number.isNaN(h) ? 0 : h) * 60 + (Number.isNaN(m) ? 0 : m),
    hhmm: fmtTime,
    dateLabel,
  };
}

export function computeDisciplineSummary(
  pelanggaranList: Pelanggaran[],
): DisciplineSummary {
  let violation = 0;
  let prestasi = 0;

  for (const item of pelanggaranList) {
    if (
      item.status_verifikasi === "Ditolak" ||
      item.status_verifikasi === "Menunggu Konfirmasi"
    ) {
      continue;
    }
    const p = Number(item.poin) || 0;
    if (item.kategori === "Prestasi") {
      prestasi += p;
    } else {
      violation += p;
    }
  }

  return {
    totalPoinPelanggaran: violation,
    totalPoinPrestasi: prestasi,
    netPoinKedisiplinan: Math.max(0, violation - prestasi),
  };
}

export function computeAlumniExpiryInfo(
  isAlumni: boolean,
  tglLulusStr?: string | null,
): AlumniExpiryInfo | null {
  if (!isAlumni || !tglLulusStr) return null;
  try {
    const tglLulus = new Date(tglLulusStr);
    const tglExp = new Date(tglLulus);
    tglExp.setDate(tglExp.getDate() + 90);
    const now = new Date();
    const diffMs = tglExp.getTime() - now.getTime();
    const sisaHari = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    return {
      tanggalLulus: tglLulus.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
      tanggalKadaluarsa: tglExp.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
      sisaHari,
    };
  } catch {
    return null;
  }
}

export function computeMorningWindow(
  jamBuka: string | undefined,
  jamBatas: string | undefined,
  nowMin: number,
): MorningWindowInfo {
  const bukaStr = (jamBuka || "05:00 WIB").replace(" WIB", "");
  const batasStr = (jamBatas || "06:30 WIB").replace(" WIB", "");
  const openMin = parseMinutes(bukaStr, 300);
  const cutoffMin = parseMinutes(batasStr, 390);
  const span = Math.max(1, cutoffMin - openMin);

  const pct = Math.min(100, Math.max(0, ((nowMin - openMin) / span) * 100));
  const isBeforeOpen = nowMin < openMin;
  const isPastCutoff = nowMin > cutoffMin;
  const minsLeft = Math.max(0, cutoffMin - nowMin);
  const minsToOpen = Math.max(0, openMin - nowMin);

  let headline = `Batas masuk ${batasStr} WIB`;
  if (isBeforeOpen) {
    headline = `Dibuka pukul ${bukaStr} WIB (${minsToOpen} menit lagi)`;
  } else if (!isPastCutoff) {
    headline =
      minsLeft > 0
        ? `Sisa ${minsLeft} menit sebelum ${batasStr} WIB`
        : `Batas masuk ${batasStr} WIB`;
  } else {
    headline = `Lewat batas masuk ${batasStr} WIB`;
  }

  return {
    bukaStr,
    batasStr,
    pct,
    isBeforeOpen,
    isPastCutoff,
    headline,
  };
}
