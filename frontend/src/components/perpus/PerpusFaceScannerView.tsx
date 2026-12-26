import React, { useCallback, useEffect, useRef, useState } from "react";
import Webcam from "react-webcam";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Clock,
  FlaskConical,
  Loader2,
  LogOut,
  MapPin,
  PenTool,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import api from "../../services/api";
import perpusBgImg from "../../assets/perpus-bg.webp";
import perpusAnggotaImg from "../../assets/perpus-anggota.webp";
import permissionCameraImg from "../../assets/permission-camera.webp";
import permissionLocationImg from "../../assets/permission-location.webp";
import permissionOutsideImg from "../../assets/permission-outside.webp";
import loadingSearchLocationVideo from "../../assets/loading search location.webm";
import kunjunganBerhasilImg from "../../assets/kunjungan berhasil dicatat.webp";
import { useAuth } from "../../context/AuthContext";
import { SMKN21_COORDINATES, formatDistance } from "../../utils/geoUtils";
import { useLivenessDetector } from "../../hooks/useFaceScanner";
import useGeofence from "../../hooks/useGeofence";
import { getDeviceId } from "../../utils/deviceFingerprint";
import { enqueueOfflineAttendance } from "../../services/offlineQueue";
import FaceSilhouetteGuide from "../FaceSilhouetteGuide";
import type { HolidayStatusToday } from "../../types/libur";
import { KEPERLUAN_OPTIONS } from "./perpusConstants";

interface PerpusFaceScannerViewProps {
  isPerpus: boolean;
  currentTime: string;
  todayTotal: number;
  isSpecialSchoolDay: boolean;
  holidayStatus: HolidayStatusToday | null;
  playSound: (type: "success" | "error" | "shutter") => void;
  onSuccessRecorded: () => void;
  onBack: () => void;
  onOpenLog: () => void;
  onRequestLogout: () => void;
}

interface IdentifiedSiswa {
  id: number;
  nama: string;
  kelas: string;
  nis?: string;
  has_signature?: boolean;
  tanda_tangan?: string | null;
}

interface ResultInfo {
  success: boolean;
  alreadyRecorded?: boolean;
  isOfflineBuffer?: boolean;
  nama?: string;
  kelas?: string;
  keperluan?: string;
  waktu?: string;
  tandaTangan?: string | null;
  message: string;
}

type ScannerStage = "scanning" | "disambig" | "confirm" | "result";

const CONFIRM_TIMEOUT_SEC = 60;
const RESULT_AUTO_BACK_SEC = 6;
const NEXT_STUDENT_PAUSE_MS = 1400;

export default function PerpusFaceScannerView({
  isPerpus,
  currentTime,
  isSpecialSchoolDay,
  holidayStatus,
  playSound,
  onSuccessRecorded,
  onBack,
  onRequestLogout,
}: PerpusFaceScannerViewProps) {
  const { user, isSiswa } = useAuth();
  const webcamRef = useRef<Webcam | null>(null);
  const verifiedTokenRef = useRef<string | null>(null);
  const isSubmittingRef = useRef<boolean>(false);

  const [stage, setStage] = useState<ScannerStage>("scanning");
  const [loading, setLoading] = useState(false);
  const [savingOption, setSavingOption] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [readyPause, setReadyPause] = useState(false);
  const [countdown, setCountdown] = useState(3);
  const [camError, setCamError] = useState<string | null>(null);
  const [kioskCountdown, setKioskCountdown] = useState(isPerpus ? 60 : 0);

  // Tahap 2: identitas yang dikenali & tiket konfirmasi sekali pakai (atau gambar offline)
  const [identifiedSiswa, setIdentifiedSiswa] =
    useState<IdentifiedSiswa | null>(null);
  const [confirmTicket, setConfirmTicket] = useState<string | null>(null);
  const [offlineImage, setOfflineImage] = useState<string | null>(null);
  const [confirmSecondsLeft, setConfirmSecondsLeft] =
    useState(CONFIRM_TIMEOUT_SEC);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customKeperluan, setCustomKeperluan] = useState("");
  const [confirmError, setConfirmError] = useState<string | null>(null);

  // Faktor kedua jika wajah mirip lebih dari satu siswa (kembar)
  const [disambig, setDisambig] = useState<{
    ticket: string;
    digits: number;
    error?: string;
  } | null>(null);
  const [secondFactor, setSecondFactor] = useState("");

  // Tahap 3: kartu konfirmasi berhasil / sudah tercatat baru saja
  const [resultInfo, setResultInfo] = useState<ResultInfo | null>(null);
  const [resultSecondsLeft, setResultSecondsLeft] =
    useState(RESULT_AUTO_BACK_SEC);

  const {
    geoState,
    checkGeofence,
    simulateLocation,
    isGpsValid,
    isGpsWaiting,
    isGpsBlocked,
  } = useGeofence(SMKN21_COORDINATES);

  const {
    isFaceDetected,
    eyeState,
    isLiveVerified,
    livenessToken,
    isOfflineFallback,
    livenessHint,
    resetLiveness,
  } = useLivenessDetector({
    webcamRef,
    isActive:
      stage === "scanning" &&
      !loading &&
      !scanError &&
      !readyPause &&
      !camError &&
      isGpsValid,
    onLiveVerified: (token) => {
      if (token) verifiedTokenRef.current = token;
      setCountdown(0);
      playSound("shutter");
      const img = webcamRef.current?.getScreenshot();
      if (img) {
        identifyRef.current(img);
      }
    },
    pollIntervalMs: 250,
    allowOfflineFallback: true,
  });

  // Reset bersih ke mode pemindaian untuk siswa berikutnya (dengan jeda aman singkat)
  const startNextStudentScan = useCallback(
    (withBriefPause = true) => {
      setIdentifiedSiswa(null);
      setConfirmTicket(null);
      setOfflineImage(null);
      setShowCustomInput(false);
      setCustomKeperluan("");
      setConfirmError(null);
      setDisambig(null);
      setSecondFactor("");
      setResultInfo(null);
      setScanError(null);
      setSavingOption(null);
      setCountdown(3);
      verifiedTokenRef.current = null;
      if (isPerpus) setKioskCountdown(60);
      resetLiveness();
      setStage("scanning");

      if (withBriefPause) {
        setReadyPause(true);
      }
    },
    [isPerpus, resetLiveness],
  );

  // Jeda napas 1,4 detik saat berganti ke siswa berikutnya agar siswa sebelumnya sempat menepi
  useEffect(() => {
    if (!readyPause) return;
    const t = setTimeout(() => {
      setReadyPause(false);
      resetLiveness();
    }, NEXT_STUDENT_PAUSE_MS);
    return () => clearTimeout(t);
  }, [readyPause, resetLiveness]);

  // Tahap 1: Kirim foto wajah ke server untuk identifikasi dulu (BELUM menyimpan kunjungan)
  const identifyFace = useCallback(
    async (
      imageSrc: string,
      disambigOverride?: { ticket: string; secondFactor: string },
    ) => {
      if (isSubmittingRef.current || loading) return;
      isSubmittingRef.current = true;
      setLoading(true);
      setScanError(null);

      try {
        const tokenToUse = verifiedTokenRef.current || livenessToken;
        verifiedTokenRef.current = null;

        const payload: Record<string, any> = {
          identify_only: true,
          latitude: geoState.latitude,
          longitude: geoState.longitude,
          accuracy: geoState.accuracy,
          distance: geoState.distanceMeters,
          is_mock: geoState.isMock || false,
          device_id: getDeviceId(),
          client_timestamp: Date.now(),
        };

        if (disambigOverride) {
          payload.disambiguation_ticket = disambigOverride.ticket;
          payload.second_factor = disambigOverride.secondFactor;
        } else {
          payload.image = imageSrc;
          payload.liveness_token = tokenToUse;
        }

        const res = await api.post("/verify_perpus", payload);
        const data = res.data || {};

        if (disambigOverride) {
          setDisambig(null);
          setSecondFactor("");
        }

        // Jika sudah tercatat dalam jendela cooldown terakhir, langsung tampilkan kartu info (tanpa perlu pilih keperluan lagi)
        if (data.already_recorded) {
          playSound("success");
          setResultInfo({
            success: true,
            alreadyRecorded: true,
            nama: data.siswa?.nama,
            kelas: data.siswa?.kelas,
            keperluan: data.keperluan,
            waktu: data.waktu,
            tandaTangan: data.siswa?.tanda_tangan || null,
            message:
              data.message ||
              "Kunjungan Anda sudah tercatat beberapa saat lalu.",
          });
          setResultSecondsLeft(RESULT_AUTO_BACK_SEC);
          setStage("result");
          return;
        }

        // Identitas berhasil dikenali -> kamera dijeda & masuk tahap pilih keperluan
        if (data.identified && data.confirm_ticket && data.siswa) {
          setIdentifiedSiswa(data.siswa);
          setConfirmTicket(data.confirm_ticket);
          setOfflineImage(null);
          setShowCustomInput(false);
          setCustomKeperluan("");
          setConfirmError(null);
          setConfirmSecondsLeft(
            Math.min(CONFIRM_TIMEOUT_SEC, Number(data.expires_in) || 60),
          );
          setStage("confirm");
          return;
        }

        // Fallback defensif bila server merespons sukses langsung
        playSound("success");
        onSuccessRecorded();
        setResultInfo({
          success: true,
          nama: data.siswa?.nama,
          kelas: data.siswa?.kelas,
          keperluan: data.keperluan,
          waktu: data.waktu,
          tandaTangan: data.siswa?.tanda_tangan || null,
          message: data.message || "Kunjungan perpustakaan berhasil dicatat.",
        });
        setResultSecondsLeft(RESULT_AUTO_BACK_SEC);
        setStage("result");
      } catch (err: any) {
        const dd = err.response?.data;

        // Disambiguasi kembar: minta 3 digit terakhir NIS sebelum masuk pilih keperluan
        if (dd?.needs_disambiguation && dd?.ticket) {
          setDisambig({
            ticket: dd.ticket,
            digits: dd.digits || 3,
            error: dd.retry ? dd.message : undefined,
          });
          setSecondFactor("");
          setStage("disambig");
          return;
        }

        if (disambigOverride) {
          setDisambig(null);
          setSecondFactor("");
          setStage("scanning");
        }

        // Mode offline darurat: jaringan putus -> tetap jeda kamera agar siswa pilih keperluan dulu sebelum simpan ke buffer lokal
        const isNetworkOffline =
          !navigator.onLine || err.code === "ERR_NETWORK" || !err.response;
        if (isNetworkOffline && imageSrc && !disambigOverride) {
          setIdentifiedSiswa({
            id: 0,
            nama: "Mode Buffer Offline",
            kelas: "Verifikasi saat online",
          });
          setConfirmTicket(null);
          setOfflineImage(imageSrc);
          setShowCustomInput(false);
          setCustomKeperluan("");
          setConfirmError(null);
          setConfirmSecondsLeft(CONFIRM_TIMEOUT_SEC);
          setStage("confirm");
          return;
        }

        playSound("error");
        setScanError(
          dd?.message ||
            "Wajah belum dikenali. Pastikan pencahayaan cukup lalu coba lagi.",
        );
      } finally {
        setLoading(false);
        isSubmittingRef.current = false;
      }
    },
    [
      geoState.accuracy,
      geoState.distanceMeters,
      geoState.isMock,
      geoState.latitude,
      geoState.longitude,
      livenessToken,
      loading,
      onSuccessRecorded,
      playSound,
    ],
  );

  const identifyRef = useRef(identifyFace);
  useEffect(() => {
    identifyRef.current = identifyFace;
  }, [identifyFace]);

  // Hapus pesan error scan otomatis setelah 2,6 detik lalu aktifkan kembali pemindaian
  useEffect(() => {
    if (!scanError) return;
    const t = setTimeout(() => {
      setScanError(null);
      setCountdown(3);
      resetLiveness();
    }, 2600);
    return () => clearTimeout(t);
  }, [scanError, resetLiveness]);

  // Tahap 2 -> Tahap 3: Simpan kunjungan menggunakan tiket konfirmasi + keperluan terpilih
  const confirmAndSave = useCallback(
    async (chosenKeperluan: string) => {
      if (isSubmittingRef.current || loading) return;
      const finalKeperluan = chosenKeperluan.trim();
      if (!finalKeperluan) {
        setConfirmError("Tuliskan keperluan kunjungan Anda terlebih dahulu.");
        return;
      }

      isSubmittingRef.current = true;
      setLoading(true);
      setSavingOption(chosenKeperluan);
      setConfirmError(null);

      try {
        // Jalur offline buffer darurat
        if (!confirmTicket && offlineImage) {
          const saved = await enqueueOfflineAttendance({
            mode: isSiswa ? "mandiri" : "kiosk",
            image: offlineImage,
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
            setConfirmError(
              "Penyimpanan perangkat penuh atau tidak tersedia. Hubungi staf perpustakaan.",
            );
            return;
          }
          playSound("success");
          setResultInfo({
            success: true,
            isOfflineBuffer: true,
            nama: "Tersimpan di Buffer Offline",
            keperluan: finalKeperluan,
            waktu: currentTime,
            message:
              "Jaringan terputus. Foto kunjungan tersimpan lokal dan akan otomatis diverifikasi saat koneksi pulih.",
          });
          setResultSecondsLeft(RESULT_AUTO_BACK_SEC);
          setStage("result");
          return;
        }

        const res = await api.post("/verify_perpus", {
          confirm_ticket: confirmTicket,
          keperluan: finalKeperluan,
          device_id: getDeviceId(),
          client_timestamp: Date.now(),
        });
        const data = res.data || {};
        playSound("success");
        onSuccessRecorded();

        setResultInfo({
          success: true,
          alreadyRecorded: Boolean(data.already_recorded),
          nama: data.siswa?.nama || identifiedSiswa?.nama,
          kelas: data.siswa?.kelas || identifiedSiswa?.kelas,
          keperluan: data.keperluan || finalKeperluan,
          waktu: data.waktu || currentTime,
          tandaTangan:
            data.siswa?.tanda_tangan || identifiedSiswa?.tanda_tangan || null,
          message:
            data.message ||
            `Kunjungan ${identifiedSiswa?.nama || "siswa"} berhasil dicatat.`,
        });
        setResultSecondsLeft(RESULT_AUTO_BACK_SEC);
        setStage("result");
      } catch (err: any) {
        playSound("error");
        const msg =
          err?.response?.data?.message ||
          "Sesi konfirmasi kedaluwarsa atau terjadi kesalahan. Silakan pindai wajah ulang.";
        setConfirmError(msg);
      } finally {
        setLoading(false);
        setSavingOption(null);
        isSubmittingRef.current = false;
      }
    },
    [
      confirmTicket,
      currentTime,
      geoState.accuracy,
      geoState.latitude,
      geoState.longitude,
      identifiedSiswa?.kelas,
      identifiedSiswa?.nama,
      isSiswa,
      loading,
      offlineImage,
      onSuccessRecorded,
      playSound,
      user?.id,
    ],
  );

  // Timer idle 60 detik pada mode scanning kiosk (dijeda saat konfirmasi/sukses)
  useEffect(() => {
    if (!isPerpus || stage !== "scanning" || loading) return;
    if (kioskCountdown <= 0) {
      onBack();
      return;
    }
    const timer = setTimeout(() => {
      setKioskCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [kioskCountdown, isPerpus, stage, loading, onBack]);

  // Countdown otomatis pada tahap konfirmasi identitas & pilih keperluan (agar kiosk tidak macet jika ditinggal)
  useEffect(() => {
    if (stage !== "confirm" || loading) return;
    if (confirmSecondsLeft <= 0) {
      startNextStudentScan(false);
      return;
    }
    const t = setTimeout(() => setConfirmSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [stage, loading, confirmSecondsLeft, startNextStudentScan]);

  // Countdown otomatis kembali ke halaman depan pada layar sukses (6 detik, memberi jeda aman)
  useEffect(() => {
    if (stage !== "result") return;
    if (resultSecondsLeft <= 0) {
      onBack();
      return;
    }
    const t = setTimeout(() => setResultSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [stage, resultSecondsLeft, onBack]);

  // Tutup otomatis sesi disambiguasi kembar jika ditinggalkan > 80 detik
  useEffect(() => {
    if (stage !== "disambig") return;
    const t = setTimeout(() => startNextStudentScan(false), 80_000);
    return () => clearTimeout(t);
  }, [stage, startNextStudentScan]);

  const panelBackdrop =
    "fixed inset-0 h-dvh w-full bg-[#F5F8FF] flex items-center justify-center p-4 overflow-y-auto no-scrollbar select-none";
  const renderLibraryOverlayBg = () => (
    <div
      className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
      aria-hidden="true"
    >
      <img
        src={perpusBgImg}
        alt=""
        className="w-full h-full object-cover object-center"
      />
      <div className="absolute inset-0 bg-[#F5F8FF]/70 backdrop-blur-[2px]" />
    </div>
  );
  const lightCard =
    "relative z-10 w-full max-w-md space-y-5 my-auto animate-in fade-in zoom-in-95 duration-200";
  const btnPrimary =
    "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1769E8] hover:bg-[#1256C7] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(23,105,232,0.28)] transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";
  const btnOutline =
    "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-sm font-semibold text-[#101C3B] shadow-2xs transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";
  const btnDevSubtle =
    "inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/80 hover:bg-slate-100 px-3.5 py-2 text-xs font-medium text-slate-500 hover:text-slate-700 transition cursor-pointer";

  const standardKeperluan = KEPERLUAN_OPTIONS.filter((k) => k.id !== "Lainnya");

  return (
    <div className="fixed inset-0 h-dvh w-full bg-black overflow-hidden select-none">
      {camError ? (
        <div className={`${panelBackdrop} z-30`}>
          {renderLibraryOverlayBg()}
          <div className={`${lightCard} text-center`}>
            <div className="flex justify-center">
              <img
                src={permissionCameraImg}
                alt="Ilustrasi kamera tidak dapat diakses"
                className="mx-auto h-60 sm:h-82 w-auto object-contain select-none pointer-events-none"
              />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold tracking-tight text-[#101C3B]">
                Kamera Tidak Dapat Diakses
              </h2>
              <p className="text-sm leading-relaxed text-slate-600">
                {camError}. Pastikan izin kamera aktif pada browser lalu muat
                ulang halaman.
              </p>
            </div>
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className={btnPrimary}
              >
                <RefreshCw className="h-4 w-4" />
                <span>Muat Ulang Halaman</span>
              </button>
              <button type="button" onClick={onBack} className={btnOutline}>
                <span>Kembali</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <Webcam
            audio={false}
            ref={webcamRef}
            mirrored={false}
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
            className="w-full h-full object-cover scale-x-[-1]"
          />
          {stage === "scanning" && !loading && !readyPause && !scanError && (
            <div className="scanner-line" />
          )}
          {stage === "scanning" && (
            <FaceSilhouetteGuide
              isDetected={readyPause ? false : isFaceDetected}
              theme="blue"
              countdown={readyPause ? null : countdown}
              loading={loading}
              isLiveVerified={readyPause ? false : isLiveVerified}
              eyeState={readyPause ? "UNKNOWN" : eyeState}
              isOfflineFallback={isOfflineFallback}
              hint={
                readyPause
                  ? {
                      kind: "info",
                      message: "Siapkan siswa berikutnya di depan kamera...",
                    }
                  : livenessHint
              }
            />
          )}
        </>
      )}

      {/* Top Floating Bar (Saat Mode Kamera Aktif) */}
      {stage === "scanning" && !camError && (
        <div className="absolute top-3 sm:top-4 inset-x-3 sm:inset-x-6 flex items-center justify-between z-20 pointer-events-auto">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-xl bg-black/60 hover:bg-black/80 border border-white/15 text-white text-xs sm:text-sm font-semibold backdrop-blur-xs transition shadow-md cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-blue-300" />
              <span>Kembali</span>
            </button>

            {isPerpus && kioskCountdown > 0 && kioskCountdown <= 15 && (
              <div className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl bg-amber-500/90 text-slate-950 font-bold text-xs shadow-md tabular-nums">
                <span>Otomatis kembali {kioskCountdown}s</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {geoState.loading ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl bg-black/60 backdrop-blur-xs border border-white/15 text-white text-xs font-semibold">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-300" />
                <span className="hidden sm:inline">Cek GPS...</span>
              </div>
            ) : geoState.isWithinRadius ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl bg-black/60 backdrop-blur-xs border border-white/15 text-white text-xs font-semibold">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                <span className="tabular-nums">
                  {Math.round(geoState.distanceMeters || 0)}m
                </span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl bg-rose-950/80 backdrop-blur-xs border border-rose-400/50 text-rose-200 text-xs font-semibold">
                <MapPin className="w-3.5 h-3.5 text-rose-400" />
                <span>{formatDistance(geoState.distanceMeters)}</span>
              </div>
            )}

            <div className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] rounded-xl bg-black/60 backdrop-blur-xs border border-white/15 text-white text-xs sm:text-sm font-semibold tabular-nums shadow-md">
              <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
              <span>{currentTime}</span>
            </div>

            {isPerpus && (
              <button
                type="button"
                onClick={onRequestLogout}
                title="Keluar dari Kiosk Perpustakaan"
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl bg-black/60 hover:bg-rose-950/80 border border-white/15 hover:border-rose-400/50 text-white hover:text-rose-300 backdrop-blur-xs transition shadow-md cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Loading Identifikasi Wajah */}
      {stage === "scanning" && loading && (
        <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-xs flex flex-col items-center justify-center text-white gap-3 z-30 pointer-events-none p-4 text-center">
          <Loader2 className="w-10 h-10 animate-spin text-blue-400" />
          <span className="text-sm sm:text-base font-semibold tracking-wide">
            Mengenali identitas anggota sekolah...
          </span>
        </div>
      )}

      {/* Toast Error Scan Wajah */}
      {stage === "scanning" && scanError && (
        <div
          role="alert"
          className="absolute top-18 sm:top-20 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[480px] z-30 animate-in fade-in zoom-in-95 duration-200"
        >
          <div className="p-4 rounded-2xl border border-rose-200 bg-white/95 backdrop-blur-md shadow-xl flex items-start gap-3 text-slate-900">
            <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-sm text-rose-700">
                Wajah Belum Dikenali
              </p>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
                {scanError}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAHAP 2: KAMERA DIJEDA — Konfirmasi Identitas, TTD Terdaftar & Pilih Keperluan */}
      {stage === "confirm" && identifiedSiswa && (
        <div className={`${panelBackdrop} z-40`}>
          {renderLibraryOverlayBg()}
          <div className="relative z-10 w-full max-w-xl rounded-[28px] border border-[#A9C9FF]/55 bg-white p-5 sm:p-7 shadow-[0_22px_56px_rgba(23,105,232,0.15)] space-y-5 my-auto animate-in fade-in zoom-in-95 duration-200">
            {/* Baris Status Tahap + Hitung Mundur Aman */}
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-[#1769E8]">
                Pilih Keperluan
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500 tabular-nums">
                <Clock className="w-3 h-3 text-slate-400" />
                {confirmSecondsLeft}d
              </span>
            </div>

            {/* Kartu Identitas Terkonfirmasi + Preview TTD Terdaftar */}
            <div className="rounded-2xl border border-[#A9C9FF]/50 bg-[#F5F8FF] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-white border border-[#A9C9FF]/60 p-0.5 overflow-hidden shrink-0 shadow-[0_6px_16px_rgba(23,105,232,0.14)] flex items-end justify-center">
                    <img
                      src={perpusAnggotaImg}
                      alt=""
                      className="w-full h-full object-contain object-bottom mix-blend-multiply scale-110"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1769E8]">
                      {offlineImage
                        ? "Antrean Offline Darurat"
                        : "Identitas Anggota Dikenali"}
                    </p>
                    <h2 className="text-base sm:text-lg font-extrabold text-[#101C3B] truncate">
                      {identifiedSiswa.nama}
                    </h2>
                    <p className="text-xs font-medium text-slate-500 tabular-nums truncate">
                      {identifiedSiswa.kelas}
                      {identifiedSiswa.nis
                        ? ` · NIS ${identifiedSiswa.nis}`
                        : ""}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => startNextStudentScan(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 hover:text-[#101C3B] transition cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{confirmError ? "Pindai ulang" : "Bukan saya"}</span>
                </button>
              </div>

              {/* Strip TTD Digital Terdaftar Siswa */}
              {!offlineImage && (
                <div className="pt-2.5 border-t border-[#A9C9FF]/40 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#101C3B] truncate">
                        {identifiedSiswa.tanda_tangan
                          ? "TTD Digital Terdaftar"
                          : "Belum Ada TTD Terdaftar"}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {identifiedSiswa.tanda_tangan
                          ? "Otomatis digunakan sebagai bukti kunjungan perpustakaan"
                          : "Kunjungan tetap dicatat tanpa tanda tangan digital"}
                      </p>
                    </div>
                  </div>
                  {identifiedSiswa.tanda_tangan && (
                    <div className="h-10 w-24 rounded-xl border border-slate-200/90 bg-white px-2 py-1 flex items-center justify-center shrink-0 shadow-2xs">
                      <img
                        src={identifiedSiswa.tanda_tangan}
                        alt={`TTD ${identifiedSiswa.nama}`}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {confirmError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{confirmError}</span>
              </div>
            )}

            {/* Pilihan 4 Keperluan Utama (1-Tap Langsung Simpan) */}
            <div className="space-y-3">
              <p className="text-xs sm:text-sm font-semibold text-[#101C3B]">
                Ketuk keperluan kunjungan Anda untuk menyimpan presensi:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {standardKeperluan.map((item) => {
                  const Icon = item.icon;
                  const isThisSaving = savingOption === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={loading}
                      onClick={() => confirmAndSave(item.id)}
                      className="group text-left p-3.5 rounded-2xl border border-slate-200 bg-white hover:border-[#1769E8] hover:bg-[#F5F8FF] hover:shadow-xs transition-all flex items-center gap-3 cursor-pointer active:scale-[0.99] disabled:opacity-60"
                    >
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#1769E8] group-hover:bg-[#1769E8] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                        {isThisSaving ? (
                          <Loader2 className="w-5 h-5 animate-spin" />
                        ) : (
                          <Icon className="w-5 h-5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-[#101C3B] group-hover:text-[#1769E8] transition-colors truncate">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-slate-500 line-clamp-1">
                          {item.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Keperluan Lainnya */}
              {!showCustomInput ? (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setShowCustomInput(true)}
                  className="w-full p-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 hover:bg-blue-50/50 hover:border-[#1769E8]/60 text-slate-600 hover:text-[#1769E8] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Keperluan Lainnya (Tuliskan Sendiri)</span>
                </button>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    confirmAndSave(customKeperluan);
                  }}
                  className="rounded-2xl border border-[#A9C9FF] bg-[#F5F8FF]/80 p-3.5 space-y-2.5"
                >
                  <label
                    htmlFor="custom-keperluan-perpus"
                    className="block text-xs font-bold text-[#101C3B]"
                  >
                    Tuliskan Keperluan Kunjungan
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="custom-keperluan-perpus"
                      type="text"
                      required
                      autoFocus
                      maxLength={120}
                      placeholder="Contoh: Konsultasi pustakawan, mencetak tugas..."
                      value={customKeperluan}
                      onChange={(e) => setCustomKeperluan(e.target.value)}
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#101C3B] placeholder:text-slate-400 focus:border-[#1769E8] focus:ring-2 focus:ring-blue-100 focus:outline-hidden"
                    />
                    <button
                      type="submit"
                      disabled={loading || !customKeperluan.trim()}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1769E8] hover:bg-[#1256C7] text-white text-sm font-semibold shadow-2xs transition cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>Simpan</span>
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div className="pt-1 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
              <span>Kamera dijeda sementara</span>
              <button
                type="button"
                disabled={loading}
                onClick={onBack}
                className="font-semibold text-slate-500 hover:text-[#101C3B] cursor-pointer shrink-0 ml-3"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAHAP 3: KARTU KONFIRMASI SUKSES / SUDAH TERCATAT (KAMERA TETAP DIJEDA) */}
      {stage === "result" && resultInfo && (
        <div className={`${panelBackdrop} z-50`}>
          {renderLibraryOverlayBg()}
          <div className={lightCard}>
            <div className="text-center space-y-2.5">
              {resultInfo.alreadyRecorded || resultInfo.isOfflineBuffer ? (
                <div className="mx-auto flex h-15 w-15 items-center justify-center rounded-2xl border border-amber-200/80 bg-amber-50 text-amber-600">
                  <Clock className="h-8 w-8" />
                </div>
              ) : (
                <div className="flex justify-center">
                  <img
                    src={kunjunganBerhasilImg}
                    alt="Ilustrasi kunjungan berhasil dicatat"
                    className="mx-auto h-36 sm:h-44 w-auto object-contain select-none pointer-events-none"
                  />
                </div>
              )}

              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#101C3B]">
                {resultInfo.nama || "Anggota Perpustakaan"}
              </h2>

              <p className="text-xs sm:text-sm leading-relaxed text-slate-600">
                {resultInfo.alreadyRecorded
                  ? "Presensi kunjungan Anda baru saja tercatat, tidak perlu memindai ulang."
                  : resultInfo.isOfflineBuffer
                    ? resultInfo.message
                    : "Selamat membaca dan belajar di Perpustakaan SMKN 21 Jakarta."}
              </p>
            </div>

            <dl className="divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 bg-[#F5F8FF]/80 text-xs sm:text-sm overflow-hidden">
              {resultInfo.kelas && (
                <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                  <dt className="text-slate-500">Kelas</dt>
                  <dd className="font-semibold text-[#101C3B]">
                    {resultInfo.kelas}
                  </dd>
                </div>
              )}
              {resultInfo.keperluan && (
                <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                  <dt className="text-slate-500">Keperluan</dt>
                  <dd className="font-semibold text-[#1769E8] text-right">
                    {resultInfo.keperluan}
                  </dd>
                </div>
              )}
              {resultInfo.waktu && (
                <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                  <dt className="text-slate-500">Waktu Kunjungan</dt>
                  <dd className="font-semibold tabular-nums text-[#101C3B]">
                    {resultInfo.waktu}
                  </dd>
                </div>
              )}
              {resultInfo.tandaTangan && (
                <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                  <dt className="text-slate-500 inline-flex items-center gap-1.5">
                    <span>TTD Terdaftar</span>
                  </dt>
                  <dd>
                    <div className="h-9 w-22 rounded-lg border border-slate-200 bg-white px-1.5 py-0.5 flex items-center justify-center">
                      <img
                        src={resultInfo.tandaTangan}
                        alt={`TTD ${resultInfo.nama || "Anggota"}`}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  </dd>
                </div>
              )}
            </dl>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => startNextStudentScan(true)}
                className={btnPrimary}
              >
                <Users className="w-4 h-4" />
                <span>Scan Siswa Berikutnya</span>
              </button>
              <button type="button" onClick={onBack} className={btnOutline}>
                <span>Selesai &amp; Kembali ({resultSecondsLeft}d)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Disambiguasi Kembar (Faktor Kedua 3 Digit Terakhir NIS) */}
      {stage === "disambig" && disambig && (
        <div className={`${panelBackdrop} z-50`}>
          {renderLibraryOverlayBg()}
          <form
            className={lightCard}
            onSubmit={(e) => {
              e.preventDefault();
              if (secondFactor.length >= disambig.digits && !loading) {
                identifyFace("", {
                  ticket: disambig.ticket,
                  secondFactor,
                });
              }
            }}
          >
            <div className="text-center space-y-2.5">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-200/80 bg-amber-50 text-amber-600">
                <ShieldCheck className="h-7 w-7" />
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-0.5 text-xs font-semibold text-amber-700">
                Verifikasi Identitas
              </span>
              <h2 className="text-xl font-bold tracking-tight text-[#101C3B]">
                Konfirmasi {disambig.digits} Digit Terakhir NIS
              </h2>
              <p className="text-sm leading-relaxed text-slate-600">
                Wajah terdeteksi mirip lebih dari satu siswa. Masukkan{" "}
                {disambig.digits} digit terakhir NIS Anda untuk melanjutkan.
              </p>
              {disambig.error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-left text-xs font-medium text-rose-700"
                >
                  {disambig.error}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="perpus-second-factor"
                className="mb-1.5 block text-xs font-semibold text-slate-600"
              >
                {disambig.digits} Digit Terakhir NIS
              </label>
              <input
                id="perpus-second-factor"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                autoFocus
                maxLength={8}
                value={secondFactor}
                onChange={(e) =>
                  setSecondFactor(e.target.value.replace(/\D/g, ""))
                }
                placeholder="Contoh: 123"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-3 text-center text-2xl font-bold tabular-nums tracking-widest text-[#101C3B] focus:border-[#1769E8] focus:bg-white focus:ring-2 focus:ring-blue-100 focus:outline-hidden transition-all"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => startNextStudentScan(true)}
                disabled={loading}
                className={btnOutline}
              >
                <span>Batal</span>
              </button>
              <button
                type="submit"
                disabled={loading || secondFactor.length < disambig.digits}
                className={btnPrimary}
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Lanjutkan</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Menunggu GPS */}
      {isGpsWaiting && stage === "scanning" && (
        <div className={`${panelBackdrop} z-40`}>
          {renderLibraryOverlayBg()}
          <div className={lightCard}>
            <div className="text-center space-y-2.5">
              <div className="flex justify-center">
                <video
                  src={loadingSearchLocationVideo}
                  autoPlay
                  loop
                  muted
                  playsInline
                  disablePictureInPicture
                  aria-hidden="true"
                  className="mx-auto h-36 sm:h-44 w-auto object-contain select-none pointer-events-none"
                />
              </div>
              <h2 className="text-xl font-bold tracking-tight text-[#101C3B]">
                Mencari Sinyal GPS
              </h2>
              <p className="text-sm leading-relaxed text-slate-600">
                Presensi wajah perpustakaan memastikan perangkat berada di
                lingkungan SMKN 21 Jakarta. Pastikan izin lokasi browser aktif.
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <button type="button" onClick={onBack} className={btnOutline}>
                <span>Kembali</span>
              </button>
              <button
                type="button"
                onClick={() => simulateLocation(true)}
                className={btnDevSubtle}
              >
                <FlaskConical className="h-3.5 w-3.5 text-slate-400" />
                <span>Mode Dev: Simulasi Lokasi SMKN 21</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Di Luar Radius GPS / Akses Lokasi Diperlukan */}
      {isGpsBlocked && stage === "scanning" && (
        <div className={`${panelBackdrop} z-40`}>
          {renderLibraryOverlayBg()}
          <div className={lightCard}>
            <div className="text-center space-y-2.5">
              <div className="flex justify-center">
                <img
                  src={
                    geoState.error
                      ? permissionLocationImg
                      : permissionOutsideImg
                  }
                  alt={
                    geoState.error
                      ? "Ilustrasi akses lokasi diperlukan"
                      : "Ilustrasi di luar lingkungan SMKN 21"
                  }
                  className="mx-auto h-60 sm:h-82 w-auto object-contain select-none pointer-events-none"
                />
              </div>

              <h2 className="text-xl font-bold tracking-tight text-[#101C3B]">
                {geoState.error
                  ? "Akses Lokasi Diperlukan"
                  : "Di Luar Lingkungan SMKN 21"}
              </h2>

              <p className="text-sm leading-relaxed text-slate-600">
                Presensi wajah perpustakaan hanya dapat dilakukan di lingkungan
                SMKN 21 Jakarta.
              </p>
            </div>

            {(geoState.distanceMeters != null || geoState.error) && (
              <div
                className={`rounded-xl border px-3.5 py-3 text-xs leading-relaxed flex items-start gap-2.5 ${
                  geoState.error
                    ? "border-amber-200 bg-amber-50/70 text-amber-900"
                    : "border-rose-200 bg-rose-50/70 text-rose-900"
                }`}
              >
                <AlertTriangle
                  className={`h-4 w-4 shrink-0 mt-0.5 ${
                    geoState.error ? "text-amber-600" : "text-rose-600"
                  }`}
                />
                <div className="space-y-0.5">
                  {geoState.distanceMeters != null && (
                    <p className="font-semibold">
                      Jarak perangkat saat ini ~
                      {formatDistance(geoState.distanceMeters)} dari sekolah.
                    </p>
                  )}
                  {geoState.error && (
                    <p className="font-medium">{geoState.error}</p>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={checkGeofence}
                disabled={geoState.loading}
                className={btnPrimary}
              >
                {geoState.loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                <span>
                  {geoState.loading ? "Mengecek Lokasi..." : "Cek Ulang Lokasi"}
                </span>
              </button>

              <button type="button" onClick={onBack} className={btnOutline}>
                <span>Kembali</span>
              </button>

              <button
                type="button"
                onClick={() => simulateLocation(true)}
                className={btnDevSubtle}
              >
                <FlaskConical className="h-3.5 w-3.5 text-slate-400" />
                <span>Mode Dev: Simulasi Lokasi SMKN 21</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
