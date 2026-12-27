import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../services/api";
import { rekapService, izinService } from "../services";
import type { AksiVerifikasi } from "../services/izinService";
import { useAuth } from "../context/AuthContext";
import { useRealtimeSubscription } from "../services/realtimeService";
import { useDelayedLoading } from "./useDelayedLoading";
import {
  BULAN_OPTIONS,
  DEFAULT_YEARS,
  getDefaultTabForCategory,
  getInitialPiketRoleFromStorage,
  resolveDashboardCategory,
  sanitizeDashboardTab,
  type DashboardCategory,
  type DashboardNotification,
  type DashboardTabId,
  type DeletingIzinState,
  type PeriodeMode,
  type PerpusTipeFilter,
  type SiswaPeriodeData,
} from "../components/dashboard/dashboardTypes";
import {
  countPerpusVisitors,
  filterBasePerpus,
  filterIzinPiket,
  filterPelanggaranSiswa,
  filterPengajuanIzin,
  filterPerpusByTipe,
  filterRekapSiswa,
  filterRiwayatHarian,
} from "../components/dashboard/dashboardFilters";

export function useDashboardData() {
  const { user, isPiket, isAdmin, saveSignature } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // Periode & tahun dinamis
  const [periodeMode, setPeriodeMode] = useState<PeriodeMode>("bulan");
  const [selectedBulan, setSelectedBulan] = useState(
    () => new Date().getMonth() + 1,
  );
  const [selectedTahun, setSelectedTahun] = useState(() =>
    new Date().getFullYear(),
  );
  const [availableYears, setAvailableYears] = useState<number[]>(DEFAULT_YEARS);
  const [isSudinModalOpen, setIsSudinModalOpen] = useState(false);

  // Filter & modal UI state
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [kelasFilter, setKelasFilter] = useState("ALL");
  const [statusIzinFilter, setStatusIzinFilter] = useState("ALL"); // "ALL", "Menunggu", "Disetujui", "Ditolak"
  const [perpusTipeFilter, setPerpusTipeFilter] =
    useState<PerpusTipeFilter>("ALL");
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
  const [selectedSuratModal, setSelectedSuratModal] = useState<any | null>(
    null,
  );
  const [selectedSlipModal, setSelectedSlipModal] = useState<any | null>(null);
  const [rejectModalItem, setRejectModalItem] = useState<any | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [showSigModal, setShowSigModal] = useState(false);

  // Paginasi & slider batas data aktif
  const [displayLimit, setDisplayLimit] = useState(25);

  // Data utama dari API
  const [siswaPeriode, setSiswaPeriode] = useState<SiswaPeriodeData>({
    statistik: {},
    daftar: [],
  });
  const [riwayatHarian, setRiwayatHarian] = useState<any[]>([]);
  const [riwayatPerpus, setRiwayatPerpus] = useState<any[]>([]);
  const [pengajuanList, setPengajuanList] = useState<any[]>([]);
  const [izinPiketList, setIzinPiketList] = useState<any[]>([]);
  const [pelanggaranList, setPelanggaranList] = useState<any[]>([]);
  const [stafList, setStafList] = useState<any[]>([]);

  const [notification, setNotification] =
    useState<DashboardNotification | null>(null);

  // Request ID race guard & state konfirmasi hapus izin piket
  const reqIdRef = useRef(0);
  const abortCtrlRef = useRef<AbortController | null>(null);
  const [deletingIzin, setDeletingIzin] = useState<DeletingIzinState | null>(
    null,
  );
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Ambil daftar tahun dinamis dari database
  useEffect(() => {
    rekapService
      .getAvailableYears()
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setAvailableYears(data);
        }
      })
      .catch((err) => {
        console.warn("Menggunakan fallback tahun:", err);
      });
  }, []);

  const tahunDropdownOptions = useMemo(
    () => availableYears.map((t) => ({ value: t, label: `${t}` })),
    [availableYears],
  );

  // Tab aktif: diturunkan langsung dari URL query `?tab=` + fallback role-safe tanpa cascading effect
  const [fallbackTab, setFallbackTab] = useState<DashboardTabId>(() => {
    const urlTab = new URLSearchParams(window.location.search).get("tab");
    return sanitizeDashboardTab(urlTab, getInitialPiketRoleFromStorage());
  });

  const urlTab = searchParams.get("tab");
  const activeTab: DashboardTabId = sanitizeDashboardTab(
    urlTab ?? fallbackTab,
    isPiket,
  );

  const handleTabChange = useCallback(
    (targetTab: string) => {
      const safeTab = sanitizeDashboardTab(targetTab, isPiket);
      setFallbackTab(safeTab);
      setSearchTerm("");
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("tab", safeTab);
          return next;
        },
        { replace: true },
      );
    },
    [isPiket, setSearchParams],
  );

  const activeCategory: DashboardCategory = useMemo(
    () => resolveDashboardCategory(activeTab),
    [activeTab],
  );

  const handleSelectCategory = useCallback(
    (cat: DashboardCategory) => {
      handleTabChange(getDefaultTabForCategory(cat, isPiket));
    },
    [handleTabChange, isPiket],
  );

  const handleSaveSignature = useCallback(
    async (dataUrl: string) => {
      if (user) {
        await saveSignature(dataUrl);
        setNotification({
          type: "success",
          message: "Tanda tangan Guru Piket berhasil diperbarui!",
        });
      }
    },
    [user, saveSignature],
  );

  const hasAnyTableData =
    (siswaPeriode.daftar?.length || 0) > 0 ||
    riwayatHarian.length > 0 ||
    riwayatPerpus.length > 0 ||
    pengajuanList.length > 0 ||
    izinPiketList.length > 0;
  const showTableSkeleton = useDelayedLoading(loading, hasAnyTableData);

  // Auto-dismiss floating toast notification setelah 5 detik
  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(() => {
      setNotification(null);
    }, 5000);
    return () => clearTimeout(timer);
  }, [notification]);

  // Reset pagination otomatis saat tab, filter, atau limit berubah (derived tanpa cascading effect)
  const filterKey = `${activeTab}|${searchTerm}|${kelasFilter}|${statusIzinFilter}|${perpusTipeFilter}|${displayLimit}`;
  const [pageState, setPageState] = useState<{ key: string; page: number }>({
    key: filterKey,
    page: 1,
  });
  const currentPage = pageState.key === filterKey ? pageState.page : 1;
  const setCurrentPage = useCallback(
    (nextPage: number) => {
      setPageState({ key: filterKey, page: nextPage });
    },
    [filterKey],
  );

  const fetchData = useCallback(
    async (isManual = false, silent = false) => {
      if (abortCtrlRef.current) {
        abortCtrlRef.current.abort();
      }
      const abortCtrl = new AbortController();
      abortCtrlRef.current = abortCtrl;
      const signal = abortCtrl.signal;

      const currentReqId = ++reqIdRef.current;
      if (!silent) {
        setLoading(true);
      }
      try {
        const delayPromise = isManual
          ? new Promise((resolve) => setTimeout(resolve, 450))
          : Promise.resolve();

        const [
          resPeriode,
          resHarian,
          resPerpus,
          resPengajuan,
          resPiket,
          resPelanggaran,
          resStaf,
        ] = await Promise.allSettled([
          rekapService.getSiswaPeriode(
            {
              mode: periodeMode,
              bulan: selectedBulan,
              tahun: selectedTahun,
            },
            signal,
          ),
          rekapService.getHarian(
            {
              mode: periodeMode,
              bulan: selectedBulan,
              tahun: selectedTahun,
            },
            signal,
          ),
          rekapService.getPerpus(
            {
              mode: periodeMode,
              bulan: selectedBulan,
              tahun: selectedTahun,
            },
            signal,
          ),
          izinService.getPengajuanList(signal),
          izinService.getIzinPiketList(
            {
              tanggal: "ALL",
            },
            signal,
          ),
          api.get("/pelanggaran", {
            params: {
              limit: 1000,
              ...(periodeMode === "bulan" ? { bulan: selectedBulan } : {}),
              tahun: selectedTahun,
            },
            signal,
          }),
          isAdmin
            ? api.get("/staf", { signal })
            : Promise.resolve({ data: { data: [] } } as any),
          delayPromise,
        ]);

        if (currentReqId !== reqIdRef.current || signal.aborted) return;

        if (resPeriode.status === "fulfilled" && resPeriode.value) {
          setSiswaPeriode(resPeriode.value);
        }
        if (resHarian.status === "fulfilled" && resHarian.value) {
          setRiwayatHarian(
            Array.isArray(resHarian.value)
              ? resHarian.value
              : (resHarian.value as any)?.items || [],
          );
        }
        if (resPerpus.status === "fulfilled" && resPerpus.value) {
          setRiwayatPerpus(
            Array.isArray(resPerpus.value)
              ? resPerpus.value
              : (resPerpus.value as any)?.items || [],
          );
        }
        if (resPengajuan.status === "fulfilled" && resPengajuan.value) {
          setPengajuanList(resPengajuan.value);
        }
        if (resPiket.status === "fulfilled" && resPiket.value) {
          setIzinPiketList(resPiket.value);
        }
        if (
          resPelanggaran.status === "fulfilled" &&
          resPelanggaran.value?.data?.data
        ) {
          setPelanggaranList(resPelanggaran.value.data.data);
        }
        if (resStaf.status === "fulfilled" && resStaf.value?.data?.data) {
          setStafList(resStaf.value.data.data);
        }

        if (isManual) {
          setNotification({
            type: "success",
            message:
              "Data rekapitulasi & riwayat kehadiran berhasil diperbarui!",
          });
        }
      } catch (err) {
        if (currentReqId !== reqIdRef.current || abortCtrl.signal.aborted)
          return;
        console.error("Gagal mengambil data rekap:", err);
        if (isManual) {
          setNotification({
            type: "error",
            message:
              "Gagal memperbarui data rekapitulasi. Periksa koneksi backend.",
          });
        }
      } finally {
        if (currentReqId === reqIdRef.current && !abortCtrl.signal.aborted) {
          if (!silent) {
            setLoading(false);
          }
        }
      }
    },
    [periodeMode, selectedBulan, selectedTahun, isAdmin],
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void fetchData();
      }
    });
    return () => {
      cancelled = true;
      if (abortCtrlRef.current) {
        abortCtrlRef.current.abort();
      }
    };
  }, [fetchData]);

  // Sinkronisasi data realtime otomatis lintas tab & perangkat dashboard
  useRealtimeSubscription(
    ["presensi", "izin", "pelanggaran", "piket", "siswa", "libur", "pjj"],
    () => {
      void fetchData(false, true);
    },
  );

  const handleDeleteIzinPiket = useCallback((id: number, nama: string) => {
    setDeletingIzin({ id, nama });
  }, []);

  const executeDeleteIzinPiket = useCallback(async () => {
    if (!deletingIzin) return;
    setDeleteLoading(true);
    try {
      await izinService.deleteIzinPiket(deletingIzin.id);
      setNotification({
        type: "success",
        message: `Surat izin untuk ${deletingIzin.nama} berhasil dihapus dari sistem.`,
      });
      const deletedId = deletingIzin.id;
      setDeletingIzin(null);
      setIzinPiketList((prev) => prev.filter((item) => item.id !== deletedId));
      void fetchData(false, true);
    } catch (err: any) {
      setNotification({
        type: "error",
        message:
          err.response?.data?.message || "Gagal menghapus surat izin piket.",
      });
    } finally {
      setDeleteLoading(false);
    }
  }, [deletingIzin, fetchData]);

  const handleVerifikasi = useCallback(
    async (id: number, aksi: AksiVerifikasi, catatan = "") => {
      setVerifyingId(id);
      const prevPengajuan = pengajuanList;
      // Optimistic update status pengajuan langsung di UI
      setPengajuanList((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status_pengajuan:
                  aksi === "Disetujui" ? "Disetujui" : "Ditolak",
                catatan_guru: catatan || item.catatan_guru,
              }
            : item,
        ),
      );

      try {
        const res = await izinService.verifikasiPengajuan(id, aksi, catatan);
        if (res && res.success) {
          setRejectModalItem(null);
          setRejectNote("");
          setNotification({
            type: "success",
            message: `Pengajuan izin berhasil ${aksi.toLowerCase()}!`,
          });

          // Broadcast real-time event ke tab portal siswa
          try {
            if (typeof BroadcastChannel !== "undefined") {
              const bc = new BroadcastChannel("smkn21_absensi_channel");
              bc.postMessage({
                type: "IZIN_VERIFIED",
                id,
                aksi,
                timestamp: Date.now(),
              });
              bc.close();
            }
          } catch {
            // ignore
          }
          try {
            localStorage.setItem(
              "smkn21_last_izin_update",
              Date.now().toString(),
            );
          } catch {
            // ignore
          }
          // Background silent sync tanpa unmount UI / tanpa skeleton flash
          void fetchData(false, true);
        } else {
          // Rollback jika server menolak
          setPengajuanList(prevPengajuan);
          setNotification({
            type: "error",
            message: "Gagal memproses verifikasi surat pengajuan.",
          });
        }
      } catch (err: any) {
        // Rollback jika terjadi kesalahan jaringan
        setPengajuanList(prevPengajuan);
        setNotification({
          type: "error",
          message:
            err.response?.data?.message ||
            "Gagal memproses verifikasi surat pengajuan.",
        });
      } finally {
        setVerifyingId(null);
      }
    },
    [pengajuanList, fetchData],
  );

  // Filtered datasets via pure helper functions
  const filteredSiswa = useMemo(
    () => filterRekapSiswa(siswaPeriode.daftar, searchTerm, kelasFilter),
    [siswaPeriode.daftar, searchTerm, kelasFilter],
  );

  const filteredHarian = useMemo(
    () => filterRiwayatHarian(riwayatHarian, searchTerm, kelasFilter),
    [riwayatHarian, searchTerm, kelasFilter],
  );

  const baseFilteredPerpus = useMemo(
    () => filterBasePerpus(riwayatPerpus, searchTerm, kelasFilter),
    [riwayatPerpus, searchTerm, kelasFilter],
  );

  const perpusCounts = useMemo(
    () => countPerpusVisitors(baseFilteredPerpus),
    [baseFilteredPerpus],
  );

  const filteredPerpus = useMemo(
    () => filterPerpusByTipe(baseFilteredPerpus, perpusTipeFilter),
    [baseFilteredPerpus, perpusTipeFilter],
  );

  const filteredPengajuan = useMemo(
    () =>
      filterPengajuanIzin(pengajuanList, {
        searchTerm,
        kelasFilter,
        statusIzinFilter,
        periodeMode,
        selectedBulan,
        selectedTahun,
      }),
    [
      pengajuanList,
      searchTerm,
      kelasFilter,
      statusIzinFilter,
      periodeMode,
      selectedBulan,
      selectedTahun,
    ],
  );

  const filteredIzinPiket = useMemo(
    () =>
      filterIzinPiket(izinPiketList, {
        searchTerm,
        kelasFilter,
        periodeMode,
        selectedBulan,
        selectedTahun,
      }),
    [
      izinPiketList,
      searchTerm,
      kelasFilter,
      periodeMode,
      selectedBulan,
      selectedTahun,
    ],
  );

  const filteredPelanggaran = useMemo(
    () =>
      filterPelanggaranSiswa(pelanggaranList, {
        searchTerm,
        kelasFilter,
        periodeMode,
        selectedBulan,
        selectedTahun,
      }),
    [
      pelanggaranList,
      searchTerm,
      kelasFilter,
      periodeMode,
      selectedBulan,
      selectedTahun,
    ],
  );

  const pendingCount = useMemo(
    () =>
      pengajuanList.filter((p: any) => p.status_pengajuan === "Menunggu")
        .length,
    [pengajuanList],
  );

  const uniqueKelas = useMemo(() => {
    const list = siswaPeriode.daftar?.map((s: any) => s.kelas) || [];
    return Array.from(new Set(list)).filter(Boolean) as string[];
  }, [siswaPeriode.daftar]);

  const namaBulanTerpilih = useMemo(() => {
    const b = BULAN_OPTIONS.find((opt) => opt.value === Number(selectedBulan));
    return b ? b.label : "";
  }, [selectedBulan]);

  // Perhitungan batas tampilan dan paginasi data aktif
  const currentTotalList = useMemo(() => {
    if (activeTab === "rekap_siswa") return filteredSiswa;
    if (activeTab === "riwayat_harian") return filteredHarian;
    if (activeTab === "riwayat_perpus") return filteredPerpus;
    if (activeTab === "verifikasi_izin") return filteredPengajuan;
    if (activeTab === "izin_piket") return filteredIzinPiket;
    if (activeTab === "pelanggaran_siswa") return filteredPelanggaran;
    if (activeTab === "manajemen_piket") return stafList;
    return [];
  }, [
    activeTab,
    filteredSiswa,
    filteredHarian,
    filteredPerpus,
    filteredPengajuan,
    filteredIzinPiket,
    filteredPelanggaran,
    stafList,
  ]);

  const totalItems = currentTotalList.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / displayLimit));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * displayLimit;
  const endIndex = Math.min(startIndex + displayLimit, totalItems);

  const paginatedSiswa = useMemo(
    () =>
      activeTab === "rekap_siswa"
        ? filteredSiswa.slice(startIndex, endIndex)
        : [],
    [activeTab, filteredSiswa, startIndex, endIndex],
  );

  const paginatedHarian = useMemo(
    () =>
      activeTab === "riwayat_harian"
        ? filteredHarian.slice(startIndex, endIndex)
        : [],
    [activeTab, filteredHarian, startIndex, endIndex],
  );

  const paginatedPerpus = useMemo(
    () =>
      activeTab === "riwayat_perpus"
        ? filteredPerpus.slice(startIndex, endIndex)
        : [],
    [activeTab, filteredPerpus, startIndex, endIndex],
  );

  const paginatedPengajuan = useMemo(
    () =>
      activeTab === "verifikasi_izin"
        ? filteredPengajuan.slice(startIndex, endIndex)
        : [],
    [activeTab, filteredPengajuan, startIndex, endIndex],
  );

  const paginatedIzinPiket = useMemo(
    () =>
      activeTab === "izin_piket"
        ? filteredIzinPiket.slice(startIndex, endIndex)
        : [],
    [activeTab, filteredIzinPiket, startIndex, endIndex],
  );

  // Ekspor Data Laporan (PDF .pdf, Excel .xlsx, Excel .xls, CSV .csv) Sesuai Periode Aktif
  const handleExport = useCallback(
    async (format = "xlsx") => {
      try {
        const { exportSpreadsheet, exportPdf } =
          await import("../utils/exportUtils");
        const datasets = {
          filteredSiswa,
          filteredHarian,
          filteredPerpus,
          filteredPengajuan,
          filteredIzinPiket,
          filteredPelanggaran,
          records: filteredPelanggaran,
          stafList,
        };
        const periodeInfo = {
          periodeMode,
          namaBulanTerpilih,
          selectedTahun,
        };

        if (format === "pdf") {
          await exportPdf(activeTab, datasets, periodeInfo);
        } else {
          await exportSpreadsheet(format, activeTab, datasets, periodeInfo);
        }
      } catch (err) {
        console.error("Gagal memuat modul ekspor:", err);
        setNotification({
          type: "error",
          message: "Gagal memuat modul ekspor data. Silakan coba lagi.",
        });
      }
    },
    [
      activeTab,
      filteredSiswa,
      filteredHarian,
      filteredPerpus,
      filteredPengajuan,
      filteredIzinPiket,
      filteredPelanggaran,
      stafList,
      periodeMode,
      namaBulanTerpilih,
      selectedTahun,
    ],
  );

  const handlePerpusTipeFilterChange = useCallback((val: PerpusTipeFilter) => {
    setPerpusTipeFilter(val);
  }, []);

  const stats = siswaPeriode.statistik || {};
  const periodeLabel =
    periodeMode === "bulan"
      ? `${namaBulanTerpilih} ${selectedTahun}`
      : `Tahun ${selectedTahun}`;

  return {
    user,
    isPiket,
    isAdmin,
    periodeMode,
    setPeriodeMode,
    selectedBulan,
    setSelectedBulan,
    selectedTahun,
    setSelectedTahun,
    tahunDropdownOptions,
    namaBulanTerpilih,
    periodeLabel,
    activeTab,
    activeCategory,
    handleTabChange,
    handleSelectCategory,
    loading,
    hasAnyTableData,
    showTableSkeleton,
    searchTerm,
    setSearchTerm,
    kelasFilter,
    setKelasFilter,
    statusIzinFilter,
    setStatusIzinFilter,
    perpusTipeFilter,
    handlePerpusTipeFilterChange,
    verifyingId,
    selectedSuratModal,
    setSelectedSuratModal,
    selectedSlipModal,
    setSelectedSlipModal,
    rejectModalItem,
    setRejectModalItem,
    rejectNote,
    setRejectNote,
    showSigModal,
    setShowSigModal,
    isSudinModalOpen,
    setIsSudinModalOpen,
    deletingIzin,
    setDeletingIzin,
    deleteLoading,
    notification,
    setNotification,
    stats,
    siswaPeriode,
    riwayatHarian,
    riwayatPerpus,
    pengajuanList,
    filteredSiswa,
    filteredHarian,
    filteredPerpus,
    perpusCounts,
    filteredPengajuan,
    filteredIzinPiket,
    pendingCount,
    uniqueKelas,
    displayLimit,
    setDisplayLimit,
    currentPage,
    setCurrentPage,
    totalItems,
    totalPages,
    safeCurrentPage,
    startIndex,
    endIndex,
    paginatedSiswa,
    paginatedHarian,
    paginatedPerpus,
    paginatedPengajuan,
    paginatedIzinPiket,
    fetchData,
    handleExport,
    handleVerifikasi,
    handleDeleteIzinPiket,
    executeDeleteIzinPiket,
    handleSaveSignature,
  };
}
