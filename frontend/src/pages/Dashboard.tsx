import React, { useState, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../services/api";
import { rekapService, izinService } from "../services";
import type { AksiVerifikasi } from "../services/izinService";
import ConfirmSheet from "../components/ui/ConfirmSheet";
import { Search, Filter, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import CustomDropdown from "../components/CustomDropdown";
import SignaturePadModal from "../components/SignaturePadModal";
import { useRealtimeSubscription } from "../services/realtimeService";

// Modular Subcomponents
import DashboardPeriodFilter from "../components/dashboard/DashboardPeriodFilter";
import DashboardKpiCards from "../components/dashboard/DashboardKpiCards";
import DashboardPagination from "../components/dashboard/DashboardPagination";
import RekapSiswaTab from "../components/dashboard/tabs/RekapSiswaTab";
import PresensiHarianTab from "../components/dashboard/tabs/PresensiHarianTab";
import PerpustakaanTab from "../components/dashboard/tabs/PerpustakaanTab";
import VerifikasiIzinTab from "../components/dashboard/tabs/VerifikasiIzinTab";
import IzinPiketTab from "../components/dashboard/tabs/IzinPiketTab";
import ManajemenPiketTab from "../components/dashboard/tabs/ManajemenPiketTab";
import BukuPelanggaranTab from "../components/dashboard/tabs/BukuPelanggaranTab";
import SuratLightboxModal from "../components/dashboard/modals/SuratLightBoxModal";
import RejectIzinModal from "../components/dashboard/modals/RejectIzinModal";
import SlipIzinPiketModal from "../components/piket/SlipIzinPiketModal";
import ModalExportLaporanSudin from "../components/admin/ModalExportLaporanSudin";
import { SkeletonTable } from "../components/common/Skeleton";

const BULAN_OPTIONS = [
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
];

const BULAN_DROPDOWN_OPTIONS = BULAN_OPTIONS.map((b) => ({
  value: b.value,
  label: `${b.label}`,
}));

const CURRENT_YEAR = new Date().getFullYear();
const DEFAULT_YEARS = Array.from({ length: 5 }, (_, i) => CURRENT_YEAR - i);

interface SiswaPeriodeData {
  statistik?: Record<string, any>;
  daftar?: any[];
}

export default function Dashboard(): React.JSX.Element {
  const { user, isPiket, isAdmin, saveSignature } = useAuth();
  const backTarget = isPiket
    ? "/portal-piket"
    : isAdmin
      ? "/portal-admin"
      : "/";
  const currentNow = new Date();
  const [periodeMode, setPeriodeMode] = useState<"bulan" | "tahun">("bulan");
  const [selectedBulan, setSelectedBulan] = useState(currentNow.getMonth() + 1);
  const [selectedTahun, setSelectedTahun] = useState(currentNow.getFullYear());
  const [availableYears, setAvailableYears] = useState<number[]>(DEFAULT_YEARS);
  const [isSudinModalOpen, setIsSudinModalOpen] = useState(false);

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

  const tahunDropdownOptions = useMemo(() => {
    return availableYears.map((t) => ({
      value: t,
      label: `${t}`,
    }));
  }, [availableYears]);

  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => {
    try {
      const urlTab = new URLSearchParams(window.location.search).get("tab");
      if (urlTab) return urlTab;
      const saved = localStorage.getItem("smkn21_auth_user");
      const parsed = saved ? JSON.parse(saved) : null;
      return parsed?.role === "piket" ? "verifikasi_izin" : "rekap_siswa";
    } catch {
      return "rekap_siswa";
    }
  });
  const [showSigModal, setShowSigModal] = useState(false);

  useEffect(() => {
    const urlTab = searchParams.get("tab");
    if (urlTab && urlTab !== activeTab) {
      setActiveTab(urlTab);
    }
  }, [searchParams, activeTab]);

  useEffect(() => {
    if (
      isPiket &&
      !searchParams.get("tab") &&
      (activeTab === "rekap_siswa" ||
        activeTab === "riwayat_perpus" ||
        activeTab === "manajemen_piket")
    ) {
      setActiveTab("verifikasi_izin");
    }
  }, [isPiket, activeTab, searchParams]);

  // Helper Kategori Tab Dashboard: "kehadiran" | "perizinan" | "manajemen"
  const activeCategory = useMemo(() => {
    if (
      ["rekap_siswa", "riwayat_harian", "riwayat_perpus"].includes(activeTab)
    ) {
      return "kehadiran";
    }
    if (["verifikasi_izin", "izin_piket"].includes(activeTab)) {
      return "perizinan";
    }
    if (["pelanggaran_siswa", "manajemen_piket"].includes(activeTab)) {
      return "manajemen";
    }
    return "kehadiran";
  }, [activeTab]);

  const handleSelectCategory = (
    cat: "kehadiran" | "perizinan" | "manajemen",
  ) => {
    setSearchTerm("");
    if (cat === "kehadiran") {
      setActiveTab(isPiket ? "riwayat_harian" : "rekap_siswa");
    } else if (cat === "perizinan") {
      setActiveTab("verifikasi_izin");
    } else if (cat === "manajemen") {
      setActiveTab("pelanggaran_siswa");
    }
  };

  const handleSaveSignature = async (dataUrl: string) => {
    if (user) {
      await saveSignature(dataUrl);
      setNotification({
        type: "success",
        message: "Tanda tangan Guru Piket berhasil diperbarui!",
      });
    }
  };

  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [kelasFilter, setKelasFilter] = useState("ALL");
  const [statusIzinFilter, setStatusIzinFilter] = useState("ALL"); // "ALL", "Menunggu", "Disetujui", "Ditolak"
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
  const [selectedSuratModal, setSelectedSuratModal] = useState<any | null>(
    null,
  );
  const [selectedSlipModal, setSelectedSlipModal] = useState<any | null>(null);
  const [rejectModalItem, setRejectModalItem] = useState<any | null>(null);
  const [rejectNote, setRejectNote] = useState("");

  // Paginasi & Slider batas data aktif
  const [displayLimit, setDisplayLimit] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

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

  const [notification, setNotification] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);

  // Auto-dismiss floating toast notification setelah 5 detik
  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(() => {
      setNotification(null);
    }, 5000);
    return () => clearTimeout(timer);
  }, [notification]);

  // Request ID race guard & state konfirmasi hapus izin piket
  const reqIdRef = useRef(0);
  const abortCtrlRef = useRef<AbortController | null>(null);
  const [deletingIzin, setDeletingIzin] = useState<{
    id: number;
    nama: string;
  } | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Reset pagination saat ganti filter/tab
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchTerm, kelasFilter, statusIzinFilter, displayLimit]);

  const fetchData = async (isManual = false) => {
    if (abortCtrlRef.current) {
      abortCtrlRef.current.abort();
    }
    const abortCtrl = new AbortController();
    abortCtrlRef.current = abortCtrl;
    const signal = abortCtrl.signal;

    const currentReqId = ++reqIdRef.current;
    setLoading(true);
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
        api.get("/staf", { signal }),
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
          message: "Data rekapitulasi & riwayat kehadiran berhasil diperbarui!",
        });
      }
    } catch (err) {
      if (currentReqId !== reqIdRef.current || abortCtrl.signal.aborted) return;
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
        setLoading(false);
      }
    }
  };

  const handleDeleteIzinPiket = (id: number, nama: string) => {
    setDeletingIzin({ id, nama });
  };

  const executeDeleteIzinPiket = async () => {
    if (!deletingIzin) return;
    setDeleteLoading(true);
    try {
      await izinService.deleteIzinPiket(deletingIzin.id);
      setNotification({
        type: "success",
        message: `Surat izin untuk ${deletingIzin.nama} berhasil dihapus dari sistem.`,
      });
      setDeletingIzin(null);
      fetchData();
    } catch (err: any) {
      setNotification({
        type: "error",
        message:
          err.response?.data?.message || "Gagal menghapus surat izin piket.",
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleVerifikasi = async (
    id: number,
    aksi: AksiVerifikasi,
    catatan = "",
  ) => {
    setVerifyingId(id);
    const prevPengajuan = pengajuanList;
    // Optimistic update status pengajuan langsung di UI
    setPengajuanList((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status_pengajuan: aksi === "Disetujui" ? "Disetujui" : "Ditolak",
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
        fetchData();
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
  };

  useEffect(() => {
    fetchData();
    return () => {
      if (abortCtrlRef.current) {
        abortCtrlRef.current.abort();
      }
    };
  }, [periodeMode, selectedBulan, selectedTahun]);

  // Sinkronisasi data realtime otomatis lintas tab & perangkat dashboard
  useRealtimeSubscription(
    ["presensi", "izin", "pelanggaran", "piket", "siswa", "libur", "pjj"],
    () => {
      fetchData(false);
    },
  );

  // Filtered Rekap Siswa
  const filteredSiswa = useMemo(() => {
    return (siswaPeriode.daftar || []).filter((item: any) => {
      const matchSearch =
        item.nama?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.nis?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.kelas?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchKelas = kelasFilter === "ALL" || item.kelas === kelasFilter;
      return matchSearch && matchKelas;
    });
  }, [siswaPeriode.daftar, searchTerm, kelasFilter]);

  // Filtered Riwayat Harian
  const filteredHarian = useMemo(() => {
    return riwayatHarian.filter((item: any) => {
      const matchSearch =
        item.nama?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.kelas?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchKelas = kelasFilter === "ALL" || item.kelas === kelasFilter;
      return matchSearch && matchKelas;
    });
  }, [riwayatHarian, searchTerm, kelasFilter]);

  // Filtered Riwayat Perpus
  const filteredPerpus = useMemo(() => {
    return riwayatPerpus.filter((item: any) => {
      const matchSearch =
        item.nama?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.kelas?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.keperluan?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchKelas = kelasFilter === "ALL" || item.kelas === kelasFilter;
      return matchSearch && matchKelas;
    });
  }, [riwayatPerpus, searchTerm, kelasFilter]);

  // Filtered Pengajuan Izin
  const filteredPengajuan = useMemo(() => {
    return pengajuanList.filter((item: any) => {
      if (item.tanggal_mulai) {
        const [y, m] = item.tanggal_mulai.split("-").map(Number);
        if (selectedTahun && y !== Number(selectedTahun)) return false;
        if (
          periodeMode === "bulan" &&
          selectedBulan &&
          m !== Number(selectedBulan)
        )
          return false;
      }
      const matchSearch =
        item.nama?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.nis?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.alasan?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.kelas?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchKelas = kelasFilter === "ALL" || item.kelas === kelasFilter;
      const matchStatus =
        statusIzinFilter === "ALL" ||
        item.status_pengajuan === statusIzinFilter;
      return matchSearch && matchKelas && matchStatus;
    });
  }, [
    pengajuanList,
    searchTerm,
    kelasFilter,
    statusIzinFilter,
    periodeMode,
    selectedBulan,
    selectedTahun,
  ]);

  // Filtered Izin Meja Piket
  const filteredIzinPiket = useMemo(() => {
    return izinPiketList.filter((item: any) => {
      // Filter periode jika mode bulan/tahun dipilih
      if (item.tanggal) {
        const [y, m] = item.tanggal.split("-").map(Number);
        if (selectedTahun && y !== Number(selectedTahun)) return false;
        if (
          periodeMode === "bulan" &&
          selectedBulan &&
          m !== Number(selectedBulan)
        )
          return false;
      }
      const matchSearch =
        item.nama?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.nis?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.alasan?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.kelas?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.petugas_piket?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.tipe?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchKelas = kelasFilter === "ALL" || item.kelas === kelasFilter;
      return matchSearch && matchKelas;
    });
  }, [
    izinPiketList,
    searchTerm,
    kelasFilter,
    periodeMode,
    selectedBulan,
    selectedTahun,
  ]);

  // Filtered Buku Pelanggaran Siswa
  const filteredPelanggaran = useMemo(() => {
    return pelanggaranList.filter((item: any) => {
      if (item.tanggal_waktu) {
        const [datePart] = item.tanggal_waktu.split(" ");
        const [y, m] = datePart.split("-").map(Number);
        if (selectedTahun && y !== Number(selectedTahun)) return false;
        if (
          periodeMode === "bulan" &&
          selectedBulan &&
          m !== Number(selectedBulan)
        )
          return false;
      }
      const matchSearch =
        item.nama_siswa?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.nis?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.jenis_pelanggaran
          ?.toLowerCase()
          .includes(searchTerm.toLowerCase()) ||
        item.kelas?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.nama_penanggung_jawab
          ?.toLowerCase()
          .includes(searchTerm.toLowerCase());
      const matchKelas = kelasFilter === "ALL" || item.kelas === kelasFilter;
      return matchSearch && matchKelas;
    });
  }, [
    pelanggaranList,
    searchTerm,
    kelasFilter,
    periodeMode,
    selectedBulan,
    selectedTahun,
  ]);

  const pendingCount = useMemo(() => {
    return pengajuanList.filter((p: any) => p.status_pengajuan === "Menunggu")
      .length;
  }, [pengajuanList]);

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

  // Potongan data yang ditampilkan sesuai slider limit & halaman aktif
  const paginatedSiswa = useMemo(() => {
    if (activeTab !== "rekap_siswa") return [];
    return filteredSiswa.slice(startIndex, endIndex);
  }, [activeTab, filteredSiswa, startIndex, endIndex]);

  const paginatedHarian = useMemo(() => {
    if (activeTab !== "riwayat_harian") return [];
    return filteredHarian.slice(startIndex, endIndex);
  }, [activeTab, filteredHarian, startIndex, endIndex]);

  const paginatedPerpus = useMemo(() => {
    if (activeTab !== "riwayat_perpus") return [];
    return filteredPerpus.slice(startIndex, endIndex);
  }, [activeTab, filteredPerpus, startIndex, endIndex]);

  const paginatedPengajuan = useMemo(() => {
    if (activeTab !== "verifikasi_izin") return [];
    return filteredPengajuan.slice(startIndex, endIndex);
  }, [activeTab, filteredPengajuan, startIndex, endIndex]);

  const paginatedIzinPiket = useMemo(() => {
    if (activeTab !== "izin_piket") return [];
    return filteredIzinPiket.slice(startIndex, endIndex);
  }, [activeTab, filteredIzinPiket, startIndex, endIndex]);

  // Ekspor Data Laporan (PDF .pdf, Excel .xlsx, Excel .xls, CSV .csv) Sesuai Periode Aktif
  const handleExport = async (format = "xlsx") => {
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
  };

  const stats = siswaPeriode.statistik || {};

  const categories = [
    { key: "kehadiran", label: "Presensi & kehadiran", short: "Presensi" },
    { key: "perizinan", label: "Perizinan siswa", short: "Perizinan" },
    { key: "manajemen", label: "Tata tertib & staf", short: "Tata tertib" },
  ] as const;

  const subTabCls = (active: boolean) =>
    `inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 py-1.5 text-sm transition-colors cursor-pointer ${
      active
        ? "bg-slate-100 font-medium text-slate-900"
        : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
    }`;

  const subTab = (
    tab: string,
    label: string,
    count?: React.ReactNode,
    shortLabel?: string,
  ) => (
    <button
      key={tab}
      type="button"
      aria-current={activeTab === tab ? "page" : undefined}
      onClick={() => {
        setActiveTab(tab);
        setSearchTerm("");
      }}
      className={subTabCls(activeTab === tab)}
    >
      <span className="hidden sm:inline">{label}</span>
      <span className="sm:hidden">{shortLabel || label}</span>
      {count !== undefined && (
        <span className="text-xs tabular-nums text-slate-400">{count}</span>
      )}
    </button>
  );

  const toastDot =
    notification?.type === "success"
      ? "bg-emerald-400"
      : notification?.type === "info"
        ? "bg-blue-400"
        : "bg-rose-400";

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl space-y-4 sm:space-y-5 px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
      {/* 1. Judul & filter periode */}
      <DashboardPeriodFilter
        periodeMode={periodeMode}
        setPeriodeMode={setPeriodeMode}
        selectedBulan={selectedBulan}
        setSelectedBulan={setSelectedBulan}
        selectedTahun={selectedTahun}
        setSelectedTahun={setSelectedTahun}
        bulanDropdownOptions={BULAN_DROPDOWN_OPTIONS}
        tahunDropdownOptions={tahunDropdownOptions}
        namaBulanTerpilih={namaBulanTerpilih}
        loading={loading}
        onRefresh={fetchData}
        onExport={handleExport}
        onOpenSudin={() => setIsSudinModalOpen(true)}
        isPiket={isPiket}
        isAdmin={isAdmin}
        backTarget={backTarget}
      />

      {/* 2. Ringkasan KPI */}
      <DashboardKpiCards stats={stats} isPiket={isPiket} />

      {/* 3. Kategori utama */}
      <div className="relative w-full min-w-0 max-w-full">
        <nav
          aria-label="Kategori dashboard"
          className="flex w-full min-w-0 max-w-full gap-4 sm:gap-6 overflow-x-auto border-b border-slate-200 no-scrollbar scroll-touch touch-pan-x"
        >
          {categories.map((c) => {
            const active = activeCategory === c.key;
            return (
              <button
                key={c.key}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => handleSelectCategory(c.key)}
                className={`-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 pb-3 text-sm transition-colors cursor-pointer ${
                  active
                    ? "border-slate-900 font-medium text-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <span className="hidden sm:inline">{c.label}</span>
                <span className="sm:hidden">{c.short}</span>
                {c.key === "perizinan" && pendingCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs tabular-nums text-rose-600">
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* 4. Konten utama */}
      <div
        id="dashboard-table-top"
        className="w-full min-w-0 max-w-full overflow-hidden rounded-lg border border-slate-200 bg-white"
      >
        {/* Sub-tab */}
        <div className="flex w-full min-w-0 max-w-full items-center gap-1.5 overflow-x-auto border-b border-slate-200 px-3 py-2 no-scrollbar scroll-touch touch-pan-x sm:px-4">
          {activeCategory === "kehadiran" && (
            <>
              {!isPiket &&
                subTab(
                  "rekap_siswa",
                  "Rekap kehadiran siswa",
                  filteredSiswa.length,
                  "Rekap siswa",
                )}
              {subTab(
                "riwayat_harian",
                "Log presensi harian",
                riwayatHarian.length,
                "Log harian",
              )}
              {!isPiket &&
                subTab(
                  "riwayat_perpus",
                  "Log kunjungan perpustakaan",
                  riwayatPerpus.length,
                  "Perpustakaan",
                )}
            </>
          )}

          {activeCategory === "perizinan" && (
            <>
              {subTab(
                "verifikasi_izin",
                "Verifikasi izin & sakit",
                pendingCount > 0 ? (
                  <span className="inline-flex items-center gap-1 text-rose-600">
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                    {pendingCount} baru
                  </span>
                ) : (
                  pengajuanList.length
                ),
                "Verifikasi izin",
              )}
              {subTab(
                "izin_piket",
                "Izin meja piket",
                filteredIzinPiket.length,
                "Izin piket",
              )}
            </>
          )}

          {activeCategory === "manajemen" && (
            <>
              {subTab(
                "pelanggaran_siswa",
                "Buku catatan pelanggaran",
                undefined,
                "Pelanggaran",
              )}
              {isAdmin &&
                subTab(
                  "manajemen_piket",
                  "Kelola guru piket",
                  undefined,
                  "Kelola piket",
                )}
            </>
          )}
        </div>

        {/* Tab: Buku Catatan Pelanggaran */}
        {activeTab === "pelanggaran_siswa" && (
          <div className="min-h-[500px] p-3 sm:p-4">
            <BukuPelanggaranTab
              selectedBulan={selectedBulan}
              selectedTahun={selectedTahun}
              periodeMode={periodeMode}
              namaBulanTerpilih={namaBulanTerpilih}
            />
          </div>
        )}

        {/* Tab: Manajemen Guru Piket (khusus admin) */}
        {isAdmin && activeTab === "manajemen_piket" && (
          <div className="min-h-[500px] p-3 sm:p-4">
            <ManajemenPiketTab />
          </div>
        )}

        {/* Tab presensi & perizinan */}
        <div
          className={
            !["pelanggaran_siswa", "manajemen_piket"].includes(activeTab)
              ? "flex min-h-[500px] w-full min-w-0 max-w-full flex-col"
              : "hidden"
          }
        >
          {/* Pencarian & filter */}
          <div className="flex w-full min-w-0 max-w-full flex-col items-stretch justify-between gap-2.5 border-b border-slate-200 p-3 sm:flex-row sm:items-center sm:gap-3 sm:px-4">
            <div className="relative w-full flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Cari nama, NIS, alasan, atau kelas…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="min-h-10 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden"
              />
            </div>

            <div
              className={`grid ${
                activeTab === "verifikasi_izin" ? "grid-cols-2" : "grid-cols-1"
              } w-full gap-2 sm:flex sm:w-auto sm:items-center`}
            >
              {activeTab === "verifikasi_izin" && (
                <CustomDropdown
                  value={statusIzinFilter}
                  onChange={setStatusIzinFilter}
                  options={[
                    { value: "ALL", label: "Semua Status" },
                    { value: "Menunggu", label: "Menunggu" },
                    { value: "Disetujui", label: "Disetujui" },
                    { value: "Ditolak", label: "Ditolak" },
                  ]}
                  icon={<Filter className="h-3.5 w-3.5 text-slate-400" />}
                  className="w-full sm:w-auto sm:min-w-[130px]"
                  align="right"
                />
              )}

              <CustomDropdown
                value={kelasFilter}
                onChange={setKelasFilter}
                options={[
                  { value: "ALL", label: "Semua Kelas" },
                  ...uniqueKelas.map((k) => ({ value: k, label: k })),
                ]}
                icon={<Filter className="h-3.5 w-3.5 text-slate-400" />}
                className="w-full sm:w-auto sm:min-w-[120px]"
                align="right"
              />
            </div>
          </div>

          {/* Batas data & navigasi halaman (atas) */}
          <DashboardPagination
            displayLimit={displayLimit}
            setDisplayLimit={setDisplayLimit}
            currentPage={currentPage}
            setCurrentPage={setCurrentPage}
            totalItems={totalItems}
            totalPages={totalPages}
            safeCurrentPage={safeCurrentPage}
            startIndex={startIndex}
            endIndex={endIndex}
          />

          <div className="flex w-full min-w-0 max-w-full flex-1 flex-col">
            {loading ? (
              <div className="min-h-[400px] overflow-hidden">
                <SkeletonTable rows={7} cols={6} />
              </div>
            ) : (
              <>
                {activeTab === "rekap_siswa" && (
                  <RekapSiswaTab
                    filteredSiswa={filteredSiswa}
                    paginatedSiswa={paginatedSiswa}
                    startIndex={startIndex}
                    endIndex={endIndex}
                  />
                )}

                {activeTab === "riwayat_harian" && (
                  <PresensiHarianTab
                    filteredHarian={filteredHarian}
                    paginatedHarian={paginatedHarian}
                    periodeMode={periodeMode}
                    namaBulanTerpilih={namaBulanTerpilih}
                    selectedTahun={selectedTahun}
                    startIndex={startIndex}
                    endIndex={endIndex}
                  />
                )}

                {activeTab === "riwayat_perpus" && (
                  <PerpustakaanTab
                    filteredPerpus={filteredPerpus}
                    paginatedPerpus={paginatedPerpus}
                    periodeMode={periodeMode}
                    namaBulanTerpilih={namaBulanTerpilih}
                    selectedTahun={selectedTahun}
                    startIndex={startIndex}
                    endIndex={endIndex}
                  />
                )}

                {activeTab === "verifikasi_izin" && (
                  <VerifikasiIzinTab
                    filteredPengajuan={filteredPengajuan}
                    paginatedPengajuan={paginatedPengajuan}
                    statusIzinFilter={statusIzinFilter}
                    verifyingId={verifyingId}
                    onVerifikasi={handleVerifikasi}
                    onOpenRejectModal={(item) => setRejectModalItem(item)}
                    onOpenSuratModal={(item) => setSelectedSuratModal(item)}
                    startIndex={startIndex}
                    endIndex={endIndex}
                  />
                )}

                {activeTab === "izin_piket" && (
                  <IzinPiketTab
                    filteredIzinPiket={filteredIzinPiket}
                    paginatedIzinPiket={paginatedIzinPiket}
                    onOpenSlipModal={(item) => setSelectedSlipModal(item)}
                    onDeleteIzin={isAdmin ? handleDeleteIzinPiket : undefined}
                    startIndex={startIndex}
                    endIndex={endIndex}
                  />
                )}
              </>
            )}
          </div>

          {/* Navigasi halaman (bawah) */}
          <DashboardPagination
            displayLimit={displayLimit}
            setDisplayLimit={setDisplayLimit}
            currentPage={currentPage}
            setCurrentPage={setCurrentPage}
            totalItems={totalItems}
            totalPages={totalPages}
            safeCurrentPage={safeCurrentPage}
            startIndex={startIndex}
            endIndex={endIndex}
            variant="footer"
            scrollTargetId="dashboard-table-top"
          />
        </div>
      </div>

      {/* Lightbox foto surat bukti */}
      <SuratLightboxModal
        item={selectedSuratModal}
        onClose={() => setSelectedSuratModal(null)}
      />

      {/* Penolakan dengan catatan guru */}
      <RejectIzinModal
        item={rejectModalItem}
        rejectNote={rejectNote}
        setRejectNote={setRejectNote}
        verifyingId={verifyingId}
        onConfirmReject={(id, note) => handleVerifikasi(id, "Ditolak", note)}
        onClose={() => {
          setRejectModalItem(null);
          setRejectNote("");
        }}
      />

      {/* E-Slip izin meja piket */}
      <SlipIzinPiketModal
        isOpen={Boolean(selectedSlipModal)}
        slipData={selectedSlipModal}
        onClose={() => setSelectedSlipModal(null)}
      />

      {/* Konfirmasi hapus izin piket */}
      <ConfirmSheet
        isOpen={!!deletingIzin}
        onClose={() => setDeletingIzin(null)}
        onConfirm={executeDeleteIzinPiket}
        loading={deleteLoading}
        title="Hapus Surat Izin Piket?"
        subtitle="Tindakan ini tidak dapat dibatalkan"
        confirmLabel="Ya, Hapus Surat"
        cancelLabel="Batal"
        danger
      >
        <p>
          Apakah Anda yakin ingin menghapus surat izin untuk{" "}
          <strong className="text-slate-900">{deletingIzin?.nama}</strong>?
          Catatan surat izin ini akan dihapus secara permanen dari server.
        </p>
      </ConfirmSheet>

      {/* Tanda tangan guru piket */}
      <SignaturePadModal
        isOpen={showSigModal}
        onClose={() => setShowSigModal(false)}
        onSave={handleSaveSignature}
        initialSignature={user?.tanda_tangan}
        title="Tanda Tangan Digital Guru Piket"
        signerName={user?.nama || "Guru Piket"}
      />

      {/* Ekspor laporan bulanan format Sudin */}
      <ModalExportLaporanSudin
        isOpen={isSudinModalOpen}
        onClose={() => setIsSudinModalOpen(false)}
      />

      {/* Toast */}
      {notification && (
        <div className="pointer-events-auto fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-50 w-[calc(100vw-2rem)] max-w-sm animate-in fade-in slide-in-from-bottom-5 duration-200 sm:right-6 sm:w-auto sm:max-w-md lg:bottom-6">
          <div
            role={notification.type === "error" ? "alert" : "status"}
            className="flex items-start gap-3 rounded-lg bg-slate-900 py-3 pl-4 pr-3 text-white shadow-lg"
          >
            <span
              aria-hidden
              className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${toastDot}`}
            />
            <p className="min-w-0 flex-1 break-words text-sm leading-relaxed">
              {notification.message}
            </p>
            <button
              type="button"
              onClick={() => setNotification(null)}
              className="rounded-md p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
              title="Tutup notifikasi"
              aria-label="Tutup notifikasi"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
