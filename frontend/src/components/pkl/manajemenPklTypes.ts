export type ActiveTab = "logbook" | "pengajuan" | "penempatan" | "direktori";

export interface RiwayatSiswaItem {
  penempatan_id: number;
  siswa_id: number;
  nis: string;
  nama_siswa: string;
  kelas: string;
  status_siswa: string;
  tahun_ajaran: string;
  tanggal_mulai: string | null;
  tanggal_selesai: string | null;
  status: string;
  pembimbing_sekolah: string;
}

export interface TempatPklItem {
  id: number;
  nama_perusahaan: string;
  bidang_usaha: string;
  jurusan_terkait: string;
  alamat: string;
  kota: string;
  kontak_pic: string;
  catatan: string;
  is_active: boolean;
  created_by: string;
  total_riwayat: number;
  aktif_count: number;
  tahun_ajaran_list: string[];
  riwayat_siswa: RiwayatSiswaItem[];
}

export interface FilteredDirektoriItem extends TempatPklItem {
  filteredRiwayat: RiwayatSiswaItem[];
}

export interface PenempatanPklItem {
  id: number;
  siswa_id: number;
  nis: string;
  nama_siswa: string;
  kelas: string;
  status_siswa: string;
  tempat_pkl_id: number;
  nama_perusahaan: string;
  bidang_usaha: string;
  jurusan_terkait: string;
  alamat_perusahaan: string;
  kota_perusahaan: string;
  tahun_ajaran: string;
  tanggal_mulai: string | null;
  tanggal_selesai: string | null;
  pembimbing_sekolah: string;
  pembimbing_dudi: string;
  status: string;
  catatan: string;
  surat_penerimaan?: string | null;
  has_surat_penerimaan?: boolean;
  alasan_penolakan?: string;
  disetujui_oleh?: string;
  created_at?: string | null;
}

export interface LogbookPklItem {
  id: number;
  penempatan_id: number;
  siswa_id: number;
  nis: string;
  nama_siswa: string;
  kelas: string;
  nama_perusahaan: string;
  kota_perusahaan: string;
  tanggal: string | null;
  waktu_absen: string | null;
  jam_absen: string;
  status_kehadiran: string;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  maps_url: string | null;
  kegiatan: string;
  kendala: string;
  foto_kegiatan: string | null;
  has_foto: boolean;
  catatan_pembimbing: string;
}

export interface BelumAbsenItem {
  siswa_id: number;
  nis: string;
  nama_siswa: string;
  kelas: string;
  nama_perusahaan: string;
  kota_perusahaan: string;
}

export interface LogbookSummary {
  total_aktif_pkl: number;
  sudah_isi: number;
  belum_isi: number;
  tepat_waktu: number;
  terlambat: number;
}

export interface TempatFormState {
  nama_perusahaan: string;
  bidang_usaha: string;
  jurusan_terkait: string;
  alamat: string;
  kota: string;
  kontak_pic: string;
  catatan: string;
  is_active: boolean;
}

export interface PenempatanFormState {
  tempat_pkl_id: string;
  tahun_ajaran: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  pembimbing_sekolah: string;
  pembimbing_dudi: string;
  status: string;
  catatan: string;
}

export interface PklDeleteTarget {
  kind: "tempat" | "penempatan";
  id: number;
  label: string;
  hasHistory?: boolean;
}

export const DEFAULT_JURUSAN_OPTIONS = ["PPLG", "AKL", "MPLB", "BR"];

export function getTodayWibString(): string {
  const now = new Date();
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const wibDate = new Date(
    now.getTime() + now.getTimezoneOffset() * 60000 + wibOffsetMs,
  );
  const y = wibDate.getFullYear();
  const m = String(wibDate.getMonth() + 1).padStart(2, "0");
  const d = String(wibDate.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatDateIndo(dateStr?: string | null): string {
  if (!dateStr) return "-";
  try {
    const d = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

export function statusPlacementBadge(status: string): string {
  switch (status) {
    case "Aktif":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "Menunggu":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "Ditolak":
      return "bg-rose-50 text-rose-700 border-rose-200";
    case "Selesai":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "Pindah":
      return "bg-amber-50 text-amber-700 border-amber-200";
    default:
      return "bg-slate-100 text-slate-600 border-slate-200";
  }
}
