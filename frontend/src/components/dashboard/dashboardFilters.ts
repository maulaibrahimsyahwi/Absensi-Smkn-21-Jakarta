import type {
  PeriodeMode,
  PerpusCounts,
  PerpusTipeFilter,
} from "./dashboardTypes";

interface PeriodFilterParams {
  searchTerm: string;
  kelasFilter: string;
  periodeMode: PeriodeMode;
  selectedBulan: number;
  selectedTahun: number;
}

export function filterRekapSiswa(
  daftar: any[] | undefined,
  searchTerm: string,
  kelasFilter: string,
): any[] {
  const q = searchTerm.toLowerCase();
  return (daftar || []).filter((item: any) => {
    const matchSearch =
      item.nama?.toLowerCase().includes(q) ||
      item.nis?.toLowerCase().includes(q) ||
      item.kelas?.toLowerCase().includes(q);
    const matchKelas = kelasFilter === "ALL" || item.kelas === kelasFilter;
    return matchSearch && matchKelas;
  });
}

export function filterRiwayatHarian(
  riwayatHarian: any[],
  searchTerm: string,
  kelasFilter: string,
): any[] {
  const q = searchTerm.toLowerCase();
  return riwayatHarian.filter((item: any) => {
    const matchSearch =
      item.nama?.toLowerCase().includes(q) ||
      item.kelas?.toLowerCase().includes(q);
    const matchKelas = kelasFilter === "ALL" || item.kelas === kelasFilter;
    return matchSearch && matchKelas;
  });
}

export function filterBasePerpus(
  riwayatPerpus: any[],
  searchTerm: string,
  kelasFilter: string,
): any[] {
  const q = searchTerm.toLowerCase();
  return riwayatPerpus.filter((item: any) => {
    const isTamu = item.tipe_pengunjung === "tamu" || item.siswa_id == null;
    const matchSearch =
      !q ||
      item.nama?.toLowerCase().includes(q) ||
      item.kelas?.toLowerCase().includes(q) ||
      item.status_instansi?.toLowerCase().includes(q) ||
      item.kontak_tamu?.toLowerCase().includes(q) ||
      item.nis?.toLowerCase().includes(q) ||
      item.keperluan?.toLowerCase().includes(q) ||
      (isTamu ? "tamu" : "anggota").includes(q);
    const matchKelas = kelasFilter === "ALL" || item.kelas === kelasFilter;
    return matchSearch && matchKelas;
  });
}

export function countPerpusVisitors(baseFilteredPerpus: any[]): PerpusCounts {
  let anggota = 0;
  let tamu = 0;
  for (const item of baseFilteredPerpus) {
    if (item.tipe_pengunjung === "tamu" || item.siswa_id == null) {
      tamu += 1;
    } else {
      anggota += 1;
    }
  }
  return { total: baseFilteredPerpus.length, anggota, tamu };
}

export function filterPerpusByTipe(
  baseFilteredPerpus: any[],
  perpusTipeFilter: PerpusTipeFilter,
): any[] {
  if (perpusTipeFilter === "ALL") return baseFilteredPerpus;
  return baseFilteredPerpus.filter((item: any) => {
    const isTamu = item.tipe_pengunjung === "tamu" || item.siswa_id == null;
    return perpusTipeFilter === "tamu" ? isTamu : !isTamu;
  });
}

export function filterPengajuanIzin(
  pengajuanList: any[],
  params: PeriodFilterParams & { statusIzinFilter: string },
): any[] {
  const {
    searchTerm,
    kelasFilter,
    statusIzinFilter,
    periodeMode,
    selectedBulan,
    selectedTahun,
  } = params;
  const q = searchTerm.toLowerCase();
  return pengajuanList.filter((item: any) => {
    if (item.tanggal_mulai) {
      const [y, m] = item.tanggal_mulai.split("-").map(Number);
      if (selectedTahun && y !== Number(selectedTahun)) return false;
      if (
        periodeMode === "bulan" &&
        selectedBulan &&
        m !== Number(selectedBulan)
      ) {
        return false;
      }
    }
    const matchSearch =
      item.nama?.toLowerCase().includes(q) ||
      item.nis?.toLowerCase().includes(q) ||
      item.alasan?.toLowerCase().includes(q) ||
      item.kelas?.toLowerCase().includes(q);
    const matchKelas = kelasFilter === "ALL" || item.kelas === kelasFilter;
    const matchStatus =
      statusIzinFilter === "ALL" || item.status_pengajuan === statusIzinFilter;
    return matchSearch && matchKelas && matchStatus;
  });
}

export function filterIzinPiket(
  izinPiketList: any[],
  params: PeriodFilterParams,
): any[] {
  const { searchTerm, kelasFilter, periodeMode, selectedBulan, selectedTahun } =
    params;
  const q = searchTerm.toLowerCase();
  return izinPiketList.filter((item: any) => {
    if (item.tanggal) {
      const [y, m] = item.tanggal.split("-").map(Number);
      if (selectedTahun && y !== Number(selectedTahun)) return false;
      if (
        periodeMode === "bulan" &&
        selectedBulan &&
        m !== Number(selectedBulan)
      ) {
        return false;
      }
    }
    const matchSearch =
      item.nama?.toLowerCase().includes(q) ||
      item.nis?.toLowerCase().includes(q) ||
      item.alasan?.toLowerCase().includes(q) ||
      item.kelas?.toLowerCase().includes(q) ||
      item.petugas_piket?.toLowerCase().includes(q) ||
      item.tipe?.toLowerCase().includes(q);
    const matchKelas = kelasFilter === "ALL" || item.kelas === kelasFilter;
    return matchSearch && matchKelas;
  });
}

export function filterPelanggaranSiswa(
  pelanggaranList: any[],
  params: PeriodFilterParams,
): any[] {
  const { searchTerm, kelasFilter, periodeMode, selectedBulan, selectedTahun } =
    params;
  const q = searchTerm.toLowerCase();
  return pelanggaranList.filter((item: any) => {
    if (item.tanggal_waktu) {
      const [datePart] = item.tanggal_waktu.split(" ");
      const [y, m] = datePart.split("-").map(Number);
      if (selectedTahun && y !== Number(selectedTahun)) return false;
      if (
        periodeMode === "bulan" &&
        selectedBulan &&
        m !== Number(selectedBulan)
      ) {
        return false;
      }
    }
    const matchSearch =
      item.nama_siswa?.toLowerCase().includes(q) ||
      item.nis?.toLowerCase().includes(q) ||
      item.jenis_pelanggaran?.toLowerCase().includes(q) ||
      item.kelas?.toLowerCase().includes(q) ||
      item.nama_penanggung_jawab?.toLowerCase().includes(q);
    const matchKelas = kelasFilter === "ALL" || item.kelas === kelasFilter;
    return matchSearch && matchKelas;
  });
}
