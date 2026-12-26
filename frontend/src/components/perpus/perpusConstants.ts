import React from "react";
import {
  BookOpen,
  BookMarked,
  RotateCcw,
  FileText,
  PenLine,
} from "lucide-react";

export type VisitorMode = "select" | "anggota" | "tamu" | "statistik";

export interface KeperluanOption {
  id: string;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const KEPERLUAN_OPTIONS: KeperluanOption[] = [
  {
    id: "Membaca/Belajar",
    label: "Membaca / Belajar",
    desc: "Membaca buku atau belajar mandiri di perpustakaan",
    icon: BookOpen,
  },
  {
    id: "Meminjam Buku",
    label: "Meminjam Buku",
    desc: "Layanan sirkulasi peminjaman buku perpustakaan",
    icon: BookMarked,
  },
  {
    id: "Mengembalikan Buku",
    label: "Mengembalikan Buku",
    desc: "Pengembalian koleksi buku yang dipinjam",
    icon: RotateCcw,
  },
  {
    id: "Mengerjakan Tugas",
    label: "Mengerjakan Tugas",
    desc: "Mengerjakan tugas sekolah atau tugas kelompok",
    icon: FileText,
  },
  {
    id: "Lainnya",
    label: "Keperluan Lainnya",
    desc: "Tuliskan keperluan khusus kunjungan Anda",
    icon: PenLine,
  },
];

export interface GuestCategoryOption {
  id: string;
  label: string;
  placeholder: string;
  requireDetail: boolean;
}

export const GUEST_STATUS_OPTIONS: GuestCategoryOption[] = [
  {
    id: "Orang Tua / Wali",
    label: "Orang Tua / Wali",
    placeholder: "Opsional: misal Wali dari siswa kelas XI PPLG 1",
    requireDetail: false,
  },
  {
    id: "Tamu Dinas / Pengawas",
    label: "Tamu Dinas / Pengawas",
    placeholder: "Contoh: Sudin Pendidikan Jakarta Pusat / Dinas Pendidikan DKI",
    requireDetail: true,
  },
  {
    id: "Sekolah Lain",
    label: "Guru / Siswa Sekolah Lain",
    placeholder: "Contoh: SMKN 14 Jakarta / SMAN 1 Jakarta",
    requireDetail: true,
  },
  {
    id: "Mahasiswa / Peneliti",
    label: "Mahasiswa / Peneliti",
    placeholder: "Contoh: Universitas Negeri Jakarta (UNJ)",
    requireDetail: true,
  },
  {
    id: "Mitra Industri / DUDI",
    label: "Mitra Industri / DUDI",
    placeholder: "Contoh: PT Telkom Indonesia / Instansi Mitra PKL",
    requireDetail: true,
  },
  {
    id: "Masyarakat Umum",
    label: "Masyarakat Umum",
    placeholder: "Opsional: asal instansi, komunitas, atau wilayah",
    requireDetail: false,
  },
];

export const GUEST_PURPOSE_OPTIONS = [
  "Kunjungan / Studi Banding",
  "Koordinasi / Rapat",
  "Membaca / Riset Referensi",
  "Mengantar / Menjemput Siswa",
  "Donasi / Kerjasama Buku",
  "Lainnya",
];

export const BULAN_OPTIONS = [
  { value: "1", label: "Januari" },
  { value: "2", label: "Februari" },
  { value: "3", label: "Maret" },
  { value: "4", label: "April" },
  { value: "5", label: "Mei" },
  { value: "6", label: "Juni" },
  { value: "7", label: "Juli" },
  { value: "8", label: "Agustus" },
  { value: "9", label: "September" },
  { value: "10", label: "Oktober" },
  { value: "11", label: "November" },
  { value: "12", label: "Desember" },
];

export interface PerpusStatistikData {
  success: boolean;
  periode: {
    mode: "bulan" | "tahun";
    bulan: number;
    tahun: number;
    label: string;
  };
  ringkasan: {
    total_kunjungan: number;
    total_anggota: number;
    total_tamu: number;
    persen_anggota: number;
    persen_tamu: number;
    pengunjung_unik_anggota: number;
    hari_aktif: number;
    rata_rata_harian: number;
    hari_ini_total: number;
    hari_ini_anggota: number;
    hari_ini_tamu: number;
  };
  tren: Array<{
    key: string;
    label: string;
    full_label: string;
    anggota: number;
    tamu: number;
    total: number;
  }>;
  jam_sibuk: Array<{
    jam: string;
    anggota: number;
    tamu: number;
    jumlah: number;
  }>;
  kelas_teraktif: Array<{
    kelas: string;
    jumlah: number;
    persen: number;
  }>;
  keperluan_terbanyak: Array<{
    keperluan: string;
    jumlah: number;
    anggota: number;
    tamu: number;
    persen: number;
  }>;
  instansi_tamu: Array<{
    instansi: string;
    jumlah: number;
    persen: number;
  }>;
  available_years: number[];
}

export function getTodayWibDateStr(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function formatWibFullDate(date: Date): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  } catch {
    return date.toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }
}

export function formatWibClock(date: Date): string {
  try {
    return (
      new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      })
        .format(date)
        .replace(/\./g, ":") + " WIB"
    );
  } catch {
    return (
      date.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }) + " WIB"
    );
  }
}
