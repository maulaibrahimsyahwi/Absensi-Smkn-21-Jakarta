import {
  MASTER_PELANGGARAN,
  MASTER_PRESTASI,
  type PelanggaranMasterItem,
  type PrestasiItem,
} from "../../data/pelanggaranData";

export type KategoriCatatanForm = "Pelanggaran" | "Prestasi";

export type PelanggaranMasterOption = PelanggaranMasterItem | PrestasiItem;

export interface PelanggaranSuccessPayload {
  id?: number | string;
  nama_siswa: string;
  nis: string;
  kelas: string;
  tanggal_waktu_formatted?: string;
  jenis_pelanggaran: string;
  poin: number;
  nama_penanggung_jawab: string;
  tanda_tangan_siswa?: string;
  kategori?: string;
  status_verifikasi?: string;
  [key: string]: unknown;
}

export interface CatatPelanggaranSubmitPayload {
  nama_siswa: string;
  nis: string;
  siswa_id: number | string | null;
  kelas: string;
  tanggal_waktu: string;
  jenis_pelanggaran: string;
  poin: number;
  nama_penanggung_jawab: string;
  tanda_tangan_siswa: string;
  keterangan: string;
  kategori: KategoriCatatanForm;
}

export function getPelanggaranBackTarget({
  isSiswa,
  isPiket,
  isAdmin,
}: {
  isSiswa: boolean;
  isPiket: boolean;
  isAdmin: boolean;
}): string {
  if (isSiswa) return "/portal-siswa";
  if (isPiket) return "/portal-piket";
  if (isAdmin) return "/portal-admin";
  return "/";
}

export function filterAndSortMasterOptions(
  kategoriForm: KategoriCatatanForm,
  violationSearch: string,
  selectedCategoryFilter = "Semua",
): PelanggaranMasterOption[] {
  let list: PelanggaranMasterOption[] =
    kategoriForm === "Prestasi" ? MASTER_PRESTASI : MASTER_PELANGGARAN;

  // Filter kategori chip
  if (selectedCategoryFilter !== "Semua" && kategoriForm === "Pelanggaran") {
    if (selectedCategoryFilter === "Ringan") {
      list = list.filter((i) => i.poin_default <= 10);
    } else if (selectedCategoryFilter === "Sedang") {
      list = list.filter((i) => i.poin_default >= 15 && i.poin_default <= 25);
    } else if (selectedCategoryFilter === "Berat") {
      list = list.filter((i) => i.poin_default >= 50);
    }
  }

  if (violationSearch.trim()) {
    const q = violationSearch.toLowerCase();
    list = list.filter((item) => item.nama.toLowerCase().includes(q));
  }

  return [...list].sort((a, b) => a.poin_default - b.poin_default);
}
