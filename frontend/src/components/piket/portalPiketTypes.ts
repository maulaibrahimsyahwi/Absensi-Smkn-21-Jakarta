import type { HolidayStatusResponse } from "../../types/libur";

export interface SlipPiketItem {
  id: number | string;
  nama: string;
  nis: string;
  kelas: string;
  tipe: string;
  jam_ke?: string;
  alasan?: string;
  created_at?: string;
  [key: string]: any;
}

export interface SummaryDataPiket {
  total_izin_hari_ini: number;
  izin_masuk_hari_ini: number;
  izin_keluar_hari_ini: number;
  total_terlambat_hari_ini: number;
  pengajuan_izin_menunggu: number;
  pelanggaran_hari_ini: number;
  recent_izin: SlipPiketItem[];
}

export interface PendingIzinItem {
  id: number | string;
  siswa_id?: number;
  nis?: string;
  nama: string;
  kelas: string;
  jenis: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  alasan: string;
  surat_bukti?: string | null;
  has_surat_bukti?: boolean;
  status_pengajuan: string;
  created_at?: string | null;
}

export interface PendingPelanggaranItem {
  id: number | string;
  nama_siswa: string;
  nis?: string;
  kelas: string;
  kategori?: string;
  poin: number;
  jenis_pelanggaran: string;
  keterangan?: string;
  tanggal_waktu?: string;
  tanggal_waktu_formatted?: string;
  created_at?: string;
}

export type PiketTab = "semua" | "izin" | "catatan" | "slip";

export interface QueueEntry {
  key: string;
  rawId: number | string;
  type: "izin" | "catatan";
  nama: string;
  kelas: string;
  label: string;
  detail: string;
  subDetail?: string;
  waktu: string;
  sortKey: string;
  dot: string;
  attachmentUrl?: string | null;
}

export interface PiketTabOption {
  key: PiketTab;
  label: string;
  sub: string;
  count: number;
  dot: string;
}

export interface PortalPiketCachePayload {
  summaryData: SummaryDataPiket;
  pengajuanList: any[];
  liburStatus: HolidayStatusResponse | null;
  jamBatasMasuk: string;
  modeDarurat: boolean;
  toleransiMenit: number;
  pendingIzin: PendingIzinItem[];
  pendingPelanggaran: PendingPelanggaranItem[];
}

export const DEFAULT_PIKET_SUMMARY: SummaryDataPiket = {
  total_izin_hari_ini: 0,
  izin_masuk_hari_ini: 0,
  izin_keluar_hari_ini: 0,
  total_terlambat_hari_ini: 0,
  pengajuan_izin_menunggu: 0,
  pelanggaran_hari_ini: 0,
  recent_izin: [],
};

export const PIKET_CARD_SHELL =
  "rounded-[22px] border border-white/95 bg-white shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)]";

export const PIKET_HERO_PILL_BTN =
  "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full border border-white/95 bg-white/95 hover:bg-white text-xs sm:text-[13px] font-bold text-[#172554] shadow-[0_6px_18px_rgba(37,99,235,0.09)] hover:border-blue-100 hover:-translate-y-0.5 transition-all cursor-pointer whitespace-nowrap";

export const PIKET_OUTLINE_BTN =
  "inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full border border-slate-200/90 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed";

export const PIKET_SOLID_BTN =
  "inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] active:scale-[0.99] text-xs sm:text-[13px] font-bold text-white shadow-[0_8px_20px_rgba(37,99,235,0.28)] transition-all cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed";

export const PIKET_APPROVE_BTN =
  "inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#10B981] hover:bg-[#059669] active:scale-[0.99] text-xs font-semibold text-white shadow-[0_4px_12px_rgba(16,185,129,0.24)] transition-all cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export function addMinutesToHHMM(hhmm: string, addMinutes: number): string {
  const parts = hhmm.split(":").map((n) => Number.parseInt(n, 10));
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return hhmm;
  }
  const total = parts[0] * 60 + parts[1] + addMinutes;
  const h = Math.floor((total % 1440) / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatDateRangeShort(mulai?: string, selesai?: string): string {
  if (!mulai) return "";
  try {
    const d1 = new Date(`${mulai}T00:00:00`);
    if (Number.isNaN(d1.getTime())) return mulai;
    const fmt = (d: Date, withMonth = true) =>
      d.toLocaleDateString("id-ID", {
        day: "numeric",
        ...(withMonth ? { month: "short" } : {}),
      });
    if (!selesai || mulai === selesai) {
      return fmt(d1, true);
    }
    const d2 = new Date(`${selesai}T00:00:00`);
    if (Number.isNaN(d2.getTime())) return fmt(d1, true);
    if (d1.getMonth() === d2.getMonth()) {
      return `${d1.getDate()}–${fmt(d2, true)}`;
    }
    return `${fmt(d1, true)} – ${fmt(d2, true)}`;
  } catch {
    return mulai;
  }
}

export function extractHHMM(ts?: string | null): string {
  if (!ts) return "";
  const match = ts.match(/(\d{2}:\d{2})/);
  return match ? match[1] : "";
}

export function buildUnifiedQueue(
  pendingIzin: PendingIzinItem[],
  pendingPelanggaran: PendingPelanggaranItem[],
): QueueEntry[] {
  const izinEntries: QueueEntry[] = pendingIzin.map((item) => {
    const range = formatDateRangeShort(
      item.tanggal_mulai,
      item.tanggal_selesai,
    );
    return {
      key: `izin-${item.id}`,
      rawId: item.id,
      type: "izin",
      nama: item.nama,
      kelas: item.kelas,
      label: `${item.jenis}${range ? ` · ${range}` : ""}`,
      detail: item.alasan || "Tanpa keterangan tambahan",
      subDetail: item.has_surat_bukti ? "Lampiran surat tersedia" : undefined,
      waktu: extractHHMM(item.created_at),
      sortKey: item.created_at || "",
      dot: item.jenis === "Sakit" ? "bg-amber-500" : "bg-blue-500",
      attachmentUrl: item.surat_bukti || null,
    };
  });

  const catatanEntries: QueueEntry[] = pendingPelanggaran.map((item) => {
    const isPrestasi = item.kategori === "Prestasi";
    return {
      key: `catatan-${item.id}`,
      rawId: item.id,
      type: "catatan",
      nama: item.nama_siswa,
      kelas: item.kelas,
      label: isPrestasi
        ? `Prestasi (−${item.poin} poin)`
        : `${item.kategori || "Pelanggaran"} (+${item.poin} poin)`,
      detail: item.jenis_pelanggaran,
      subDetail: item.keterangan ? `"${item.keterangan}"` : undefined,
      waktu:
        extractHHMM(item.tanggal_waktu) || extractHHMM(item.created_at) || "",
      sortKey: item.created_at || item.tanggal_waktu || "",
      dot: isPrestasi ? "bg-emerald-500" : "bg-rose-500",
    };
  });

  return [...izinEntries, ...catatanEntries].sort((a, b) =>
    b.sortKey.localeCompare(a.sortKey),
  );
}
