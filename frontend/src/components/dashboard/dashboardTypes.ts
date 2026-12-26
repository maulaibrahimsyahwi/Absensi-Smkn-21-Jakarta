export type PeriodeMode = "bulan" | "tahun";

export type DashboardCategory = "kehadiran" | "perizinan" | "manajemen";

export type DashboardTabId =
  | "rekap_siswa"
  | "riwayat_harian"
  | "riwayat_perpus"
  | "verifikasi_izin"
  | "izin_piket"
  | "pelanggaran_siswa"
  | "manajemen_piket";

export type PerpusTipeFilter = "ALL" | "anggota" | "tamu";

export interface PerpusCounts {
  total: number;
  anggota: number;
  tamu: number;
}

export interface SiswaPeriodeData {
  statistik?: Record<string, any>;
  daftar?: any[];
}

export interface DashboardNotification {
  type: "success" | "error" | "info";
  message: string;
}

export interface DeletingIzinState {
  id: number;
  nama: string;
}

export const BULAN_OPTIONS = [
  { value: 1, label: "Januari" },
  { value: 2, label: "Februari" },
  { value: 3, label: "Maret" },
  { value: 4, label: "April" },
  { value: 5, label: "Mei" },
  { value: 6, label: "Juni" },
  { value: 7, label: "Juli" },
  { value: 8, label: "Agustus" },
  { value: 9, label: "September" },
  { value: 10, label: "Oktober" },
  { value: 11, label: "November" },
  { value: 12, label: "Desember" },
] as const;

export const BULAN_DROPDOWN_OPTIONS = BULAN_OPTIONS.map((b) => ({
  value: b.value,
  label: `${b.label}`,
}));

export const CURRENT_YEAR = new Date().getFullYear();

export const DEFAULT_YEARS: number[] = Array.from(
  { length: 5 },
  (_, i) => CURRENT_YEAR - i,
);

export const DASHBOARD_CATEGORIES: ReadonlyArray<{
  key: DashboardCategory;
  label: string;
  short: string;
}> = [
  { key: "kehadiran", label: "Presensi & kehadiran", short: "Presensi" },
  { key: "perizinan", label: "Perizinan siswa", short: "Perizinan" },
  { key: "manajemen", label: "Tata tertib & staf", short: "Tata tertib" },
];

export const STATUS_IZIN_FILTER_OPTIONS = [
  { value: "ALL", label: "Semua Status" },
  { value: "Menunggu", label: "Menunggu" },
  { value: "Disetujui", label: "Disetujui" },
  { value: "Ditolak", label: "Ditolak" },
];

const PIKET_ALLOWED_TABS: readonly DashboardTabId[] = [
  "riwayat_harian",
  "verifikasi_izin",
  "izin_piket",
  "pelanggaran_siswa",
];

const ADMIN_ALLOWED_TABS: readonly DashboardTabId[] = [
  "rekap_siswa",
  "riwayat_harian",
  "riwayat_perpus",
  "verifikasi_izin",
  "izin_piket",
  "pelanggaran_siswa",
  "manajemen_piket",
];

/** Validasi dan amankan tab aktif sesuai hak akses role (piket vs admin) */
export function sanitizeDashboardTab(
  tab: string | null,
  isPiketRole: boolean,
): DashboardTabId {
  if (isPiketRole) {
    if (tab && (PIKET_ALLOWED_TABS as readonly string[]).includes(tab)) {
      return tab as DashboardTabId;
    }
    if (tab === "rekap_siswa" || tab === "riwayat_perpus") {
      return "riwayat_harian";
    }
    if (tab === "manajemen_piket") {
      return "pelanggaran_siswa";
    }
    return "riwayat_harian";
  }
  if (tab && (ADMIN_ALLOWED_TABS as readonly string[]).includes(tab)) {
    return tab as DashboardTabId;
  }
  return "rekap_siswa";
}

export function resolveDashboardCategory(
  activeTab: DashboardTabId,
): DashboardCategory {
  if (
    activeTab === "rekap_siswa" ||
    activeTab === "riwayat_harian" ||
    activeTab === "riwayat_perpus"
  ) {
    return "kehadiran";
  }
  if (activeTab === "verifikasi_izin" || activeTab === "izin_piket") {
    return "perizinan";
  }
  if (activeTab === "pelanggaran_siswa" || activeTab === "manajemen_piket") {
    return "manajemen";
  }
  return "kehadiran";
}

export function getDefaultTabForCategory(
  category: DashboardCategory,
  isPiketRole: boolean,
): DashboardTabId {
  if (category === "kehadiran") {
    return isPiketRole ? "riwayat_harian" : "rekap_siswa";
  }
  if (category === "perizinan") {
    return "verifikasi_izin";
  }
  return "pelanggaran_siswa";
}

export function getInitialPiketRoleFromStorage(): boolean {
  try {
    const saved = localStorage.getItem("smkn21_auth_user");
    const parsed = saved ? JSON.parse(saved) : null;
    return parsed?.role === "piket";
  } catch {
    return false;
  }
}
