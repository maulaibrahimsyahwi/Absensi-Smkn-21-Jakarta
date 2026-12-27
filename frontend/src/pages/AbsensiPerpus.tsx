import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { ArrowLeft, Clock, FileText, Loader2, LogOut, UserCog } from "lucide-react";
import logoSMKN21 from "../assets/Logo SMKN21.webp";
import perpusBgImg from "../assets/perpus-bg.webp";
import api from "../services/api";
import presensiService from "../services/presensiService";
import { useAuth } from "../context/AuthContext";
import { useNavigationHistory } from "../context/NavigationHistoryContext";
import { useAudioFeedback } from "../hooks/useFaceScanner";
import useWakeLock from "../hooks/useWakeLock";
import { liburService } from "../services/liburService";
import { useRealtimeSubscription } from "../services/realtimeService";
import type { HolidayStatusToday } from "../types/libur";
import type { PresensiPerpusRecord } from "../types/presensi";
import ProfileModal from "../components/ProfileModal";
import PerpusClosedView from "../components/perpus/PerpusClosedView";
import PerpusSelectorView from "../components/perpus/PerpusSelectorView";
import PerpusGuestFormView from "../components/perpus/PerpusGuestFormView";
import PerpusFaceScannerView from "../components/perpus/PerpusFaceScannerView";
import PerpusStatistikPanel from "../components/perpus/PerpusStatistikPanel";
import PerpusLogAndSignatureSheets, {
  type SignaturePreviewState,
} from "../components/perpus/PerpusLogAndSignatureSheets";
import {
  formatWibClock,
  formatWibFullDate,
  getTodayWibDateStr,
  type VisitorMode,
} from "../components/perpus/perpusConstants";

const VALID_VISITOR_MODES = new Set<VisitorMode>([
  "select",
  "anggota",
  "tamu",
  "statistik",
]);

export default function AbsensiPerpus() {
  const { isSiswa, isPiket, isAdmin, isPerpus, todayStatus } = useAuth();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { goBack, getPreviousUrl } = useNavigationHistory();
  const initialHoliday =
    (todayStatus as HolidayStatusToday | null)?.success
      ? (todayStatus as HolidayStatusToday)
      : null;

  const backTarget = isPerpus
    ? "/perpus"
    : isPiket
      ? "/portal-piket"
      : isAdmin
        ? "/portal-admin"
        : isSiswa
          ? "/portal-siswa"
          : "/";

  const rawMode = searchParams.get("mode") as VisitorMode | null;
  const visitorMode: VisitorMode =
    rawMode && VALID_VISITOR_MODES.has(rawMode) ? rawMode : "select";

  const setVisitorMode = useCallback(
    (mode: VisitorMode) => {
      if (mode === visitorMode) return;
      if (mode === "select") {
        if (getPreviousUrl() === location.pathname) {
          goBack(location.pathname);
        } else {
          setSearchParams({}, { replace: true });
        }
      } else {
        setSearchParams({ mode });
      }
    },
    [visitorMode, getPreviousUrl, location.pathname, goBack, setSearchParams],
  );
  const [nowDate, setNowDate] = useState(() => new Date());
  const [holidayStatus, setHolidayStatus] =
    useState<HolidayStatusToday | null>(initialHoliday);
  const [holidayLoaded, setHolidayLoaded] = useState<boolean>(
    Boolean(initialHoliday),
  );
  const [todayLogs, setTodayLogs] = useState<PresensiPerpusRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [showLogSheet, setShowLogSheet] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [signaturePreview, setSignaturePreview] =
    useState<SignaturePreviewState | null>(null);

  useWakeLock();
  const { playSound } = useAudioFeedback();

  useEffect(() => {
    const timer = setInterval(() => setNowDate(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const currentTime = useMemo(() => formatWibClock(nowDate), [nowDate]);
  const currentFullDate = useMemo(() => formatWibFullDate(nowDate), [nowDate]);

  // Sinkronkan langsung dari todayStatus AuthContext agar tidak sempat berkedip ke halaman pilihan saat libur
  useEffect(() => {
    const ctxStatus = todayStatus as HolidayStatusToday | null;
    if (ctxStatus?.success) {
      setHolidayStatus(ctxStatus);
      setHolidayLoaded(true);
    }
  }, [todayStatus]);

  const fetchHoliday = useCallback(async () => {
    try {
      const res = await liburService.getStatusToday();
      if (res?.success) setHolidayStatus(res);
    } catch {
      // Biarkan fallback kalender lokal berjalan bila endpoint sedang sibuk
    } finally {
      setHolidayLoaded(true);
    }
  }, []);

  useEffect(() => {
    void fetchHoliday();
  }, [fetchHoliday]);

  const fetchTodayLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await api.get("/rekap/perpus");
      const list: PresensiPerpusRecord[] = Array.isArray(res.data)
        ? res.data
        : res.data?.items || [];
      const todayStr = getTodayWibDateStr();
      setTodayLogs(
        list.filter((item) => item.waktu && item.waktu.startsWith(todayStr)),
      );
    } catch (e) {
      console.error("Gagal memuat log kunjungan perpus:", e);
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    if (isPerpus || isAdmin || isPiket) {
      void fetchTodayLogs();
    }
  }, [fetchTodayLogs, isPerpus, isAdmin, isPiket]);

  useRealtimeSubscription(["presensi", "libur"], (ev) => {
    if (ev.changedModules?.includes("libur")) {
      void fetchHoliday();
    }
    if (
      (isPerpus || isAdmin || isPiket) &&
      (!ev.changedModules?.length || ev.changedModules.includes("presensi"))
    ) {
      void fetchTodayLogs();
    }
  });

  const handleOpenSignature = useCallback(async (visitId: number) => {
    setSignaturePreview({ loading: true, record: null });
    try {
      const res = await presensiService.getPerpusSignature(visitId);
      setSignaturePreview({
        loading: false,
        record: (res as any)?.data || null,
      });
    } catch (err: any) {
      setSignaturePreview({
        loading: false,
        error:
          err?.response?.data?.message ||
          "Gagal memuat tanda tangan digital tamu.",
      });
    }
  }, []);

  const todayStats = useMemo(() => {
    let anggota = 0;
    let tamu = 0;
    for (const row of todayLogs) {
      if (row.tipe_pengunjung === "tamu" || row.siswa_id == null) {
        tamu += 1;
      } else {
        anggota += 1;
      }
    }
    return { total: todayLogs.length, anggota, tamu };
  }, [todayLogs]);

  const isRawWeekend = [0, 6].includes(new Date().getDay());
  const isSpecialSchoolDay = Boolean(holidayStatus?.is_special_school_day);
  const isHoliday = Boolean(holidayStatus?.is_holiday);
  const isPerpusClosed =
    holidayLoaded && (isHoliday || (isRawWeekend && !isSpecialSchoolDay));

  const openLogModal = useCallback(() => {
    void fetchTodayLogs();
    setShowLogSheet(true);
  }, [fetchTodayLogs]);

  const returnToSelect = useCallback(() => {
    setVisitorMode("select");
  }, [setVisitorMode]);

  // Tunggu status operasional selesai dimuat agar tidak berkedip ke halaman pilihan tamu/anggota saat hari libur
  if (!holidayLoaded) {
    return (
      <div className="fixed inset-0 h-dvh w-full bg-[#F5F8FF] flex flex-col items-center justify-center gap-3 z-50">
        <div className="w-12 h-12 rounded-2xl bg-white border border-[#A9C9FF]/60 shadow-[0_8px_24px_rgba(23,105,232,0.1)] p-2 flex items-center justify-center">
          <img
            src={logoSMKN21}
            alt="Logo SMKN 21 Jakarta"
            className="w-full h-full object-contain"
          />
        </div>
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#1769E8]" />
          <span>Memeriksa jadwal layanan perpustakaan...</span>
        </div>
      </div>
    );
  }

  // Layar tutup hanya berlaku untuk presensi; jika pengguna sedang membuka statistik biarkan tetap bisa melihat data
  if (isPerpusClosed && visitorMode !== "statistik") {
    return (
      <>
        <PerpusClosedView
          isHoliday={isHoliday}
          holidayStatus={holidayStatus}
          isPerpus={isPerpus}
          backTarget={backTarget}
          onOpenStatistik={() => setVisitorMode("statistik")}
          onOpenProfile={
            isPerpus ? () => setShowProfileModal(true) : undefined
          }
        />
        {isPerpus && (
          <ProfileModal
            isOpen={showProfileModal}
            onClose={() => setShowProfileModal(false)}
          />
        )}
      </>
    );
  }

  return (
    <>
      {visitorMode === "select" && (
        <PerpusSelectorView
          isPerpus={isPerpus}
          backTarget={backTarget}
          currentTime={currentTime}
          currentFullDate={currentFullDate}
          isSpecialSchoolDay={isSpecialSchoolDay}
          holidayStatus={holidayStatus}
          todayStats={todayStats}
          onStartMember={() => setVisitorMode("anggota")}
          onStartGuest={() => setVisitorMode("tamu")}
          onOpenStatistik={() => setVisitorMode("statistik")}
          onOpenLog={openLogModal}
          onOpenProfile={
            isPerpus ? () => setShowProfileModal(true) : undefined
          }
          onRequestLogout={() => setConfirmLogout(true)}
        />
      )}

      {visitorMode === "tamu" && (
        <PerpusGuestFormView
          currentTime={currentTime}
          currentFullDate={currentFullDate}
          todayTotal={todayStats.total}
          playSound={playSound}
          onSuccessRecorded={fetchTodayLogs}
          onBack={returnToSelect}
          onOpenLog={openLogModal}
          onOpenStatistik={() => setVisitorMode("statistik")}
        />
      )}

      {visitorMode === "anggota" && (
        <PerpusFaceScannerView
          isPerpus={isPerpus}
          currentTime={currentTime}
          todayTotal={todayStats.total}
          isSpecialSchoolDay={isSpecialSchoolDay}
          holidayStatus={holidayStatus}
          playSound={playSound}
          onSuccessRecorded={fetchTodayLogs}
          onBack={returnToSelect}
          onOpenLog={openLogModal}
          onRequestLogout={() => setConfirmLogout(true)}
        />
      )}

      {visitorMode === "statistik" && (
        <div className="fixed inset-0 h-dvh w-full bg-[#F5F8FF] overflow-hidden">
          {/* Latar Lingkungan Perpustakaan Full-Bleed */}
          <div
            className="absolute inset-0 z-0 pointer-events-none select-none overflow-hidden"
            aria-hidden="true"
          >
            <img
              src={perpusBgImg}
              alt=""
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-[#F5F8FF]/84 backdrop-blur-[2px]" />
          </div>

          <div className="relative z-10 w-full h-full overflow-y-auto no-scrollbar flex flex-col">
            <header className="sticky top-0 z-20 bg-white/75 backdrop-blur-md border-b border-[#1769E8]/12">
              <div className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-10 h-[66px] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={returnToSelect}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#1769E8]/20 bg-white hover:bg-blue-50/70 text-[#101C3B] text-xs sm:text-sm font-semibold shadow-2xs transition cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4 text-[#1769E8]" />
                    <span>Kembali</span>
                  </button>
                  <div className="hidden sm:flex w-9 h-9 rounded-xl bg-white border border-slate-200/80 shadow-2xs p-1 items-center justify-center shrink-0">
                    <img
                      src={logoSMKN21}
                      alt="SMKN 21 Jakarta"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-[#101C3B] truncate">
                      Statistik Perpustakaan
                    </h1>
                    <p className="text-[11px] text-slate-500 hidden sm:block truncate">
                      SMKN 21 Jakarta · Kehadiran Anggota &amp; Buku Tamu
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={openLogModal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#8B65EF]/20 bg-white/90 hover:bg-white text-[#101C3B] text-xs font-semibold shadow-2xs transition cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#8B65EF]" />
                    <span className="hidden sm:inline">Log Hari Ini</span>
                    <span className="tabular-nums font-bold text-[#1769E8]">
                      ({todayStats.total})
                    </span>
                  </button>
                  <div className="hidden md:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 border border-[#A9C9FF]/60 text-[#101C3B] text-xs font-bold tabular-nums shadow-2xs">
                    <Clock className="w-3.5 h-3.5 text-[#1769E8]" />
                    <span>{currentTime}</span>
                  </div>
                  {isPerpus && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowProfileModal(true)}
                        title="Pengaturan Akun Petugas (Perlu Kata Sandi)"
                        aria-label="Pengaturan Akun Petugas"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-slate-200/80 bg-white/90 hover:bg-blue-50 hover:border-blue-200 text-slate-600 hover:text-[#1769E8] transition cursor-pointer"
                      >
                        <UserCog className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmLogout(true)}
                        title="Keluar dari Kiosk Perpustakaan"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-slate-200/80 bg-white/90 hover:bg-rose-50 hover:border-rose-200 text-slate-600 hover:text-rose-600 transition cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </header>

            <main className="flex-1 w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-6 pb-10">
              <PerpusStatistikPanel
                showHistoryTable={true}
                onOpenSignature={handleOpenSignature}
              />
            </main>
          </div>
        </div>
      )}

      <PerpusLogAndSignatureSheets
        showLogSheet={showLogSheet}
        onCloseLogSheet={() => setShowLogSheet(false)}
        todayLogs={todayLogs}
        todayStats={todayStats}
        loadingLogs={loadingLogs}
        onOpenSignature={handleOpenSignature}
        signaturePreview={signaturePreview}
        onCloseSignaturePreview={() => setSignaturePreview(null)}
        confirmLogout={confirmLogout}
        onCloseLogout={() => setConfirmLogout(false)}
      />

      {isPerpus && (
        <ProfileModal
          isOpen={showProfileModal}
          onClose={() => setShowProfileModal(false)}
        />
      )}
    </>
  );
}
