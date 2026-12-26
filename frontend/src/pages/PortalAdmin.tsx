import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, Calendar, Download } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useNavigationHistory } from "../context/NavigationHistoryContext";
import api from "../services/api";
import ProfileModal from "../components/ProfileModal";
import LogoutConfirm from "../components/common/LogoutConfirm";
import ToastNotification, {
  ToastNotificationProps,
} from "../components/common/ToastNotification";
import ModalPengaturanPJJ from "../components/pjj/ModalPengaturanPJJ";
import ModalKalenderLibur from "../components/libur/ModalKalenderLibur";
import ModalTahunAjaran from "../components/admin/ModalTahunAjaran";
import ModalDisasterRecovery from "../components/admin/ModalDisasterRecovery";
import ModalHousekeepingStorage from "../components/admin/ModalHousekeepingStorage";
import ModalExportLaporanSudin from "../components/admin/ModalExportLaporanSudin";
import ModalKelolaKelas from "../components/admin/ModalKelolaKelas";
import AdminSidebar, {
  AdminWorkspaceView,
  buildAdminNavItems,
} from "../components/admin/AdminSidebar";
import AdminTopHeader from "../components/admin/AdminTopHeader";
import AdminKpiCards from "../components/admin/AdminKpiCards";
import AdminDashboardTables, {
  PerTingkatItem,
  RecentPresensiItem,
} from "../components/admin/AdminDashboardTables";
import AdminQuickControls, {
  HealthSummaryInfo,
} from "../components/admin/AdminQuickControls";
import { liburService } from "../services/liburService";
import { useRealtimeSubscription } from "../services/realtimeService";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { useDelayedLoading } from "../hooks/useDelayedLoading";
import { getPageCache, setPageCache } from "../utils/pageCache";
import { HolidayStatusResponse } from "../types/libur";
import {
  getStoredIdleTimeout,
  IdleTimeoutOption,
  IDLE_TIMEOUT_CHANGE_EVENT,
} from "../utils/idleTimeout";
import studentHeroSkyImg from "../assets/student-hero-sky.webp";
import { HomeDuotoneIcon, GradCapBadgeIcon } from "../components/ui/ThemeIcons";

interface JadwalInfo {
  jam_mulai_masuk: string;
  jam_batas_masuk: string;
  tahun_ajaran: string;
  semester: string;
  mode_darurat_jaringan: boolean;
  toleransi_darurat_menit: number;
}

interface SummaryData {
  total_siswa: number;
  siswa_aktif: number;
  siswa_alumni: number;
  siswa_biometrik: number;
  persentase_biometrik: number;
  total_hadir_today: number;
  tepat_waktu: number;
  terlambat: number;
  sakit: number;
  izin: number;
  alpa?: number;
  belum_absen?: number;
  persentase_kehadiran: number;
  izin_menunggu: number;
  pelanggaran_bulan_ini: number;
  per_tingkat?: PerTingkatItem[];
  jadwal?: JadwalInfo;
  recent_presensi: RecentPresensiItem[];
}

const SIDEBAR_STORAGE_KEY = "smkn21_admin_sidebar_collapsed";

const VALID_WORKSPACE_VIEWS = new Set<AdminWorkspaceView>([
  "ringkasan",
  "laporan",
  "kalender",
  "pjj",
  "jadwal",
  "kelas",
  "backup",
  "storage",
]);

const WORKSPACE_META: Record<
  Exclude<AdminWorkspaceView, "ringkasan">,
  { title: string; subtitle: string }
> = {
  laporan: {
    title: "Laporan Bulanan Sudin",
    subtitle:
      "Rekapitulasi kehadiran peserta didik per kelas, siap diunduh dalam format Excel atau PDF",
  },
  kalender: {
    title: "Kalender Akademik & Hari Libur",
    subtitle:
      "Kelola libur semester, tanggal merah, surat edaran, dan agenda masuk khusus sekolah",
  },
  pjj: {
    title: "Pengaturan Mode Daring (PJJ)",
    subtitle:
      "Atur pembelajaran jarak jauh (daring) berdasarkan tingkat, jurusan, dan rombel kelas",
  },
  jadwal: {
    title: "Tahun Ajaran & Jam Presensi",
    subtitle:
      "Atur periode tahun ajaran, semester aktif, dan batas jam tepat waktu presensi",
  },
  kelas: {
    title: "Kelola Kelas & Jurusan",
    subtitle:
      "Tambah rombel atau jurusan baru, ubah nama kelas, atau hapus kelas secara aman",
  },
  backup: {
    title: "Cadangan Basis Data",
    subtitle:
      "Buat dan unduh salinan cadangan basis data untuk pemulihan bencana",
  },
  storage: {
    title: "Penyimpanan & Pembersihan",
    subtitle:
      "Pantau kapasitas penyimpanan dan bersihkan log audit yang telah melewati masa simpan",
  },
};

export default function PortalAdmin(): React.JSX.Element {
  const { user } = useAuth();
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const [searchParams, setSearchParams] = useSearchParams();
  const { goBack, getPreviousUrl } = useNavigationHistory();

  // Sidebar state (desktop collapse persisted)
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // abaikan
      }
      return next;
    });
  };

  const adminCacheKey = user?.id ? `portal_admin:${user.id}` : "";
  const initialAdminCache = adminCacheKey
    ? getPageCache<{
        summaryData: SummaryData;
        pengajuanList: any[];
        pjjActiveInfo: any;
        liburStatusToday: HolidayStatusResponse | null;
        healthInfo: HealthSummaryInfo | null;
      }>(adminCacheKey)
    : null;

  const [loading, setLoading] = useState<boolean>(!initialAdminCache);
  const [hasLoadedOnce, setHasLoadedOnce] = useState<boolean>(
    Boolean(initialAdminCache),
  );
  const [summaryData, setSummaryData] = useState<SummaryData>(
    initialAdminCache?.summaryData ?? {
      total_siswa: 0,
      siswa_aktif: 0,
      siswa_alumni: 0,
      siswa_biometrik: 0,
      persentase_biometrik: 0,
      total_hadir_today: 0,
      tepat_waktu: 0,
      terlambat: 0,
      sakit: 0,
      izin: 0,
      alpa: 0,
      belum_absen: 0,
      persentase_kehadiran: 0,
      izin_menunggu: 0,
      pelanggaran_bulan_ini: 0,
      per_tingkat: [],
      recent_presensi: [],
    },
  );

  const [healthInfo, setHealthInfo] = useState<HealthSummaryInfo | null>(
    initialAdminCache?.healthInfo ?? null,
  );
  const [feedFilter, setFeedFilter] = useState<"semua" | "terlambat">("semua");
  const [pengajuanList, setPengajuanList] = useState<any[]>(
    initialAdminCache?.pengajuanList ?? [],
  );
  const showAdminSkeleton = useDelayedLoading(loading, hasLoadedOnce);

  // View workspace aktif disinkronkan ke URL (?view=...) agar tombol Back browser & Kembali selalu akurat
  const rawView = searchParams.get("view") as AdminWorkspaceView | null;
  const activeView: AdminWorkspaceView =
    rawView && VALID_WORKSPACE_VIEWS.has(rawView) ? rawView : "ringkasan";

  const openWorkspaceView = useCallback(
    (view: AdminWorkspaceView) => {
      if (view === activeView) return;
      if (view === "ringkasan") {
        if (getPreviousUrl() === "/portal-admin") {
          goBack("/portal-admin");
        } else {
          setSearchParams({}, { replace: true });
        }
      } else {
        setSearchParams({ view });
      }
      if (isDesktop) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [activeView, getPreviousUrl, goBack, isDesktop, setSearchParams],
  );

  // Modal States (profil & konfirmasi keluar)
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [profileModalTab, setProfileModalTab] = useState<string>("profil");
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState<boolean>(false);
  const [pjjActiveInfo, setPjjActiveInfo] = useState<any>(
    initialAdminCache?.pjjActiveInfo ?? null,
  );
  const [liburModalTab, setLiburModalTab] = useState<string>("daftar");
  const [liburStatusToday, setLiburStatusToday] =
    useState<HolidayStatusResponse | null>(
      initialAdminCache?.liburStatusToday ?? null,
    );
  const [notification, setNotification] =
    useState<ToastNotificationProps["notification"]>(null);

  // Pengaturan Waktu Idle Layar
  const [idleTimeoutMinutes, setIdleTimeoutMinutes] =
    useState<IdleTimeoutOption>(() => getStoredIdleTimeout());

  useEffect(() => {
    const handleSync = (e: Event) => {
      const custom = e as CustomEvent<IdleTimeoutOption>;
      if (custom.detail !== undefined) {
        setIdleTimeoutMinutes(custom.detail);
      } else {
        setIdleTimeoutMinutes(getStoredIdleTimeout());
      }
    };
    window.addEventListener(IDLE_TIMEOUT_CHANGE_EVENT, handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      window.removeEventListener(IDLE_TIMEOUT_CHANGE_EVENT, handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, []);

  // Live Clock (WIB)
  const [currentTimeStr, setCurrentTimeStr] = useState<string>("");

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTimeStr(
        now.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }) + " WIB",
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const todayIndoStr = useMemo(
    () =>
      new Date().toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
    [],
  );

  // Fetch data operasional, notifikasi, PJJ, hari libur & kesehatan sistem
  const fetchSummary = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [resSummary, resNotif, resPjj, resLibur, resHealth] =
          await Promise.allSettled([
            api.get("/rekap/admin_summary"),
            api.get("/piket/notifikasi"),
            api.get("/pjj/status"),
            liburService.getStatusToday(),
            api.get("/health"),
          ]);

        let nextSummary = summaryData;
        let nextNotif = pengajuanList;
        let nextPjj = pjjActiveInfo;
        let nextLibur = liburStatusToday;
        let nextHealth = healthInfo;

        if (
          resSummary.status === "fulfilled" &&
          resSummary.value.data?.success &&
          resSummary.value.data.data
        ) {
          nextSummary = resSummary.value.data.data;
          setSummaryData(nextSummary);
        }
        if (
          resNotif.status === "fulfilled" &&
          resNotif.value.data?.success &&
          Array.isArray(resNotif.value.data.notifikasi)
        ) {
          nextNotif = resNotif.value.data.notifikasi;
          setPengajuanList(nextNotif);
        }
        if (
          resPjj.status === "fulfilled" &&
          resPjj.value.data?.success &&
          resPjj.value.data.data
        ) {
          nextPjj = resPjj.value.data.data;
          setPjjActiveInfo(nextPjj);
        }
        if (resLibur.status === "fulfilled" && resLibur.value?.success) {
          nextLibur = resLibur.value as HolidayStatusResponse;
          setLiburStatusToday(nextLibur);
        }
        if (resHealth.status === "fulfilled" && resHealth.value.data?.checks) {
          const h = resHealth.value.data;
          const checkedAt = new Date().toLocaleString("id-ID", {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          });
          nextHealth = {
            status: h.status || "healthy",
            dbStatus: h.checks?.database?.status || "unknown",
            dbLatencyMs:
              typeof h.checks?.database?.latency_ms === "number"
                ? Math.round(h.checks.database.latency_ms)
                : null,
            aiStatus: h.checks?.biometric_ai?.status || "unknown",
            checkedAt,
          };
          setHealthInfo(nextHealth);
        }

        setHasLoadedOnce(true);
        if (adminCacheKey) {
          setPageCache(adminCacheKey, {
            summaryData: nextSummary,
            pengajuanList: nextNotif,
            pjjActiveInfo: nextPjj,
            liburStatusToday: nextLibur,
            healthInfo: nextHealth,
          });
        }
      } catch (err) {
        console.error("Gagal memuat ringkasan admin:", err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [adminCacheKey],
  );

  useEffect(() => {
    fetchSummary(Boolean(initialAdminCache));
  }, [fetchSummary]);

  // Sinkronisasi realtime lintas tab & perangkat admin
  useRealtimeSubscription(
    [
      "presensi",
      "izin",
      "pelanggaran",
      "piket",
      "siswa",
      "libur",
      "pjj",
      "kelas",
      "pkl",
    ],
    () => {
      fetchSummary(true);
    },
  );

  const openProfile = (tab: "profil" | "keamanan" = "profil") => {
    setProfileModalTab(tab);
    setIsProfileModalOpen(true);
  };

  // Status operasional hari ini
  const liburBadge = liburStatusToday
    ? liburStatusToday.is_holiday
      ? {
          dot: "bg-rose-500",
          label: liburStatusToday.holiday_event?.nama
            ? `Libur: ${liburStatusToday.holiday_event.nama}`
            : "Sekolah libur",
        }
      : liburStatusToday.is_special_school_day
        ? {
            dot: "bg-amber-500",
            label: `Masuk khusus: ${liburStatusToday.holiday_event?.nama || "Kegiatan"}`,
          }
        : liburStatusToday.is_weekend
          ? { dot: "bg-slate-400", label: "Akhir pekan" }
          : { dot: "bg-emerald-500", label: "Hari efektif" }
    : null;

  const belumAbsen =
    summaryData.belum_absen !== undefined
      ? summaryData.belum_absen
      : Math.max(
          0,
          summaryData.siswa_aktif -
            (summaryData.total_hadir_today +
              summaryData.sakit +
              summaryData.izin +
              (summaryData.alpa || 0)),
        );

  const perTingkat = summaryData.per_tingkat || [];
  const totalRombel = perTingkat.reduce((acc, g) => acc + (g.rombel || 0), 0);

  const filteredFeed = useMemo(() => {
    const list = summaryData.recent_presensi || [];
    if (feedFilter === "terlambat") {
      return list.filter((item) => item.status?.includes("Terlambat"));
    }
    return list;
  }, [summaryData.recent_presensi, feedFilter]);

  const jadwal = summaryData.jadwal;
  const tahunAjaranLabel = jadwal?.tahun_ajaran || "2026/2027";
  const semesterLabel = jadwal?.semester || "Ganjil";
  const jadwalText = jadwal
    ? `${jadwal.jam_mulai_masuk}–${jadwal.jam_batas_masuk} WIB · ${jadwal.semester}${
        jadwal.mode_darurat_jaringan
          ? ` (+${jadwal.toleransi_darurat_menit}m darurat)`
          : ""
      }`
    : "05:00–06:30 WIB · Ganjil";

  // Daftar menu navigasi terpadu (digunakan oleh Sidebar & Command Search)
  const navItems = useMemo(
    () =>
      buildAdminNavItems({
        activeView,
        onRingkasan: () => openWorkspaceView("ringkasan"),
        onLaporan: () => openWorkspaceView("laporan"),
        onKalender: () => {
          setLiburModalTab("daftar");
          openWorkspaceView("kalender");
        },
        onPjj: () => openWorkspaceView("pjj"),
        onTahunAjaran: () => openWorkspaceView("jadwal"),
        onKelolaKelas: () => openWorkspaceView("kelas"),
        onBackup: () => openWorkspaceView("backup"),
        onHousekeeping: () => openWorkspaceView("storage"),
        isHolidayToday: Boolean(liburStatusToday?.is_holiday),
        isPjjActiveToday: Boolean(pjjActiveInfo?.is_active_today),
      }),
    [
      activeView,
      openWorkspaceView,
      liburStatusToday?.is_holiday,
      pjjActiveInfo?.is_active_today,
    ],
  );

  const showInlineModule = isDesktop && activeView !== "ringkasan";

  const renderWorkspaceModule = (embedded: boolean) => {
    switch (activeView) {
      case "laporan":
        return (
          <ModalExportLaporanSudin
            embedded={embedded}
            isOpen={true}
            onClose={() => openWorkspaceView("ringkasan")}
          />
        );
      case "kalender":
        return (
          <ModalKalenderLibur
            embedded={embedded}
            isOpen={true}
            onClose={() => openWorkspaceView("ringkasan")}
            onRefreshStatus={fetchSummary}
            initialTab={liburModalTab}
          />
        );
      case "pjj":
        return (
          <ModalPengaturanPJJ
            embedded={embedded}
            isOpen={true}
            onClose={() => openWorkspaceView("ringkasan")}
            onUpdated={() => {
              fetchSummary();
              setNotification({
                type: "success",
                message: "Pengaturan Mode PJJ berhasil disimpan.",
              });
            }}
          />
        );
      case "jadwal":
        return (
          <ModalTahunAjaran
            embedded={embedded}
            isOpen={true}
            onClose={() => openWorkspaceView("ringkasan")}
            onUpdated={() => {
              fetchSummary();
              setNotification({
                type: "success",
                message: "Tahun ajaran & jam presensi berhasil diperbarui.",
              });
            }}
          />
        );
      case "kelas":
        return (
          <ModalKelolaKelas
            embedded={embedded}
            isOpen={true}
            onClose={() => openWorkspaceView("ringkasan")}
            onUpdated={(msg) => {
              fetchSummary();
              if (msg) {
                setNotification({ type: "success", message: msg });
              }
            }}
          />
        );
      case "backup":
        return (
          <ModalDisasterRecovery
            embedded={embedded}
            isOpen={true}
            onClose={() => openWorkspaceView("ringkasan")}
          />
        );
      case "storage":
        return (
          <ModalHousekeepingStorage
            embedded={embedded}
            isOpen={true}
            onClose={() => openWorkspaceView("ringkasan")}
            onSuccess={(msg) =>
              setNotification({
                type: "success",
                message: msg,
              })
            }
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="relative flex-1 w-full bg-[#F3F7FF] text-[#172554]">
      <ToastNotification
        notification={notification}
        onClose={() => setNotification(null)}
      />

      {/* Latar Langit & Gedung Sekolah SMKN 21 Full-Bleed Dari Ujung ke Ujung Menyatu Mulus ke #F3F7FF */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-0 h-[370px] overflow-hidden select-none"
      >
        <img
          src={studentHeroSkyImg}
          alt=""
          className="h-full w-full object-cover object-top"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(243,247,255,0.02) 0%, rgba(243,247,255,0.16) 52%, rgba(243,247,255,0.82) 82%, #F3F7FF 100%)",
          }}
        />
      </div>

      {/* Main SaaS App Shell */}
      <div className="relative z-10 w-full min-w-0 max-w-[1680px] mx-auto px-3.5 sm:px-5 lg:px-5 py-3 flex gap-4 lg:gap-5 items-start">
        {/* Collapsible Desktop Sidebar (navigasi mobile & tablet lewat BottomNav) */}
        <AdminSidebar
          user={user}
          collapsed={sidebarCollapsed}
          onToggleCollapse={toggleSidebarCollapsed}
          navItems={navItems}
          onOpenProfile={() => openProfile("profil")}
          onBrandClick={() => openWorkspaceView("ringkasan")}
        />

        {/* Right Dashboard Workspace */}
        <div className="min-w-0 flex-1 flex flex-col gap-4 pb-4">
          {/* Top Minimalist Header */}
          <AdminTopHeader
            user={user}
            navItems={navItems}
            notifications={pengajuanList}
            liburBadge={liburBadge}
            currentTimeStr={currentTimeStr}
            onOpenCalendar={() => {
              setLiburModalTab("daftar");
              openWorkspaceView("kalender");
            }}
            onOpenProfile={openProfile}
            onRequestLogout={() => setConfirmLogoutOpen(true)}
          />

          {!showInlineModule ? (
            <>
              {/* Hero Page Header */}
              <section className="flex flex-wrap items-end justify-between gap-3 pt-1">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 shrink-0" />
                    <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#172554] truncate">
                      Ringkasan Operasional
                    </h1>
                  </div>
                  <p className="text-xs sm:text-[13px] text-[#1E3A5F]/80 pl-8 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>SMKN 21 Jakarta</span>
                    <span className="text-slate-300 hidden sm:inline">·</span>
                    <span className="text-[#172554]/70 font-semibold">
                      {todayIndoStr}
                    </span>
                    {liburBadge && (
                      <button
                        type="button"
                        onClick={() => {
                          setLiburModalTab("daftar");
                          openWorkspaceView("kalender");
                        }}
                        className="md:hidden inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-[#2563EB] cursor-pointer"
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${liburBadge.dot}`}
                          aria-hidden="true"
                        />
                        {liburBadge.label}
                      </button>
                    )}
                  </p>
                </div>

                {/* Hero Action Pills */}
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 w-full sm:w-auto sm:shrink-0">
                  <button
                    type="button"
                    onClick={() => openWorkspaceView("jadwal")}
                    className="press inline-flex items-center justify-center gap-1.5 sm:gap-2 h-10 min-w-0 px-3.5 sm:px-4 rounded-full border border-white/95 bg-white/95 backdrop-blur-xs hover:bg-white hover:border-blue-100 text-xs sm:text-[13px] font-bold text-[#172554] shadow-[0_6px_18px_rgba(37,99,235,0.09)] transition-all cursor-pointer"
                  >
                    <span className="truncate sm:hidden">
                      TA {tahunAjaranLabel}
                    </span>
                    <span className="hidden sm:inline truncate">
                      Tahun Ajaran {tahunAjaranLabel}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openWorkspaceView("laporan")}
                    className="press inline-flex items-center justify-center gap-1.5 sm:gap-2 h-10 min-w-0 px-3.5 sm:px-5 rounded-full bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-xs sm:text-[13px] font-bold text-white shadow-[0_8px_20px_rgba(37,99,235,0.28)] transition-all cursor-pointer"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span className="truncate">Ekspor Laporan</span>
                  </button>
                </div>
              </section>

              {/* 4 KPI Statistics Cards */}
              <AdminKpiCards
                loading={showAdminSkeleton}
                persentaseKehadiran={summaryData.persentase_kehadiran}
                totalHadirToday={summaryData.total_hadir_today}
                siswaAktif={summaryData.siswa_aktif}
                belumAbsen={belumAbsen}
                sakitIzinCount={summaryData.sakit + summaryData.izin}
                persentaseBiometrik={summaryData.persentase_biometrik}
                siswaBiometrik={summaryData.siswa_biometrik}
                izinMenunggu={summaryData.izin_menunggu}
              />

              {/* Main 2-Column Dashboard Content */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
                <div className="xl:col-span-8 flex flex-col">
                  <AdminDashboardTables
                    loading={showAdminSkeleton}
                    perTingkat={perTingkat}
                    totalRombel={totalRombel}
                    semesterLabel={semesterLabel}
                    onOpenJadwal={() => openWorkspaceView("jadwal")}
                    filteredFeed={filteredFeed}
                    feedFilter={feedFilter}
                    onChangeFeedFilter={setFeedFilter}
                    pelanggaranBulanIni={summaryData.pelanggaran_bulan_ini}
                  />
                </div>

                <div className="xl:col-span-4 flex flex-col">
                  <AdminQuickControls
                    isPjjActive={Boolean(pjjActiveInfo?.is_active_today)}
                    jadwalText={jadwalText}
                    totalRombel={totalRombel}
                    healthInfo={healthInfo}
                    idleTimeoutMinutes={idleTimeoutMinutes}
                    onOpenPjj={() => openWorkspaceView("pjj")}
                    onOpenJadwal={() => openWorkspaceView("jadwal")}
                    onOpenKelas={() => openWorkspaceView("kelas")}
                    onOpenBackup={() => openWorkspaceView("backup")}
                    onOpenStorage={() => openWorkspaceView("storage")}
                    onOpenIdleSecurity={() => openProfile("keamanan")}
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Inline Workspace Header (Khusus Desktop >= 1024px) */}
              <section className="flex flex-wrap items-end justify-between gap-3 pt-1">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="w-1 h-6 rounded-full bg-[#2563EB] shrink-0"
                    />
                    <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#172554] truncate">
                      {
                        WORKSPACE_META[
                          activeView as Exclude<AdminWorkspaceView, "ringkasan">
                        ].title
                      }
                    </h1>
                  </div>
                  <p className="text-xs sm:text-[13px] text-slate-600 pl-3.5">
                    {
                      WORKSPACE_META[
                        activeView as Exclude<AdminWorkspaceView, "ringkasan">
                      ].subtitle
                    }
                  </p>
                </div>
              </section>

              {renderWorkspaceModule(true)}
            </>
          )}
        </div>
      </div>

      {/* Pada HP & Tablet (< 1024px), seluruh modul dibuka sebagai bottom Sheet dari bawah seperti semula */}
      {!isDesktop && activeView !== "ringkasan" && renderWorkspaceModule(false)}

      {/* Modal Profil & Konfirmasi Keluar */}
      <ProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        initialTab={profileModalTab}
      />

      <LogoutConfirm
        isOpen={confirmLogoutOpen}
        onClose={() => setConfirmLogoutOpen(false)}
      />
    </div>
  );
}
