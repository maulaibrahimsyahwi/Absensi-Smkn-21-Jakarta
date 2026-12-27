import React, { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  Filter,
  PlusCircle,
  Trash2,
  Eye,
  X,
  Printer,
  FileText,
} from "lucide-react";
import api from "../../../services/api";
import { useKelasList } from "../../../hooks/useKelasList";
import {
  getKategoriPelanggaran,
  getStatusPembinaan,
} from "../../../data/pelanggaranData";
import DashboardPagination from "../DashboardPagination";
import CustomDropdown from "../../CustomDropdown";
import CustomDatePicker from "../../CustomDatePicker";
import ToastNotification from "../../common/ToastNotification";
import { Skeleton } from "../../common/Skeleton";
import { useAuth } from "../../../context/AuthContext";
import { useRealtimeSubscription } from "../../../services/realtimeService";
import Sheet, { SheetHeader, SheetBody, SheetFooter } from "../../ui/Sheet";
import ExportMenu, { EXPORT_FORMATS, ExportOption } from "../../ui/ExportMenu";
import { KpiCard, KpiGrid } from "../DashboardKpiCards";
import SortableTh from "../../ui/SortableTh";
import Button from "../../ui/Button";
import ModalCetakSuratPanggilan from "../../pelanggaran/ModalCetakSuratPanggilan";

export interface PelanggaranRecord {
  id: number;
  nis: string;
  nama_siswa: string;
  kelas: string;
  tanggal_waktu: string;
  tanggal_waktu_formatted?: string;
  jenis_pelanggaran: string;
  poin: number;
  kategori?: string;
  nama_penanggung_jawab?: string;
  tanda_tangan_siswa?: string;
  [key: string]: unknown;
}

export interface RekapSiswaPoin {
  nis: string;
  nama_siswa: string;
  kelas: string;
  total_poin: number;
  total_poin_pelanggaran?: number;
  total_pelanggaran?: number;
  total_poin_prestasi?: number;
  total_prestasi?: number;
  poin_bersih?: number;
  jumlah_pelanggaran?: number;
  [key: string]: unknown;
}

export interface RekapPelanggaranData {
  statistik?: {
    pelanggaran_hari_ini: number;
    total_catatan: number;
    siswa_tercatat: number;
  };
  rekap_siswa?: RekapSiswaPoin[];
}

interface BukuPelanggaranTabProps {
  selectedBulan?: number;
  selectedTahun?: number;
  periodeMode?: "bulan" | "tahun" | string;
  namaBulanTerpilih?: string;
}

const EXPORT_LIST: readonly ExportOption<"pdf" | "xlsx" | "csv">[] = [
  EXPORT_FORMATS.pdf,
  EXPORT_FORMATS.xlsx,
  EXPORT_FORMATS.csv,
];

export default function BukuPelanggaranTab({
  selectedBulan,
  selectedTahun,
  periodeMode,
  namaBulanTerpilih,
}: BukuPelanggaranTabProps) {
  const { isAdmin } = useAuth();
  const [activeSubTab, setActiveSubTab] = useState<"riwayat" | "rekap_poin">(
    "riwayat",
  );
  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<PelanggaranRecord[]>([]);
  const [rekapData, setRekapData] = useState<RekapPelanggaranData | null>(null);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [displayLimit, setDisplayLimit] = useState(25);

  // Sorting State
  const [sortKey, setSortKey] = useState<string>("tanggal_waktu");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDirection(
        key === "tanggal_waktu" || key === "poin" ? "desc" : "asc",
      );
    }
  };

  // Sorting State for SubTab 2 (Akumulasi Poin Siswa)
  const [sortKeyRekap, setSortKeyRekap] = useState<string>("total_poin");
  const [sortDirectionRekap, setSortDirectionRekap] = useState<"asc" | "desc">(
    "desc",
  );

  const handleSortRekap = (key: string) => {
    if (sortKeyRekap === key) {
      setSortDirectionRekap((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKeyRekap(key);
      setSortDirectionRekap(
        key === "total_poin" || key === "jumlah_pelanggaran" ? "desc" : "asc",
      );
    }
  };

  // Filters with 350ms debounced search
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [kelasFilter, setKelasFilter] = useState("ALL");
  const [tanggalFilter, setTanggalFilter] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const { daftarKelas } = useKelasList();

  // Unique Kelas List
  const uniqueKelas = useMemo(() => {
    const fromRecords = records.map((r) => r.kelas).filter(Boolean);
    return Array.from(new Set([...daftarKelas, ...fromRecords])).filter(
      Boolean,
    );
  }, [records, daftarKelas]);

  // Modals
  const [selectedDetail, setSelectedDetail] =
    useState<PelanggaranRecord | null>(null);
  const [deleteConfirmItem, setDeleteConfirmItem] =
    useState<PelanggaranRecord | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [spModalSiswa, setSpModalSiswa] = useState<RekapSiswaPoin | null>(null);
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Fetch Data
  const fetchData = async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = {};
      if (kelasFilter !== "ALL") params.kelas = kelasFilter;
      if (tanggalFilter) params.tanggal = tanggalFilter;
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (!tanggalFilter) {
        if (periodeMode === "bulan" && selectedBulan)
          params.bulan = selectedBulan;
        if (selectedTahun) params.tahun = selectedTahun;
      }
      params.limit = 1000;

      const [resList, resRekap] = await Promise.all([
        api.get<{ success: boolean; data?: PelanggaranRecord[] }>(
          "/pelanggaran",
          { params },
        ),
        api.get<RekapPelanggaranData & { success: boolean }>(
          "/pelanggaran/rekap",
        ),
      ]);

      if (resList.data?.success) {
        setRecords(resList.data.data || []);
      }
      if (resRekap.data?.success) {
        setRekapData(resRekap.data);
      }
    } catch (err: unknown) {
      console.error("Gagal memuat data pelanggaran:", err);
      setNotification({
        type: "error",
        message: "Gagal memuat data catatan pelanggaran.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchData();
  }, [
    kelasFilter,
    tanggalFilter,
    selectedBulan,
    selectedTahun,
    periodeMode,
    debouncedSearch,
  ]);

  // Sinkronisasi realtime otomatis
  useRealtimeSubscription(["pelanggaran", "siswa"], () => {
    void fetchData();
  });

  // Handle Export Direct dari Tab Buku Pelanggaran
  const handleExportDirect = async (format: "pdf" | "xlsx" | "csv" = "pdf") => {
    try {
      const { exportPelanggaranDirect } =
        await import("../../../utils/exportUtils");
      const periodeLabel =
        periodeMode === "bulan" && namaBulanTerpilih && selectedTahun
          ? `${namaBulanTerpilih} ${selectedTahun}`
          : selectedTahun
            ? `Tahun ${selectedTahun}`
            : "Semua Periode";

      await exportPelanggaranDirect({
        format,
        subTab: activeSubTab,
        records,
        rekapData,
        periodeLabel:
          activeSubTab === "rekap_poin"
            ? `Akumulasi Poin Siswa (${periodeLabel})`
            : tanggalFilter
              ? `Tanggal ${tanggalFilter}`
              : periodeLabel,
      });
      setNotification({
        type: "success",
        message: `Laporan catatan pelanggaran (${format.toUpperCase()}) berhasil diunduh!`,
      });
    } catch (err: unknown) {
      console.error("Gagal mengekspor catatan pelanggaran:", err);
      setNotification({
        type: "error",
        message: "Gagal mengekspor catatan pelanggaran.",
      });
    }
  };

  // Handle Delete
  const handleDelete = async () => {
    if (!deleteConfirmItem) return;
    setDeleteLoading(true);
    try {
      const res = await api.delete<{ success: boolean; message?: string }>(
        `/pelanggaran/${deleteConfirmItem.id}`,
      );
      if (res.data?.success) {
        setNotification({
          type: "success",
          message: res.data.message || "Catatan pelanggaran berhasil dihapus.",
        });
        setDeleteConfirmItem(null);
        void fetchData();
      } else {
        setNotification({
          type: "error",
          message: res.data?.message || "Gagal menghapus catatan.",
        });
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Terjadi kesalahan sistem.";
      setNotification({
        type: "error",
        message: msg,
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  const stat = rekapData?.statistik || {
    pelanggaran_hari_ini: 0,
    total_catatan: 0,
    siswa_tercatat: 0,
  };

  const rekapSiswaList = rekapData?.rekap_siswa || [];

  // Reset currentPage saat filter berubah atau subtab berpindah
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, kelasFilter, tanggalFilter, activeSubTab]);

  // SubTab 1: Riwayat Catatan Pelanggaran Pagination
  const totalItemsRiwayat = records.length;
  const totalPagesRiwayat = Math.max(
    1,
    Math.ceil(totalItemsRiwayat / displayLimit),
  );
  const safeCurrentPageRiwayat = Math.min(
    Math.max(1, currentPage),
    totalPagesRiwayat,
  );
  const startIndexRiwayat = (safeCurrentPageRiwayat - 1) * displayLimit;
  const endIndexRiwayat = Math.min(
    startIndexRiwayat + displayLimit,
    totalItemsRiwayat,
  );
  const sortedRecords = useMemo(() => {
    const collator = new Intl.Collator("id", {
      numeric: true,
      sensitivity: "base",
    });
    return [...records].sort((a, b) => {
      const valA = (a as Record<string, unknown>)[sortKey] ?? "";
      const valB = (b as Record<string, unknown>)[sortKey] ?? "";
      if (typeof valA === "number" && typeof valB === "number") {
        return sortDirection === "asc" ? valA - valB : valB - valA;
      }
      const r = collator.compare(String(valA), String(valB));
      return sortDirection === "asc" ? r : -r;
    });
  }, [records, sortKey, sortDirection]);

  const paginatedRecords = useMemo(() => {
    return sortedRecords.slice(startIndexRiwayat, endIndexRiwayat);
  }, [sortedRecords, startIndexRiwayat, endIndexRiwayat]);

  // SubTab 2: Akumulasi Poin Siswa Pagination
  const totalItemsRekap = rekapSiswaList.length;
  const totalPagesRekap = Math.max(
    1,
    Math.ceil(totalItemsRekap / displayLimit),
  );
  const safeCurrentPageRekap = Math.min(
    Math.max(1, currentPage),
    totalPagesRekap,
  );
  const startIndexRekap = (safeCurrentPageRekap - 1) * displayLimit;
  const endIndexRekap = Math.min(
    startIndexRekap + displayLimit,
    totalItemsRekap,
  );
  const sortedRekapSiswa = useMemo(() => {
    const collator = new Intl.Collator("id", {
      numeric: true,
      sensitivity: "base",
    });
    return [...rekapSiswaList].sort((a, b) => {
      const valA = (a as Record<string, unknown>)[sortKeyRekap] ?? "";
      const valB = (b as Record<string, unknown>)[sortKeyRekap] ?? "";
      if (typeof valA === "number" && typeof valB === "number") {
        return sortDirectionRekap === "asc" ? valA - valB : valB - valA;
      }
      const r = collator.compare(String(valA), String(valB));
      return sortDirectionRekap === "asc" ? r : -r;
    });
  }, [rekapSiswaList, sortKeyRekap, sortDirectionRekap]);

  const paginatedRekapSiswa = useMemo(() => {
    return sortedRekapSiswa.slice(startIndexRekap, endIndexRekap);
  }, [sortedRekapSiswa, startIndexRekap, endIndexRekap]);

  const showSkeletonRiwayat = loading && records.length === 0;
  const isReloadingRiwayat = loading && records.length > 0;

  const showSkeletonRekap = loading && rekapSiswaList.length === 0;
  const isReloadingRekap = loading && rekapSiswaList.length > 0;

  const subTabs = [
    { key: "riwayat", label: "Riwayat pelanggaran", count: records.length },
    {
      key: "rekap_poin",
      label: "Akumulasi poin",
      count: rekapSiswaList.length,
    },
  ] as const;

  const thCls =
    "px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500";

  const kategoriDot = (kategori?: string) =>
    kategori === "Prestasi" ? "bg-emerald-500" : "bg-rose-500";

  const emptyRow = (text: string) => (
    <div className="px-4 py-14 text-center text-sm text-slate-500">{text}</div>
  );

  return (
    <div className="space-y-5">
      {/* Toast Notification Seragam */}
      <ToastNotification
        notification={notification}
        onClose={() => setNotification(null)}
      />

      {/* Ringkasan */}
      <KpiGrid className="grid-cols-1 sm:grid-cols-3">
        <KpiCard
          label="Pelanggaran hari ini"
          value={stat.pelanggaran_hari_ini}
          tone="rose"
          loading={loading && !rekapData}
        />
        <KpiCard
          label="Total catatan pelanggaran"
          value={stat.total_catatan}
          tone="blue"
          loading={loading && !rekapData}
        />
        <KpiCard
          label="Siswa tercatat poin"
          value={stat.siswa_tercatat}
          tone="amber"
          loading={loading && !rekapData}
        />
      </KpiGrid>

      {/* Sub-tab & aksi */}
      <div className="flex flex-col gap-3 border-b border-slate-200 md:flex-row md:items-end md:justify-between">
        <div
          role="tablist"
          aria-label="Jenis tampilan catatan"
          className="flex w-full min-w-0 max-w-full gap-4 sm:gap-6 overflow-x-auto no-scrollbar scroll-touch"
        >
          {subTabs.map((t) => {
            const active = activeSubTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSubTab(t.key)}
                className={`-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 pb-3 text-sm transition-colors cursor-pointer ${
                  active
                    ? "border-blue-600 font-bold text-blue-700"
                    : "border-transparent font-medium text-slate-500 hover:text-slate-800"
                }`}
              >
                <span>{t.label}</span>
                <span className="text-xs tabular-nums text-slate-400">
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 pb-3 sm:w-auto sm:flex-nowrap">
          <ExportMenu<"pdf" | "xlsx" | "csv">
            title="Unduh Catatan Pelanggaran"
            subtitle={
              activeSubTab === "rekap_poin"
                ? "Akumulasi Poin Siswa"
                : "Riwayat Pelanggaran"
            }
            options={EXPORT_LIST}
            onSelect={(fmt) => handleExportDirect(fmt)}
            className="flex-1 sm:flex-none"
          />

          <Link
            to="/pelanggaran"
            className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-2xs transition-colors hover:bg-blue-700 sm:flex-none"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Input pelanggaran</span>
          </Link>
        </div>
      </div>

      {/* Filter (hanya untuk Riwayat) */}
      {activeSubTab === "riwayat" && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 items-center">
          <div className="relative min-w-0">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari siswa, NIS, jenis pelanggaran…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-xs sm:text-sm placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:outline-hidden transition-all"
            />
          </div>

          <CustomDropdown
            value={kelasFilter}
            onChange={(val) => {
              setKelasFilter(String(val));
              setCurrentPage(1);
            }}
            options={[
              { value: "ALL", label: "Semua Kelas" },
              ...uniqueKelas.map((k) => ({ value: k, label: k })),
            ]}
            icon={<Filter className="h-3.5 w-3.5 text-slate-400" />}
            className="w-full"
            align="right"
          />

          <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-1 min-w-0">
            <div className="min-w-0 flex-1">
              <CustomDatePicker
                value={tanggalFilter}
                onChange={(val) => {
                  setTanggalFilter(val);
                  setCurrentPage(1);
                }}
                placeholder="Pilih tanggal…"
                align="right"
                className="w-full"
              />
            </div>
            {tanggalFilter && (
              <button
                type="button"
                onClick={() => {
                  setTanggalFilter("");
                  setCurrentPage(1);
                }}
                title="Hapus filter tanggal"
                aria-label="Hapus filter tanggal"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 1: RIWAYAT CATATAN PELANGGARAN */}
      <div
        id="pelanggaran-table-top"
        className={
          activeSubTab === "riwayat"
            ? "min-h-[450px] overflow-hidden rounded-lg border border-slate-200 bg-white"
            : "hidden"
        }
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h4 className="text-sm font-medium text-slate-900">
            Daftar catatan{" "}
            <span className="tabular-nums text-slate-400">
              {records.length}
            </span>
          </h4>
        </div>

        <DashboardPagination
          displayLimit={displayLimit}
          setDisplayLimit={setDisplayLimit}
          currentPage={currentPage}
          setCurrentPage={setCurrentPage}
          totalItems={totalItemsRiwayat}
          totalPages={totalPagesRiwayat}
          safeCurrentPage={safeCurrentPageRiwayat}
          startIndex={startIndexRiwayat}
          endIndex={endIndexRiwayat}
          variant="toolbar"
        />

        {showSkeletonRiwayat && (
          <div className="space-y-3 p-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={`skel-m-${idx}`}
                className="animate-pulse space-y-2 border-b border-slate-100 pb-3"
              >
                <div className="flex justify-between">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-5 w-16 rounded-md" />
                </div>
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-10 w-full rounded-md" />
              </div>
            ))}
          </div>
        )}

        {!showSkeletonRiwayat && (
          <div
            className={`transition-opacity duration-150 ${
              isReloadingRiwayat
                ? "pointer-events-none opacity-50"
                : "opacity-100"
            }`}
          >
            {/* 1. Daftar (< lg) */}
            <div className="lg:hidden">
              <ul className="divide-y divide-slate-100">
                {paginatedRecords.map((r) => {
                  const kat = getKategoriPelanggaran(r.poin);
                  const prestasi = r.kategori === "Prestasi";
                  return (
                    <li key={r.id} className="space-y-2.5 px-4 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">
                            {r.nama_siswa}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            <span className="font-mono">{r.nis}</span>
                            <span className="mx-1.5 text-slate-300">·</span>
                            {r.kelas}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums ${
                            prestasi
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : kat.badge
                          }`}
                        >
                          {prestasi ? `+${r.poin}` : r.poin} poin
                        </span>
                      </div>

                      <p className="line-clamp-2 text-sm leading-relaxed text-slate-700">
                        {r.jenis_pelanggaran}
                      </p>

                      <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                        <span
                          aria-hidden
                          className={`h-1.5 w-1.5 rounded-full ${kategoriDot(r.kategori)}`}
                        />
                        {prestasi ? "Prestasi" : "Pelanggaran"}
                        <span className="text-slate-300">·</span>
                        <span className="font-mono tabular-nums">
                          {r.tanggal_waktu_formatted}
                        </span>
                      </p>

                      <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                        <p className="min-w-0 truncate text-xs text-slate-500">
                          Penegur{" "}
                          <span className="font-medium text-slate-700">
                            {r.nama_penanggung_jawab}
                          </span>
                        </p>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedDetail(r)}
                            title="Lihat Detail Slip"
                            className="inline-flex min-h-9 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Slip</span>
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmItem(r)}
                              title="Hapus Catatan (Khusus Admin)"
                              aria-label="Hapus catatan"
                              className="grid h-9 w-9 place-items-center rounded-md border border-slate-200 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {!loading &&
                records.length === 0 &&
                emptyRow("Belum ada catatan pelanggaran yang sesuai.")}
            </div>

            {/* 2. Tabel (>= lg) */}
            <div className="hidden w-full min-w-0 max-w-full overflow-x-auto lg:block">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-[#F4F7FC] text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <SortableTh
                      label="Tanggal & Waktu"
                      field="tanggal_waktu"
                      sortKey={sortKey}
                      sortDir={sortDirection}
                      onSort={handleSort}
                      className="whitespace-nowrap"
                    />
                    <SortableTh
                      label="Siswa"
                      field="nama_siswa"
                      sortKey={sortKey}
                      sortDir={sortDirection}
                      onSort={handleSort}
                    />
                    <SortableTh
                      label="Kelas"
                      field="kelas"
                      sortKey={sortKey}
                      sortDir={sortDirection}
                      onSort={handleSort}
                    />
                    <SortableTh
                      label="Jenis Pelanggaran"
                      field="jenis_pelanggaran"
                      sortKey={sortKey}
                      sortDir={sortDirection}
                      onSort={handleSort}
                    />
                    <SortableTh
                      label="Poin"
                      field="poin"
                      sortKey={sortKey}
                      sortDir={sortDirection}
                      onSort={handleSort}
                    />
                    <SortableTh
                      label="Guru / Tendik Penegur"
                      field="nama_penanggung_jawab"
                      sortKey={sortKey}
                      sortDir={sortDirection}
                      onSort={handleSort}
                    />
                    <th className={thCls}>Tanda Tangan</th>
                    <th className={`${thCls} text-center`}>Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedRecords.map((r) => {
                    const kat = getKategoriPelanggaran(r.poin);
                    const prestasi = r.kategori === "Prestasi";
                    return (
                      <tr
                        key={r.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-slate-500">
                          {r.tanggal_waktu_formatted}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">
                            {r.nama_siswa}
                          </p>
                          <p className="font-mono text-xs text-slate-400">
                            {r.nis}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                          {r.kelas}
                        </td>
                        <td className="max-w-xs px-4 py-3">
                          <p className="mb-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                            <span
                              aria-hidden
                              className={`h-1.5 w-1.5 rounded-full ${kategoriDot(r.kategori)}`}
                            />
                            {prestasi ? "Prestasi" : "Pelanggaran"}
                          </p>
                          <p
                            className="line-clamp-2 text-slate-800"
                            title={r.jenis_pelanggaran}
                          >
                            {r.jenis_pelanggaran}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums ${
                              prestasi
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : kat.badge
                            }`}
                          >
                            {prestasi ? `+${r.poin}` : r.poin}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                          {r.nama_penanggung_jawab}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {r.tanda_tangan_siswa ? (
                            <button
                              type="button"
                              onClick={() => setSelectedDetail(r)}
                              className="rounded-md border border-slate-200 bg-white p-1 transition-colors hover:bg-slate-50 cursor-pointer"
                              title="Klik untuk melihat tanda tangan"
                            >
                              <img
                                src={r.tanda_tangan_siswa}
                                alt="TTD"
                                className="h-6 w-12 object-contain"
                              />
                            </button>
                          ) : (
                            <span
                              className="text-xs text-slate-400"
                              title="Siswa belum membuat tanda tangan digital di profilnya"
                            >
                              Belum ada TTD
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-center">
                          <div className="flex items-center justify-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => setSelectedDetail(r)}
                              title="Lihat Detail Tiket"
                              aria-label="Lihat detail"
                              className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmItem(r)}
                                title="Hapus Catatan (Khusus Admin)"
                                aria-label="Hapus catatan"
                                className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {!loading && records.length === 0 && (
                    <tr>
                      <td colSpan={8}>
                        {emptyRow("Belum ada catatan pelanggaran yang sesuai.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <DashboardPagination
          displayLimit={displayLimit}
          setDisplayLimit={setDisplayLimit}
          currentPage={currentPage}
          setCurrentPage={setCurrentPage}
          totalItems={totalItemsRiwayat}
          totalPages={totalPagesRiwayat}
          safeCurrentPage={safeCurrentPageRiwayat}
          startIndex={startIndexRiwayat}
          endIndex={endIndexRiwayat}
          variant="footer"
          scrollTargetId="pelanggaran-table-top"
        />
      </div>

      {/* SUB-TAB 2: AKUMULASI POIN SISWA */}
      <div
        id="rekap-poin-table-top"
        className={
          activeSubTab === "rekap_poin"
            ? "min-h-[450px] overflow-hidden rounded-lg border border-slate-200 bg-white"
            : "hidden"
        }
      >
        <div className="border-b border-slate-200 px-4 py-3">
          <h4 className="text-sm font-medium text-slate-900">
            Peringkat akumulasi poin kedisiplinan{" "}
            <span className="tabular-nums text-slate-400">
              {rekapSiswaList.length}
            </span>
          </h4>
          <p className="mt-0.5 text-xs text-slate-500">
            Siswa dengan catatan poin kedisiplinan dan reward prestasi
          </p>
        </div>

        <DashboardPagination
          displayLimit={displayLimit}
          setDisplayLimit={setDisplayLimit}
          currentPage={currentPage}
          setCurrentPage={setCurrentPage}
          totalItems={totalItemsRekap}
          totalPages={totalPagesRekap}
          safeCurrentPage={safeCurrentPageRekap}
          startIndex={startIndexRekap}
          endIndex={endIndexRekap}
          variant="toolbar"
        />

        {showSkeletonRekap && (
          <div className="space-y-3 p-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={`skel-rekap-${idx}`}
                className="animate-pulse space-y-2 border-b border-slate-100 pb-3"
              >
                <div className="flex justify-between">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-5 w-16 rounded-md" />
                </div>
                <Skeleton className="h-4 w-48" />
              </div>
            ))}
          </div>
        )}

        {!showSkeletonRekap && (
          <div
            className={`transition-opacity duration-150 ${
              isReloadingRekap
                ? "pointer-events-none opacity-50"
                : "opacity-100"
            }`}
          >
            {/* 1. Daftar (< lg) */}
            <div className="lg:hidden">
              <ul className="divide-y divide-slate-100">
                {paginatedRekapSiswa.map((item, idx) => {
                  const poinBersih = item.poin_bersih ?? item.total_poin ?? 0;
                  const statusInfo = getStatusPembinaan(item.total_poin);
                  const actualNo = startIndexRekap + idx + 1;
                  return (
                    <li key={idx} className="space-y-2.5 px-4 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="w-6 shrink-0 pt-0.5 text-right text-xs tabular-nums text-slate-400">
                            {actualNo}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">
                              {item.nama_siswa}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              <span className="font-mono">{item.nis}</span>
                              <span className="mx-1.5 text-slate-300">·</span>
                              {item.kelas}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-semibold tabular-nums text-slate-900">
                            {item.poin_bersih ?? item.total_poin}
                            <span className="ml-1 text-xs font-normal text-slate-500">
                              poin bersih
                            </span>
                          </p>
                          <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                            <span className="text-rose-600">
                              Pelanggaran{" "}
                              {item.total_poin_pelanggaran ??
                                item.total_pelanggaran ??
                                item.total_poin}
                            </span>
                            <span className="mx-1 text-slate-300">·</span>
                            <span className="text-emerald-600">
                              Prestasi +
                              {item.total_poin_prestasi ??
                                item.total_prestasi ??
                                0}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                        <span className="text-xs text-slate-500">
                          Total kasus{" "}
                          <span className="font-medium text-slate-800">
                            {item.jumlah_pelanggaran} kali
                          </span>
                        </span>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusInfo.badge}`}
                          >
                            {statusInfo.status}
                          </span>
                          {poinBersih >= 15 && (
                            <button
                              type="button"
                              onClick={() => setSpModalSiswa(item)}
                              title="Cetak Surat Panggilan (SP)"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
                            >
                              <FileText className="h-3 w-3" />
                              <span>SP</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {!loading &&
                rekapSiswaList.length === 0 &&
                emptyRow("Belum ada akumulasi poin tercatat.")}
            </div>

            {/* 2. Tabel (>= lg) */}
            <div className="hidden w-full min-w-0 max-w-full overflow-x-auto lg:block">
              <table className="w-full min-w-[750px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-[#F4F7FC] text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className={`${thCls} w-12 text-center`}>No</th>
                    <SortableTh
                      label="Nama Siswa"
                      field="nama_siswa"
                      sortKey={sortKeyRekap}
                      sortDir={sortDirectionRekap}
                      onSort={handleSortRekap}
                    />
                    <SortableTh
                      label="NIS"
                      field="nis"
                      sortKey={sortKeyRekap}
                      sortDir={sortDirectionRekap}
                      onSort={handleSortRekap}
                    />
                    <SortableTh
                      label="Kelas"
                      field="kelas"
                      sortKey={sortKeyRekap}
                      sortDir={sortDirectionRekap}
                      onSort={handleSortRekap}
                    />
                    <th className={`${thCls} text-center`}>Poin Pelanggaran</th>
                    <th className={`${thCls} text-center`}>Poin Prestasi</th>
                    <SortableTh
                      label="Poin Bersih"
                      field="total_poin"
                      sortKey={sortKeyRekap}
                      sortDir={sortDirectionRekap}
                      onSort={handleSortRekap}
                      align="center"
                    />
                    <th className={thCls}>Status Pembinaan</th>
                    <th className={`${thCls} text-center`}>Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedRekapSiswa.map((item, idx) => {
                    const poinBersih = item.poin_bersih ?? item.total_poin ?? 0;
                    const statusInfo = getStatusPembinaan(poinBersih);
                    const actualNo = startIndexRekap + idx + 1;
                    return (
                      <tr
                        key={idx}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-4 py-3 text-center text-xs tabular-nums text-slate-400">
                          {actualNo}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {item.nama_siswa}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-500">
                          {item.nis}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {item.kelas}
                        </td>
                        <td className="px-4 py-3 text-center tabular-nums text-rose-600">
                          {item.total_poin_pelanggaran ??
                            item.total_pelanggaran ??
                            item.total_poin}
                        </td>
                        <td className="px-4 py-3 text-center tabular-nums text-emerald-600">
                          {item.total_poin_prestasi ?? item.total_prestasi ?? 0}
                        </td>
                        <td className="px-4 py-3 text-center font-semibold tabular-nums text-slate-900">
                          {poinBersih}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusInfo.badge}`}
                          >
                            {statusInfo.status}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-center">
                          {poinBersih >= 15 ? (
                            <button
                              type="button"
                              onClick={() => setSpModalSiswa(item)}
                              title="Cetak Surat Panggilan Orang Tua (SP)"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              <span>Cetak SP</span>
                            </button>
                          ) : (
                            <span className="text-xs text-slate-300">–</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {!loading && rekapSiswaList.length === 0 && (
                    <tr>
                      <td colSpan={9}>
                        {emptyRow("Belum ada akumulasi poin tercatat.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <DashboardPagination
          displayLimit={displayLimit}
          setDisplayLimit={setDisplayLimit}
          currentPage={currentPage}
          setCurrentPage={setCurrentPage}
          totalItems={totalItemsRekap}
          totalPages={totalPagesRekap}
          safeCurrentPage={safeCurrentPageRekap}
          startIndex={startIndexRekap}
          endIndex={endIndexRekap}
          variant="footer"
          scrollTargetId="rekap-poin-table-top"
        />
      </div>

      {/* Detail & cetak slip pelanggaran */}
      <Sheet
        isOpen={Boolean(selectedDetail)}
        onClose={() => setSelectedDetail(null)}
        labelledBy="detail-pelanggaran-title"
        size="md"
        tall={true}
      >
        {selectedDetail && (
          <>
            <SheetHeader
              id="detail-pelanggaran-title"
              title="Slip Bukti Pelanggaran Siswa"
              subtitle="SMKN 21 Jakarta"
              onClose={() => setSelectedDetail(null)}
            />
            <SheetBody>
              <div className="space-y-5">
                <dl className="divide-y divide-slate-100 text-sm">
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-slate-500">Waktu kejadian</dt>
                    <dd className="text-right text-slate-900">
                      {selectedDetail.tanggal_waktu_formatted}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-slate-500">Nama siswa</dt>
                    <dd className="text-right font-medium text-slate-900">
                      {selectedDetail.nama_siswa}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-slate-500">NIS & kelas</dt>
                    <dd className="text-right text-slate-900">
                      {selectedDetail.nis} · {selectedDetail.kelas}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-slate-500">Guru / tendik penegur</dt>
                    <dd className="text-right text-slate-900">
                      {selectedDetail.nama_penanggung_jawab}
                    </dd>
                  </div>
                  <div className="space-y-1 py-2.5">
                    <dt className="text-slate-500">Jenis pelanggaran</dt>
                    <dd className="leading-relaxed text-slate-900">
                      {selectedDetail.jenis_pelanggaran}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-slate-500">Bobot poin</dt>
                    <dd className="text-base font-semibold tabular-nums text-slate-900">
                      +{selectedDetail.poin} poin
                    </dd>
                  </div>
                </dl>

                <div>
                  <p className="mb-1.5 text-xs text-slate-500">
                    Tanda tangan digital pengakuan siswa
                  </p>
                  <div className="flex h-28 w-full items-center justify-center rounded-md border border-slate-200 bg-white p-2">
                    {selectedDetail.tanda_tangan_siswa ? (
                      <img
                        src={selectedDetail.tanda_tangan_siswa}
                        alt="TTD Siswa"
                        className="max-h-full object-contain"
                      />
                    ) : (
                      <div className="p-2 text-center">
                        <p className="text-sm text-slate-600">
                          Siswa belum membuat tanda tangan digital
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          Tercatat otomatis via verifikasi biometrik wajah
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </SheetBody>
            <SheetFooter>
              <Button
                variant="outline"
                icon={<Printer className="h-4 w-4" />}
                onClick={() => window.print()}
              >
                Cetak Slip
              </Button>
              <Button variant="soft" onClick={() => setSelectedDetail(null)}>
                Tutup
              </Button>
            </SheetFooter>
          </>
        )}
      </Sheet>

      {/* Konfirmasi hapus */}
      <Sheet
        isOpen={Boolean(deleteConfirmItem)}
        onClose={() => setDeleteConfirmItem(null)}
        labelledBy="delete-pelanggaran-title"
        size="sm"
      >
        {deleteConfirmItem && (
          <>
            <SheetHeader
              id="delete-pelanggaran-title"
              title="Hapus Catatan Pelanggaran?"
              subtitle={`${deleteConfirmItem.nama_siswa} (${deleteConfirmItem.poin} poin)`}
              onClose={() => setDeleteConfirmItem(null)}
            />
            <SheetBody>
              <p className="text-sm leading-relaxed text-slate-600">
                Hapus catatan pelanggaran untuk{" "}
                <strong className="font-medium text-slate-900">
                  {deleteConfirmItem.nama_siswa}
                </strong>{" "}
                ({deleteConfirmItem.poin} poin)? Akumulasi poin siswa akan
                otomatis disesuaikan di sistem.
              </p>
            </SheetBody>
            <SheetFooter>
              <Button
                variant="outline"
                disabled={deleteLoading}
                onClick={() => setDeleteConfirmItem(null)}
              >
                Batal
              </Button>
              <Button
                variant="danger"
                loading={deleteLoading}
                onClick={handleDelete}
              >
                Ya, Hapus
              </Button>
            </SheetFooter>
          </>
        )}
      </Sheet>

      {/* Cetak Surat Panggilan (SP) orang tua */}
      {spModalSiswa && (
        <ModalCetakSuratPanggilan
          isOpen={Boolean(spModalSiswa)}
          onClose={() => setSpModalSiswa(null)}
          siswa={{
            nama: spModalSiswa.nama_siswa,
            nis: spModalSiswa.nis,
            kelas: spModalSiswa.kelas,
          }}
          totalPoin={spModalSiswa.poin_bersih ?? spModalSiswa.total_poin ?? 0}
          pelanggaranList={records.filter(
            (r) =>
              r.nis === spModalSiswa.nis &&
              Number(r.poin || 0) > 0 &&
              String(r.kategori || "").toLowerCase() !== "prestasi",
          )}
          statusPembinaan={
            getStatusPembinaan(
              spModalSiswa.poin_bersih ?? spModalSiswa.total_poin ?? 0,
            ).status
          }
        />
      )}
    </div>
  );
}
