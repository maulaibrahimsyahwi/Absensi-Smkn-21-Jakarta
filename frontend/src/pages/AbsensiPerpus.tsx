import React, { useRef, useState, useCallback, useEffect } from "react";
import Webcam from "react-webcam";
import api from "../services/api";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Camera,
  Loader2,
  BookOpen,
  BookMarked,
  RotateCcw,
  FileText,
  X,
  PenLine,
  MapPin,
  Navigation,
  AlertTriangle,
  Sun,
  Flag,
  LogOut,
  RefreshCw,
  FlaskConical,
} from "lucide-react";
import FaceSilhouetteGuide from "../components/FaceSilhouetteGuide";
import { useAuth } from "../context/AuthContext";
import { SMKN21_COORDINATES, formatDistance } from "../utils/geoUtils";
import { useAudioFeedback, useLivenessDetector } from "../hooks/useFaceScanner";
import useGeofence from "../hooks/useGeofence";
import { liburService } from "../services/liburService";
import ModalPreviewSuratEdaran from "../components/libur/ModalPreviewSuratEdaran";
import type { HolidayStatusToday } from "../types/libur";
import Sheet, {
  SheetHeader,
  SheetBody,
  SheetFooter,
} from "../components/ui/Sheet";
import Button from "../components/ui/Button";
import useWakeLock from "../hooks/useWakeLock";
import { getDeviceId } from "../utils/deviceFingerprint";
import { enqueueOfflineAttendance } from "../services/offlineQueue";
import LogoutConfirm from "../components/common/LogoutConfirm";

interface KeperluanOption {
  id: string;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}

const KEPERLUAN_OPTIONS: KeperluanOption[] = [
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

export default function AbsensiPerpus() {
  const { user, isSiswa, isPiket, isAdmin, isPerpus } = useAuth();
  const backTarget = isPerpus
    ? "/perpus"
    : isPiket
      ? "/portal-piket"
      : isAdmin
        ? "/portal-admin"
        : isSiswa
          ? "/portal-siswa"
          : "/";
  const webcamRef = useRef<Webcam | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [showPopup, setShowPopup] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [keperluan, setKeperluan] = useState("Membaca/Belajar");
  const [customKeperluan, setCustomKeperluan] = useState("");
  const [currentTime, setCurrentTime] = useState("");
  const [countdown, setCountdown] = useState(3); // 3 detik
  const [holidayStatus, setHolidayStatus] = useState<HolidayStatusToday | null>(
    null,
  );
  const [showSuratPreview, setShowSuratPreview] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);

  // State Log Kunjungan Harian Perpustakaan & Logout Kiosk
  const [showLogSheet, setShowLogSheet] = useState(false);
  const [todayLogs, setTodayLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  // State Mode Siaga Kiosk (Auto-Standby / Jeda Detik Kamera)
  const [isStandby, setIsStandby] = useState(isPerpus);
  const [kioskCountdown, setKioskCountdown] = useState(0);

  useEffect(() => {
    if (isPerpus) {
      setIsStandby(true);
    }
  }, [isPerpus]);

  // Timer Otomatis Siaga (Jeda Detik Kamera) saat Kiosk Aktif
  useEffect(() => {
    if (!isPerpus || isStandby || kioskCountdown <= 0 || loading || showPopup) {
      if (
        kioskCountdown === 0 &&
        !isStandby &&
        isPerpus &&
        !loading &&
        !showPopup
      ) {
        setIsStandby(true);
      }
      return;
    }
    const timer = setTimeout(() => {
      setKioskCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [kioskCountdown, isStandby, isPerpus, loading, showPopup]);

  const startScanSession = () => {
    setResult(null);
    setIsStandby(false);
    setKioskCountdown(60);
    setCountdown(3);
    resetLiveness();
  };

  const stopScanSession = () => {
    setIsStandby(true);
    setKioskCountdown(0);
    setCountdown(0);
    setResult(null);
    resetLiveness();
  };

  const fetchTodayLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await api.get("/rekap/perpus");
      const list = Array.isArray(res.data) ? res.data : res.data?.items || [];
      const todayStr = new Date().toISOString().slice(0, 10);
      const filtered = list.filter(
        (item: any) => item.waktu && item.waktu.startsWith(todayStr),
      );
      setTodayLogs(filtered);
    } catch (e) {
      console.error("Gagal memuat log kunjungan perpus:", e);
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    if (isPerpus || isAdmin || isPiket) {
      fetchTodayLogs();
    }
  }, [fetchTodayLogs, isPerpus, isAdmin, isPiket]);

  useWakeLock();
  const { playSound } = useAudioFeedback();

  // Pengecekan Hari Libur & Status Operasional Sekolah
  useEffect(() => {
    const fetchHoliday = async () => {
      try {
        const res = await liburService.getStatusToday();
        if (res?.success) {
          setHolidayStatus(res);
        }
      } catch (_e) {}
    };
    fetchHoliday();
  }, []);

  // GPS Geofence Hook (SMKN 21)
  const {
    geoState,
    checkGeofence,
    simulateLocation,
    isGpsValid,
    isGpsWaiting,
    isGpsBlocked,
  } = useGeofence(SMKN21_COORDINATES);

  // Live clock
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }) + " WIB",
      );
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Pengecekan Hari Libur Terjadwal & Akhir Pekan
  const isRawWeekend = [0, 6].includes(new Date().getDay());
  const isSpecialSchoolDay = Boolean(holidayStatus?.is_special_school_day);
  const isHoliday = Boolean(holidayStatus?.is_holiday);
  // Layanan perpustakaan ditutup jika hari libur resmi, ATAU akhir pekan (kecuali jika ada kegiatan masuk khusus)
  const isPerpusClosed = isHoliday || (isRawWeekend && !isSpecialSchoolDay);

  // Liveness Detection Adaptif & Anti-DDoS Polling (~600ms sequential loop via useFaceScanner hook)
  const verifiedTokenRef = useRef<string | null>(null);
  const isSubmittingRef = useRef<boolean>(false);
  const {
    isFaceDetected,
    eyeState,
    isLiveVerified,
    livenessToken,
    isOfflineFallback,
    resetLiveness,
  } = useLivenessDetector({
    webcamRef,
    isActive:
      !isPerpusClosed && !loading && !showPopup && !result && isGpsValid,
    onLiveVerified: (token) => {
      if (token) verifiedTokenRef.current = token;
      setCountdown(0);
      if (keperluan === "Lainnya") {
        const img = webcamRef.current?.getScreenshot();
        if (img) setCapturedImage(img);
        setShowPopup(true);
      } else {
        playSound("shutter");
        const img = webcamRef.current?.getScreenshot();
        if (img) {
          submitKunjungan(img, keperluan);
        }
      }
    },
    pollIntervalMs: 250,
  });

  const isReadyForCapture = isLiveVerified || isOfflineFallback;

  // Auto-close popup setelah 30 detik tidak ada aktivitas agar kiosk tidak terblokir
  useEffect(() => {
    if (!showPopup) return;
    const timer = setTimeout(() => {
      setShowPopup(false);
      setCapturedImage(null);
      setCountdown(0);
      resetLiveness();
    }, 30000);
    return () => clearTimeout(timer);
  }, [showPopup, resetLiveness]);

  const captureFace = useCallback(() => {
    if (isPerpusClosed) return;
    if (!isGpsValid) return;
    if (!webcamRef.current) return;
    const imageSrc = webcamRef.current.getScreenshot();
    if (imageSrc) {
      if (keperluan === "Lainnya") {
        setCapturedImage(imageSrc);
        setShowPopup(true);
        setResult(null);
      } else {
        playSound("shutter");
        submitKunjungan(imageSrc, keperluan);
      }
    } else {
      setResult({
        success: false,
        message: "Kamera belum siap menangkap gambar. Mempersiapkan ulang...",
      });
      setCountdown(0);
    }
  }, [webcamRef, isGpsValid, isPerpusClosed, keperluan]);

  const submitKunjungan = async (
    eOrImage?: React.FormEvent | string,
    keperluanOverride?: string,
  ) => {
    if (isSubmittingRef.current || loading) return;
    if (
      eOrImage &&
      typeof eOrImage === "object" &&
      "preventDefault" in eOrImage
    ) {
      eOrImage.preventDefault();
    }
    const targetImage =
      (typeof eOrImage === "string" ? eOrImage : null) || capturedImage;
    if (!targetImage) return;

    let finalKeperluan = keperluanOverride || keperluan;
    if (finalKeperluan === "Lainnya") {
      finalKeperluan = customKeperluan.trim() || "Keperluan Lainnya";
    }

    isSubmittingRef.current = true;
    setLoading(true);
    setShowPopup(false);
    setResult(null);

    try {
      const tokenToUse = verifiedTokenRef.current || livenessToken;
      verifiedTokenRef.current = null;

      const response = await api.post("/verify_perpus", {
        image: targetImage,
        keperluan: finalKeperluan,
        latitude: geoState.latitude,
        longitude: geoState.longitude,
        accuracy: geoState.accuracy,
        distance: geoState.distanceMeters,
        is_mock: geoState.isMock || false,
        liveness_token: tokenToUse,
        device_id: getDeviceId(),
        client_timestamp: Date.now(),
      });
      playSound("success");
      setResult({ success: true, message: response.data.message });
      fetchTodayLogs();
      const resetDelayMs = isPerpus ? 3000 : !isSiswa ? 1600 : 3200;
      setTimeout(() => {
        setResult(null);
        setCustomKeperluan("");
        setKeperluan("Membaca/Belajar");
        setCountdown(0);
        resetLiveness();
        if (isPerpus) {
          setIsStandby(true);
          setKioskCountdown(0);
        }
      }, resetDelayMs);
    } catch (err: any) {
      playSound("error");
      const isNetworkOffline =
        !navigator.onLine || err.code === "ERR_NETWORK" || !err.response;
      if (isNetworkOffline && targetImage) {
        const saved = await enqueueOfflineAttendance({
          mode: isSiswa ? "mandiri" : "kiosk",
          image: targetImage,
          latitude: geoState.latitude,
          longitude: geoState.longitude,
          accuracy: geoState.accuracy,
          expected_siswa_id: isSiswa ? (user?.id ?? null) : null,
          device_id: getDeviceId(),
          tipe: "perpustakaan",
          keperluan: finalKeperluan,
          status: "Kunjungan Perpustakaan",
        });
        if (!saved) {
          setResult({
            success: false,
            message:
              "Penyimpanan perangkat penuh atau tidak tersedia. Presensi belum tersimpan, hubungi staf perpustakaan.",
          });
          return;
        }
        setResult({
          success: true,
          message:
            "Jaringan Terputus: Bukti foto kunjungan perpustakaan tersimpan di Buffer Darurat. Akan otomatis disinkronkan saat online.",
        });
        const resetDelayMs = isPerpus ? 3000 : !isSiswa ? 1600 : 3200;
        setTimeout(() => {
          setResult(null);
          setCountdown(0);
          resetLiveness();
          if (isPerpus) {
            setIsStandby(true);
            setKioskCountdown(0);
          }
        }, resetDelayMs);
        return;
      }
      setResult({
        success: false,
        message:
          err.response?.data?.message ||
          "Wajah tidak cocok atau terjadi kesalahan server. Mencoba kembali...",
      });
      const resetDelayMs = isPerpus ? 3000 : !isSiswa ? 1600 : 3000;
      setTimeout(() => {
        setResult(null);
        setCountdown(0);
        resetLiveness();
        if (isPerpus && kioskCountdown <= 1) {
          setIsStandby(true);
          setKioskCountdown(0);
        }
      }, resetDelayMs);
    } finally {
      setLoading(false);
      setCapturedImage(null);
      isSubmittingRef.current = false;
    }
  };

  // Hari Libur atau Akhir Pekan: Perpustakaan Ditutup
  if (isPerpusClosed) {
    const namaHariIni =
      holidayStatus?.nama_hari ||
      new Date().toLocaleDateString("id-ID", { weekday: "long" });
    const isSemesterBreak =
      holidayStatus?.holiday_event?.kategori === "libur_semester";

    return (
      <div className="fixed inset-0 w-screen h-screen bg-slate-950 flex items-center justify-center p-4 select-none z-50">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 text-center space-y-5 shadow-2xl animate-in fade-in zoom-in-95">
          <div
            className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto shadow-lg ${
              isHoliday
                ? isSemesterBreak
                  ? "bg-purple-500/15 border border-purple-500/30 text-purple-400 shadow-purple-500/10"
                  : "bg-rose-500/15 border border-rose-500/30 text-rose-400 shadow-rose-500/10"
                : "bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shadow-emerald-500/10"
            }`}
          >
            {isHoliday ? (
              <Sun className="w-8 h-8" />
            ) : (
              <BookOpen className="w-8 h-8" />
            )}
          </div>
          <div className="space-y-2">
            {isHoliday && (
              <span
                className={`inline-block px-3 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider mb-1 border ${
                  isSemesterBreak
                    ? "bg-purple-500/20 text-purple-300 border-purple-500/30"
                    : "bg-rose-500/20 text-rose-300 border-rose-500/30"
                }`}
              >
                {isSemesterBreak ? "Libur Semester" : "Hari Libur Resmi"}
              </span>
            )}
            <h2 className="text-xl sm:text-2xl font-black text-white">
              {isHoliday
                ? holidayStatus?.holiday_event?.nama || "Hari Libur Sekolah"
                : `Hari Libur Akhir Pekan (${namaHariIni})`}
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              {isHoliday
                ? holidayStatus?.message ||
                  holidayStatus?.holiday_event?.keterangan ||
                  "Layanan perpustakaan SMKN 21 Jakarta sedang diliburkan sesuai kalender akademik."
                : "Layanan absensi kunjungan perpustakaan SMKN 21 Jakarta hanya dibuka pada hari sekolah aktif (Senin s/d Jumat)."}
            </p>
            <p className="text-xs text-slate-400">
              {isHoliday
                ? "Layanan kunjungan dan peminjaman buku akan dibuka kembali pada hari sekolah aktif berikutnya."
                : "Layanan perpustakaan akan dibuka kembali pada hari Senin."}
            </p>
            {holidayStatus?.holiday_event?.lampiran_surat && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowSuratPreview(true)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 hover:text-white border border-purple-500/40 font-bold rounded-xl transition-all text-xs cursor-pointer shadow-xs"
                >
                  <FileText className="w-4 h-4 text-purple-400" />
                  <span> Lihat Surat Edaran Resmi</span>
                </button>
              </div>
            )}
          </div>
          <div className="pt-2">
            <Link
              to={backTarget}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold rounded-xl shadow-lg shadow-emerald-500/25 transition-all text-sm"
            >
              <span>Kembali</span>
            </Link>
          </div>
        </div>

        <ModalPreviewSuratEdaran
          isOpen={showSuratPreview}
          onClose={() => setShowSuratPreview(false)}
          suratData={holidayStatus?.holiday_event ?? null}
        />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 h-dvh w-full bg-black overflow-hidden select-none">
      {camError ? (
        <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center p-6 text-center z-30">
          <div className="w-16 h-16 rounded-3xl bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center mb-4">
            <Camera className="w-8 h-8" />
          </div>
          <h2 className="text-lg font-bold text-white mb-2">
            Kamera Tidak Dapat Diakses
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-sm mb-6 leading-relaxed">
            {camError}. Pastikan izin kamera telah diberikan pada browser atau
            coba muat ulang halaman.
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-lg transition cursor-pointer"
            >
              Muat Ulang Halaman
            </button>
            <Link
              to={backTarget}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 font-bold text-xs transition"
            >
              Kembali
            </Link>
          </div>
        </div>
      ) : isStandby && isPerpus ? (
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 flex flex-col items-center justify-center p-6 text-center z-10 select-none">
          <div className="max-w-md sm:max-w-lg w-full bg-slate-800/80 backdrop-blur-md rounded-3xl p-6 sm:p-10 shadow-2xl border border-slate-700/80 flex flex-col items-center animate-in fade-in zoom-in-95 duration-200">
            <div className="w-20 h-20 rounded-3xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mb-5 shadow-inner ring-8 ring-emerald-500/5">
              <BookOpen className="w-10 h-10" />
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white mb-1.5 tracking-tight">
              Absensi Perpustakaan
            </h1>
            <p className="text-emerald-400 text-xs sm:text-sm font-bold mb-4">
              SMK Negeri 21 Jakarta
            </p>
            <p className="text-slate-300 text-xs sm:text-sm max-w-sm mb-7 leading-relaxed">
              Silakan tekan tombol di bawah untuk mengaktifkan kamera dan
              memindai wajah Anda.
            </p>
            <button
              type="button"
              onClick={startScanSession}
              className="w-full sm:w-auto px-8 py-4 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 rounded-2xl font-extrabold text-base sm:text-lg text-white shadow-xl shadow-emerald-600/30 hover:shadow-emerald-600/50 transition-all active:scale-95 flex items-center justify-center gap-3 cursor-pointer"
            >
              <Camera className="w-6 h-6" />
              <span>Mulai Absen Perpustakaan</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 1. Kamera Fullscreen Memenuhi Layar (720p Mirrored) */}
          <Webcam
            audio={false}
            ref={webcamRef}
            mirrored={true}
            screenshotFormat="image/jpeg"
            screenshotQuality={0.82}
            onUserMediaError={(err) =>
              setCamError(
                typeof err === "string"
                  ? err
                  : (err as any)?.message ||
                      "Akses kamera ditolak atau perangkat kamera tidak ditemukan.",
              )
            }
            videoConstraints={{
              facingMode: "user",
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }}
            className="w-full h-full object-cover"
          />

          {/* 2. Garis Laser Pemindai Animasi */}
          <div className="scanner-line"></div>

          {/* 3. Presisi Siluet Kontur Wajah Manusia Emerald */}
          <FaceSilhouetteGuide
            isDetected={isFaceDetected}
            theme="emerald"
            countdown={countdown}
            loading={loading}
            isLiveVerified={isLiveVerified}
            eyeState={eyeState}
            isOfflineFallback={isOfflineFallback}
          />
        </>
      )}

      {/* 4. Top Floating Bar (WCAG 2.1 SC 2.5.5 >= 48x48px Touch Targets) */}
      <div className="absolute top-3 sm:top-4 inset-x-3 sm:inset-x-6 flex items-center justify-between z-20 pointer-events-auto">
        {isPerpus ? (
          <div className="flex items-center gap-2">
            {!isStandby && (
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[48px] rounded-xl bg-red-600/90 text-white font-bold text-xs shadow-md animate-pulse">
                  <span>{kioskCountdown}s</span>
                </div>
                <button
                  type="button"
                  onClick={stopScanSession}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[48px] rounded-xl bg-black/60 hover:bg-black/80 border border-white/20 text-white text-xs font-semibold backdrop-blur-md transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Kembali </span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                fetchTodayLogs();
                setShowLogSheet(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[48px] rounded-xl sm:rounded-2xl text-white bg-emerald-600/80 hover:bg-emerald-600 border border-emerald-400/50 backdrop-blur-md transition-all shadow-md active:scale-95 text-xs font-bold cursor-pointer"
            >
              <FileText className="w-4 h-4 text-white" />
              <span>Log Kunjungan ({todayLogs.length})</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Link
              to={backTarget}
              title="Kembali ke Beranda"
              aria-label="Kembali ke Beranda"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[48px] min-w-[48px] rounded-xl sm:rounded-2xl text-white bg-black/60 hover:bg-black/80 border border-white/20 backdrop-blur-md transition-all shadow-md group active:scale-95 text-xs sm:text-sm font-bold"
            >
              <ArrowLeft
                className="w-5 h-5 transition-transform group-hover:-translate-x-0.5"
                strokeWidth={2.5}
              />
              <span className="hidden sm:inline">Kembali</span>
            </Link>
            {(isAdmin || isPiket) && (
              <button
                type="button"
                onClick={() => {
                  fetchTodayLogs();
                  setShowLogSheet(true);
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[48px] rounded-xl sm:rounded-2xl text-white bg-black/60 hover:bg-black/80 border border-white/20 backdrop-blur-md transition-all shadow-md text-xs font-bold cursor-pointer"
              >
                <FileText className="w-4 h-4 text-emerald-400" />
                <span className="hidden sm:inline">
                  Log ({todayLogs.length})
                </span>
              </button>
            )}
          </div>
        )}

        <div className="flex items-center gap-2">
          {/* GPS Geofence Pill */}
          {geoState.loading ? (
            <div className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[48px] rounded-xl bg-black/60 backdrop-blur-md border border-white/20 text-white text-xs font-semibold">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
              <span className="hidden sm:inline">GPS:</span> Cek Radius...
            </div>
          ) : geoState.isWithinRadius ? (
            <div className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[48px] rounded-xl bg-emerald-950/80 backdrop-blur-md border border-emerald-400/50 text-emerald-200 text-xs font-semibold">
              <MapPin className="w-4 h-4 text-emerald-500" />
              <span>{Math.round(geoState.distanceMeters || 0)}m</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[48px] rounded-xl bg-rose-950/80 backdrop-blur-md border border-rose-400/50 text-rose-200 text-xs font-semibold">
              <MapPin className="w-4 h-4 text-rose-400" />
              <span className="hidden sm:inline">Luar Radius:</span>{" "}
              <span>{formatDistance(geoState.distanceMeters)}</span>
            </div>
          )}

          <div className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[48px] rounded-xl bg-black/60 backdrop-blur-md border border-white/20 text-white text-xs font-semibold shadow-lg">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="font-bold text-xs sm:text-sm text-emerald-300">
              {currentTime || "00:00:00 WIB"}
            </span>
          </div>

          {isPerpus && (
            <button
              type="button"
              onClick={() => setConfirmLogout(true)}
              title="Keluar dari Kiosk Perpustakaan"
              className="inline-flex items-center justify-center min-h-[48px] min-w-[48px] rounded-xl bg-black/60 hover:bg-rose-950/80 border border-white/20 hover:border-rose-400/50 text-white hover:text-rose-300 backdrop-blur-md transition shadow-lg cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Banner Notifikasi Khusus jika Hari Masuk Khusus (Upacara / Event Sekolah) */}
      {isSpecialSchoolDay && !result && (
        <div className="absolute top-16 sm:top-18 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-20 pointer-events-none flex justify-center animate-in fade-in">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-amber-500/90 border border-amber-400 text-slate-950 font-bold text-xs shadow-xl backdrop-blur-md">
            <Flag className="w-4 h-4 text-slate-950 shrink-0" />
            <span>
              Kegiatan Khusus:{" "}
              {holidayStatus?.holiday_event?.nama || "Wajib Masuk Sekolah"}
            </span>
          </div>
        </div>
      )}

      {/* 5. Loading State */}
      {loading && (
        <div className="absolute inset-0 bg-black/75 backdrop-blur-xs flex flex-col items-center justify-center text-white gap-3 z-30 pointer-events-none p-4 text-center">
          <Loader2 className="w-10 h-10 sm:w-12 sm:h-12 animate-spin text-emerald-400" />
          <span className="text-xs sm:text-base font-bold tracking-wide">
            Sedang Memproses Kunjungan...
          </span>
        </div>
      )}

      {/* 6. Floating Result Banner */}
      {result && (
        <div className="absolute top-16 sm:top-20 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[500px] z-30 animate-in fade-in zoom-in-95 duration-200">
          <div
            className={`p-3.5 sm:p-4 rounded-2xl border backdrop-blur-md shadow-2xl flex items-start gap-3 ${
              result.success
                ? "bg-emerald-950/90 border-emerald-400/80 text-emerald-100"
                : "bg-rose-950/90 border-rose-400/80 text-rose-100"
            }`}
          >
            {result.success ? (
              <CheckCircle2 className="w-6 h-6 sm:w-7 sm:h-7 text-emerald-400 flex-shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-6 h-6 sm:w-7 sm:h-7 text-rose-400 flex-shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <p className="font-extrabold text-sm sm:text-base leading-snug">
                {result.success
                  ? "Kunjungan Berhasil Dicatat!"
                  : "Gagal Mencatat Kunjungan"}
              </p>
              <p className="text-xs sm:text-sm mt-1 opacity-90 break-words">
                {result.message}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 7A. Overlay Menunggu GPS (Wajib tunggu GPS sebelum bisa absen perpus) */}
      {isGpsWaiting && (
        <div className="absolute inset-0 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center text-white z-40 p-4 sm:p-6 text-center animate-in fade-in duration-200">
          <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center mb-4 sm:mb-5">
            <Loader2 className="w-8 h-8 sm:w-10 sm:h-10 animate-spin text-emerald-400" />
            <MapPin className="w-4 h-4 text-emerald-300 absolute" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white mb-2">
            Menunggu Titik Lokasi GPS...
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-md mb-5 leading-relaxed">
            Presensi perpustakaan mewajibkan verifikasi lokasi berada di
            lingkungan SMKN 21 Jakarta. Pastikan Lokasi perangkat Anda aktif dan
            izinkan akses lokasi pada browser
          </p>

          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-emerald-950/70 border border-emerald-800/70 text-emerald-300 text-xs font-semibold mb-6 shadow-lg">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            <span>Mencari Sinyal Lokasi Sekolah...</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => simulateLocation(true)}
              className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 active:bg-purple-700 text-white font-bold text-xs sm:text-sm flex items-center gap-2 transition-all active:scale-95 shadow-lg shadow-purple-600/30 cursor-pointer border border-purple-400/40"
            >
              <FlaskConical className="w-4 h-4" />
              <span>Simulasi Lokasi SMKN 21 (Dev)</span>
            </button>
            <Link
              to={backTarget}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs sm:text-sm transition-all border border-white/10"
            >
              Kembali
            </Link>
          </div>
        </div>
      )}

      {/* 7B. Geofence Lock Screen Overlay (Jika di luar radius 10m atau GPS error) */}
      {isGpsBlocked && (
        <div className="absolute inset-0 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center text-white z-40 p-4 sm:p-6 text-center animate-in fade-in duration-300 overflow-y-auto max-h-screen py-8">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/40 flex items-center justify-center mb-4 sm:mb-5">
            <AlertTriangle className="w-8 h-8 sm:w-10 sm:h-10" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white mb-2">
            {geoState.error
              ? "Akses Lokasi Diperlukan"
              : "Di Luar Radius SMKN 21"}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-md mb-4 leading-relaxed">
            Presensi perpustakaan hanya dapat dilakukan saat Anda berada di
            lingkungan sekolah SMKN 21 Jakarta
            {geoState.distanceMeters != null && (
              <span className="block mt-2 font-bold text-rose-300 bg-rose-950/60 border border-rose-800/60 rounded-lg py-1.5 px-3">
                Jarak Anda saat ini: ~{formatDistance(geoState.distanceMeters)}{" "}
                dari sekolah
              </span>
            )}
            {geoState.error && (
              <span className="block mt-2 font-bold text-amber-300 bg-amber-950/60 border border-amber-800/60 rounded-lg py-1.5 px-3">
                {geoState.error}
              </span>
            )}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 mb-5">
            <button
              onClick={checkGeofence}
              disabled={geoState.loading}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs sm:text-sm flex items-center gap-2 transition-all active:scale-95 shadow-lg shadow-emerald-500/25 cursor-pointer"
            >
              <span>Cek Ulang Lokasi</span>
            </button>

            <button
              type="button"
              onClick={() => simulateLocation(true)}
              className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 active:bg-purple-700 text-white font-bold text-xs sm:text-sm flex items-center gap-2 transition-all active:scale-95 shadow-lg shadow-purple-600/30 cursor-pointer border border-purple-400/40"
            >
              <FlaskConical className="w-4 h-4" />
              <span>Simulasi Lokasi SMKN 21 (Dev)</span>
            </button>

            <Link
              to={backTarget}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs sm:text-sm transition-all border border-white/10"
            >
              Kembali
            </Link>
          </div>
        </div>
      )}

      {/* 8. One-Tap Keperluan Dock & Pindai Manual (Touch Target >= 48px) */}
      <div className="absolute bottom-3 sm:bottom-5 inset-x-2 sm:inset-x-6 flex flex-col items-center gap-2.5 z-20 pointer-events-auto pb-[max(0.5rem,env(safe-area-inset-bottom,0px))]">
        {/* Dock 5 Tombol Keperluan Horizontal Responsive */}
        <div className="w-full max-w-2xl bg-black/75 backdrop-blur-md p-1.5 sm:p-2 rounded-2xl border border-white/20 shadow-2xl flex items-center justify-between gap-1.5 overflow-x-auto">
          {KEPERLUAN_OPTIONS.map((item) => {
            const Icon = item.icon;
            const isSelected = keperluan === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setKeperluan(item.id);
                  if (item.id === "Lainnya") {
                    const img = webcamRef.current?.getScreenshot();
                    if (img) setCapturedImage(img);
                    setShowPopup(true);
                  }
                }}
                className={`flex-1 min-h-[52px] min-w-[68px] sm:min-w-[90px] px-2 py-1.5 rounded-xl text-center flex flex-col items-center justify-center gap-1 transition-all active:scale-95 cursor-pointer ${
                  isSelected
                    ? "bg-emerald-600 text-white font-bold shadow-lg shadow-emerald-600/40 ring-2 ring-emerald-400"
                    : "bg-white/10 hover:bg-white/20 text-slate-300 font-semibold"
                }`}
              >
                <Icon
                  className={`w-4 h-4 sm:w-5 sm:h-5 ${
                    isSelected ? "text-white" : "text-emerald-400"
                  }`}
                />
                <span className="text-[10px] sm:text-xs leading-tight line-clamp-1 truncate w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 9. Sheet: Pilih / Tulis Keperluan Kunjungan */}
      <Sheet
        isOpen={showPopup}
        onClose={() => {
          setShowPopup(false);
          setCapturedImage(null);
          setCountdown(0);
          resetLiveness();
        }}
        size="sm"
      >
        <SheetHeader
          title="Keperluan Kunjungan"
          subtitle="Pilih atau tuliskan tujuan Anda (Auto-close 30 detik)"
          icon={<BookOpen className="w-5 h-5 text-emerald-600" />}
          onClose={() => {
            setShowPopup(false);
            setCapturedImage(null);
            setCountdown(0);
            resetLiveness();
          }}
        />
        <form onSubmit={submitKunjungan}>
          <SheetBody className="space-y-3">
            {/* Option Selector Cards */}
            <div className="space-y-2">
              {KEPERLUAN_OPTIONS.map((item) => {
                const Icon = item.icon;
                const isSelected = keperluan === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setKeperluan(item.id)}
                    className={`w-full p-2.5 rounded-xl border text-left transition-all duration-150 flex items-center gap-3 cursor-pointer ${
                      isSelected
                        ? "border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/20"
                        : "border-slate-200 hover:border-slate-300 hover:bg-slate-50 bg-white"
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors ${
                        isSelected
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p
                          className={`text-xs sm:text-sm font-semibold ${
                            isSelected ? "text-emerald-950" : "text-slate-800"
                          }`}
                        >
                          {item.label}
                        </p>
                        {isSelected && (
                          <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {item.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Kolom Tulis Keperluan Khusus / Lainnya */}
            {keperluan === "Lainnya" && (
              <div className="animate-in fade-in duration-150 pt-1">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Tuliskan Keperluan Anda
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Contoh: Mengambil sertifikat, konsultasi..."
                  value={customKeperluan}
                  onChange={(e) => setCustomKeperluan(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-emerald-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 bg-emerald-50/30 text-slate-800 placeholder:text-slate-400"
                />
              </div>
            )}
          </SheetBody>
          <SheetFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setShowPopup(false);
                setCapturedImage(null);
                setCountdown(0);
                resetLiveness();
              }}
              className="w-full sm:w-auto"
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={
                loading || (keperluan === "Lainnya" && !customKeperluan.trim())
              }
              className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              <span>Konfirmasi & Simpan</span>
            </Button>
          </SheetFooter>
        </form>
      </Sheet>

      {/* Sheet Log Kunjungan Hari Ini */}
      <Sheet
        isOpen={showLogSheet}
        onClose={() => setShowLogSheet(false)}
        size="md"
      >
        <SheetHeader
          title="Log Kunjungan Hari Ini"
          subtitle={`${todayLogs.length} siswa telah melakukan absensi perpustakaan hari ini`}
          onClose={() => setShowLogSheet(false)}
        />
        <SheetBody className="space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Daftar Kunjungan ({todayLogs.length})
            </span>
            <button
              type="button"
              onClick={fetchTodayLogs}
              disabled={loadingLogs}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingLogs ? "animate-spin" : ""}`}
              />
              <span>refresh</span>
            </button>
          </div>

          {loadingLogs ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
              <p className="text-xs">Memuat data kunjungan...</p>
            </div>
          ) : todayLogs.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <BookOpen className="w-10 h-10 mx-auto mb-2 text-slate-300 stroke-1" />
              <p className="text-sm font-medium text-slate-600">
                Belum ada kunjungan hari ini
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Siswa yang melakukan scan wajah akan otomatis tercatat di sini
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
              {todayLogs.map((log: any) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-emerald-300 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-xs sm:text-sm font-bold text-slate-800 truncate">
                        {log.nama}
                      </p>
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-slate-200 text-slate-700">
                        {log.kelas}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-500">
                      <span> {log.nis}</span>
                      <span className="text-emerald-700 font-medium">
                        {log.keperluan}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="px-2 py-1 text-[11px] font-semibold rounded-lg bg-emerald-100/70 text-emerald-800">
                      {log.waktu?.slice(11, 16) || "-"} WIB
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SheetBody>
        <SheetFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowLogSheet(false)}
            className="w-full"
          >
            Tutup
          </Button>
        </SheetFooter>
      </Sheet>

      {/* Konfirmasi Logout untuk Kiosk Perpus */}
      <LogoutConfirm
        isOpen={confirmLogout}
        onClose={() => setConfirmLogout(false)}
      />
    </div>
  );
}
