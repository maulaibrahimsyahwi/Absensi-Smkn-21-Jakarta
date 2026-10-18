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
  Clock,
  MapPin,
  Navigation,
  AlertTriangle,
  GraduationCap,
  Sun,
  Flag,
  FileText,
  Volume2,
  VolumeX,
  ShieldAlert,
  CloudOff,
  Stethoscope,
  FlaskConical,
} from "lucide-react";
import FaceSilhouetteGuide from "../components/FaceSilhouetteGuide";
import { useAuth } from "../context/AuthContext";
import { SMKN21_COORDINATES, formatDistance } from "../utils/geoUtils";
import { useAudioFeedback, useLivenessDetector } from "../hooks/useFaceScanner";
import useGeofence from "../hooks/useGeofence";
import ModalPreviewSuratEdaran from "../components/libur/ModalPreviewSuratEdaran";
import { getDeviceId } from "../utils/deviceFingerprint";
import {
  speakAttendanceSuccess,
  speakMismatchWarning,
  speakTimeTamperedWarning,
  speakProxyWarning,
  speakIndonesian,
  isVoiceMuted,
  toggleVoiceMuted,
} from "../utils/voiceFeedback";
import {
  enqueueOfflineAttendance,
  getOfflineQueue,
  syncOfflineQueueToServer,
  setServerTimeAnchor,
} from "../services/offlineQueue";
import OfflineQueueModal from "../components/common/OfflineQueueModal";
import BiometricPrivacyModal from "../components/common/BiometricPrivacyModal";
import useWakeLock from "../hooks/useWakeLock";

interface AttendanceResult {
  success: boolean;
  message: string;
  is_flagged_proxy?: boolean;
  proxy_note?: string;
  is_medical_exempt?: boolean;
  isOfflineBuffer?: boolean;
  nama?: string;
  kelas?: string;
  statusKehadiran?: string;
  waktuAbsen?: string;
}

export default function AbsensiHarian(): React.JSX.Element {
  const { user, isSiswa, isPiket, isAdmin } = useAuth();
  const backTarget = isPiket
    ? "/portal-piket"
    : isAdmin
      ? "/portal-admin"
      : isSiswa
        ? "/portal-siswa"
        : "/";
  const webcamRef = useRef<Webcam | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AttendanceResult | null>(null);
  const [currentTime, setCurrentTime] = useState("");
  const [countdown, setCountdown] = useState(3);
  const [attendanceToday, setAttendanceToday] = useState<any | null>(null);
  const [isPjjActive, setIsPjjActive] = useState(false);
  const [pjjKeterangan, setPjjKeterangan] = useState("");
  const [showSuratPreview, setShowSuratPreview] = useState(false);
  const [mutedVoice, setMutedVoice] = useState(isVoiceMuted());
  const [offlineQueueCount, setOfflineQueueCount] = useState(
    getOfflineQueue().length,
  );
  const [showOfflineModal, setShowOfflineModal] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [isTimeTampered, setIsTimeTampered] = useState(false);
  const [timeDriftSeconds, setTimeDriftSeconds] = useState(0);
  const [camError, setCamError] = useState<string | null>(null);

  useWakeLock();
  const { playSound } = useAudioFeedback();

  // Dengarkan event sinkronisasi offline PWA Background Sync secara real-time
  useEffect(() => {
    const handleQueued = () => setOfflineQueueCount(getOfflineQueue().length);
    const handleSynced = () => setOfflineQueueCount(getOfflineQueue().length);
    const handleCleared = () => setOfflineQueueCount(0);

    window.addEventListener("offline-attendance-queued", handleQueued);
    window.addEventListener("offline-attendance-synced", handleSynced);
    window.addEventListener("offline-attendance-cleared", handleCleared);

    return () => {
      window.removeEventListener("offline-attendance-queued", handleQueued);
      window.removeEventListener("offline-attendance-synced", handleSynced);
      window.removeEventListener("offline-attendance-cleared", handleCleared);
    };
  }, []);

  // Pengecekan Presensi & Status Operasional Hari Ini (Hari Sekolah, Libur, Sudah Absen)
  useEffect(() => {
    const checkTodayAttendance = async () => {
      try {
        const params: Record<string, any> = {};
        if (isSiswa && user?.id) {
          params.siswa_id = user.id;
        }
        const res = await api.get("/presensi/status_today", { params });
        if (res.data) {
          setAttendanceToday(res.data);
          if (res.data.server_timestamp) {
            setServerTimeAnchor(res.data.server_timestamp);
            const serverMs = new Date(res.data.server_timestamp).getTime();
            const localMs = Date.now();
            const driftSec = Math.abs(localMs - serverMs) / 1000;
            if (driftSec > 120) {
              setIsTimeTampered(true);
              setTimeDriftSeconds(Math.round(driftSec));
              speakTimeTamperedWarning();
            } else {
              setIsTimeTampered(false);
            }
          }
        }
      } catch (err) {
        // Lanjutkan jika ada kendala jaringan sesaat
      }
    };
    checkTodayAttendance();
  }, [isSiswa, user]);

  // Cek Status Kebijakan PJJ (Pembelajaran Jarak Jauh) atau Kiosk Mode
  useEffect(() => {
    const checkPjj = async () => {
      try {
        if (isSiswa && user?.id) {
          const res = await api.get("/pjj/cek_siswa", {
            params: { siswa_id: user.id, kelas: user.kelas || "" },
          });
          if (res.data && res.data.is_pjj) {
            setIsPjjActive(true);
            setPjjKeterangan(res.data.keterangan || "Mode PJJ Aktif");
          }
        } else if (!isSiswa) {
          // Kiosk mode untuk Admin / Guru Piket: radius GPS otomatis dibebaskan
          setIsPjjActive(true);
          setPjjKeterangan("Kiosk Mode Operator");
        }
      } catch (err) {
        // Abaikan jika endpoint gagal
      }
    };
    checkPjj();
  }, [isSiswa, user]);

  // GPS Geofence Hook (SMKN 21)
  const {
    geoState,
    checkGeofence,
    simulateLocation,
    isGpsValid,
    isGpsWaiting,
    isGpsBlocked,
  } = useGeofence(SMKN21_COORDINATES);

  // Jika sedang PJJ atau Kiosk Mode, validitas GPS otomatis terpenuhi
  const effectiveGpsValid = isGpsValid || isPjjActive;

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
  const isSpecialSchoolDay = Boolean(attendanceToday?.is_special_school_day);
  const isHoliday = Boolean(attendanceToday?.is_holiday);
  // Presensi ditutup jika hari libur resmi, ATAU akhir pekan (kecuali ada kegiatan masuk khusus)
  const isAttendanceClosed = isHoliday || (isRawWeekend && !isSpecialSchoolDay);

  // Status Dispensasi Khusus Medis Biometrik (Misal cedera atau perban wajah)
  const isMedicalExempt = Boolean(
    user?.is_medical_exempt ||
    (user?.medical_exemption_until &&
      new Date(user.medical_exemption_until + "T23:59:59") >= new Date()),
  );

  // Liveness Detection Adaptif & Anti-DDoS Polling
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
      !isAttendanceClosed &&
      !loading &&
      !result &&
      effectiveGpsValid &&
      (!isSiswa || !attendanceToday?.already_attended),
    onLiveVerified: (token) => {
      if (token) verifiedTokenRef.current = token;
      setCountdown(0);
      // Eksekusi pemotretan otomatis pasca-kedipan valid
      captureRef.current();
    },
    pollIntervalMs: 250,
  });

  const isReadyForCapture =
    isLiveVerified || isMedicalExempt || isOfflineFallback;

  const captureAndVerify = useCallback(async () => {
    if (isSubmittingRef.current || loading) return;
    if (isAttendanceClosed) return;
    if (!effectiveGpsValid) return;
    if (isSiswa && attendanceToday?.already_attended) return;
    if (isTimeTampered) {
      speakTimeTamperedWarning();
      setResult({
        success: false,
        message: `Presensi Ditolak: Jam HP Anda tidak akurat (selisih ~${timeDriftSeconds}s). Aktifkan 'Set Waktu Otomatis' (NTP) di pengaturan HP Anda.`,
      });
      return;
    }
    if (!webcamRef.current) return;
    playSound("shutter");
    const imageSrc = webcamRef.current.getScreenshot();
    if (!imageSrc) {
      setResult({
        success: false,
        message: "Kamera belum siap mengambil gambar. Menyiapkan ulang...",
      });
      return;
    }

    isSubmittingRef.current = true;
    setLoading(true);
    try {
      const tokenToUse = verifiedTokenRef.current || livenessToken;
      verifiedTokenRef.current = null; // Segera kosongkan agar token sekali pakai tidak terkirim dua kali

      const payload = {
        image: imageSrc,
        latitude: geoState.latitude,
        longitude: geoState.longitude,
        accuracy: geoState.accuracy,
        is_mock: geoState.isMock,
        gps_samples: geoState.gpsSamples || null,
        expected_siswa_id: isSiswa ? user?.id : null,
        liveness_token: tokenToUse,
        device_id: getDeviceId(),
        client_timestamp: Date.now(),
      };

      const res = await api.post("/verify_harian", payload);
      const studentName =
        res.data?.siswa?.nama || res.data?.nama || user?.nama || "Siswa";
      const studentKelas = res.data?.siswa?.kelas || user?.kelas || "";
      const status = res.data?.status || "Tepat Waktu";
      const isLate = status.toLowerCase().includes("terlambat");

      if (isLate) {
        playSound("late");
      } else {
        playSound("success");
      }
      if ("vibrate" in navigator) navigator.vibrate(40);

      if (res.data?.is_flagged_proxy) {
        speakProxyWarning();
      } else {
        speakAttendanceSuccess(studentName, status);
      }

      const waktuFormatted = new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      setResult({
        success: true,
        is_flagged_proxy: res.data?.is_flagged_proxy,
        proxy_note: res.data?.proxy_note,
        is_medical_exempt: res.data?.is_medical_exempt,
        nama: studentName,
        kelas: studentKelas,
        statusKehadiran: status,
        waktuAbsen: waktuFormatted,
        message: !isSiswa
          ? `Presensi Berhasil: ${studentName} ${studentKelas ? `(${studentKelas})` : ""}. Silakan siswa berikutnya.`
          : res.data?.message || "Presensi berhasil dicatat!",
      });

      if (isSiswa) {
        setAttendanceToday({
          already_attended: true,
          data: {
            waktu: waktuFormatted,
            status: status,
            nama: user?.nama,
          },
        });
      }

      // Kiosk auto-reset: Pangkas ke 1.6 detik untuk mode Kiosk/Piket agar antrean 1.000 siswa bergerak cepat tanpa jeda panjang
      const resetDelayMs = !isSiswa ? 1600 : 3200;
      setTimeout(() => {
        setResult(null);
        setCountdown(3);
        verifiedTokenRef.current = null;
        resetLiveness();
      }, resetDelayMs);
    } catch (err: any) {
      playSound("error");
      if ("vibrate" in navigator) navigator.vibrate([60, 40, 60]);

      // Deteksi Kegagalan Jaringan / Listrik Padam (Offline Emergency Buffer)
      const isNetworkOffline =
        !navigator.onLine || err.code === "ERR_NETWORK" || !err.response;
      if (isNetworkOffline) {
        const saved = await enqueueOfflineAttendance({
          mode: isSiswa ? "mandiri" : "kiosk",
          image: imageSrc,
          latitude: geoState.latitude,
          longitude: geoState.longitude,
          accuracy: geoState.accuracy,
          expected_siswa_id: isSiswa ? (user?.id ?? null) : null,
          device_id: getDeviceId(),
        });
        if (!saved) {
          setResult({
            success: false,
            message:
              "Penyimpanan perangkat penuh atau tidak tersedia. Presensi belum tersimpan, hubungi guru piket.",
          });
          return;
        }
        setOfflineQueueCount(getOfflineQueue().length);
        speakIndonesian(
          "Koneksi terputus. Presensi dan foto tersimpan di buffer lokal kiosk.",
        );
        const waktuFormatted = new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });
        setResult({
          success: true,
          isOfflineBuffer: true,
          nama: isSiswa ? user?.nama || "Siswa" : "Mode Kiosk Siswa",
          kelas: isSiswa ? user?.kelas || "-" : "Offline Buffer",
          statusKehadiran: "Buffer Offline",
          waktuAbsen: waktuFormatted,
          message:
            "Jaringan Terputus: Bukti foto tersimpan di Buffer Darurat. Verifikasi pengenalan wajah akan otomatis dijalankan ke server saat jaringan pulih.",
        });
        const resetDelayMs = !isSiswa ? 1600 : 3200;
        setTimeout(() => {
          setResult(null);
          setCountdown(3);
          resetLiveness();
        }, resetDelayMs);
        return;
      }

      if (err.response?.data?.time_tampered) {
        speakTimeTamperedWarning();
      } else {
        speakMismatchWarning();
      }

      if (err.response?.data?.already_attended) {
        const studentInfo =
          err.response.data.siswa?.nama || err.response.data.nama || "";
        const kelasInfo = err.response.data.siswa?.kelas
          ? `(${err.response.data.siswa.kelas})`
          : "";
        if (isSiswa) {
          setAttendanceToday({
            already_attended: true,
            data: {
              waktu: err.response.data.waktu || "-",
              status: err.response.data.status || "Hadir",
              nama: user?.nama,
            },
          });
        }
        setResult({
          success: true,
          message: !isSiswa
            ? `Siswa ${studentInfo} ${kelasInfo} sudah tercatat hadir hari ini pukul ${err.response.data.waktu || "-"}.`
            : err.response.data.message ||
              "Anda sudah melakukan presensi hari ini.",
        });
      } else {
        setResult({
          success: false,
          message:
            err.response?.data?.message ||
            "Wajah tidak cocok atau belum terdaftar. Menyiapkan pemindaian ulang...",
        });
      }
      setTimeout(() => {
        setResult(null);
        setCountdown(3);
        resetLiveness();
      }, 3500);
    } finally {
      setLoading(false);
      isSubmittingRef.current = false;
    }
  }, [
    webcamRef,
    effectiveGpsValid,
    geoState,
    isSiswa,
    user,
    attendanceToday,
    playSound,
    resetLiveness,
    isTimeTampered,
    timeDriftSeconds,
    isAttendanceClosed,
    livenessToken,
    loading,
  ]);

  const captureRef = useRef<() => Promise<void>>(() => Promise.resolve());
  captureRef.current = captureAndVerify;

  // 2. Countdown Timer: Otomatis memicu pemotretan untuk dispensasi medis biometrik atau fallback offline
  useEffect(() => {
    if (
      isAttendanceClosed ||
      loading ||
      result ||
      !effectiveGpsValid ||
      !isReadyForCapture ||
      (isSiswa && attendanceToday?.already_attended)
    ) {
      if (!isReadyForCapture) setCountdown(3);
      return;
    }

    // Jika kedipan liveness berhasil, onLiveVerified telah memicu pemotretan secara langsung.
    // Cegah countdown memicu request duplikat kedua yang menghabiskan token liveness!
    if (isLiveVerified) {
      return;
    }

    if (countdown <= 0) {
      captureRef.current();
      return;
    }

    const timer = setInterval(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [
    isAttendanceClosed,
    countdown,
    isReadyForCapture,
    isLiveVerified,
    loading,
    result,
    effectiveGpsValid,
    isSiswa,
    attendanceToday?.already_attended,
  ]);

  // Hari Libur atau Akhir Pekan: Presensi Ditutup
  if (isAttendanceClosed) {
    const namaHariIni =
      attendanceToday?.hari ||
      new Date().toLocaleDateString("id-ID", { weekday: "long" });
    const isSemesterBreak =
      attendanceToday?.holiday_info?.kategori === "libur_semester";

    return (
      <div className="fixed inset-0 w-screen h-screen bg-slate-950 flex items-center justify-center p-4 select-none z-50">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 text-center space-y-5 shadow-2xl animate-in fade-in zoom-in-95">
          <div
            className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto shadow-lg ${
              isHoliday
                ? isSemesterBreak
                  ? "bg-purple-500/15 border border-purple-500/30 text-purple-400 shadow-purple-500/10"
                  : "bg-rose-500/15 border border-rose-500/30 text-rose-400 shadow-rose-500/10"
                : "bg-amber-500/15 border border-amber-500/30 text-amber-400 shadow-amber-500/10"
            }`}
          >
            {isHoliday ? (
              <Sun className="w-8 h-8" />
            ) : (
              <Clock className="w-8 h-8" />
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
                ? attendanceToday?.holiday_name || "Hari Libur Sekolah"
                : `Hari Libur Akhir Pekan (${namaHariIni})`}
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              {isHoliday
                ? attendanceToday?.message ||
                  attendanceToday?.holiday_info?.keterangan ||
                  "Hari ini operasional presensi sekolah diliburkan sesuai kalender akademik"
                : "Sistem presensi harian SMKN 21 Jakarta hanya digunakan pada hari sekolah aktif (Senin s/d Jumat)"}
            </p>
            <p className="text-xs text-slate-400">
              {isHoliday
                ? "Siswa tidak perlu melakukan scan presensi kehadiran hari ini"
                : "Presensi kehadiran akan dibuka kembali pada hari Senin pukul 05:00 WIB"}
            </p>
            {attendanceToday?.holiday_info?.lampiran_surat && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowSuratPreview(true)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 hover:text-white border border-purple-500/40 font-bold rounded-xl transition-all text-xs cursor-pointer shadow-xs"
                >
                  <FileText className="w-4 h-4 text-purple-400" />
                  <span>Lihat Surat Edaran Resmi</span>
                </button>
              </div>
            )}
          </div>
          <div className="pt-2">
            <Link
              to={backTarget}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold rounded-xl shadow-lg shadow-blue-500/25 transition-all text-sm"
            >
              <span>Kembali</span>
            </Link>
          </div>
        </div>

        <ModalPreviewSuratEdaran
          isOpen={showSuratPreview}
          onClose={() => setShowSuratPreview(false)}
          suratData={attendanceToday?.holiday_info}
        />
      </div>
    );
  }

  // Siswa Alumni: Blokir akses ke presensi harian mandiri
  if (isSiswa && user?.status === "Alumni") {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-slate-800/90 backdrop-blur-md border border-slate-700/80 rounded-3xl p-6 sm:p-8 text-center shadow-2xl space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-400 shadow-inner">
            <GraduationCap className="w-8 h-8" />
          </div>
          <div>
            <span className="inline-block px-3 py-1 bg-amber-500/20 text-amber-300 text-xs font-bold rounded-full uppercase tracking-wider mb-2 border border-amber-500/30">
              Status: Alumni / Lulus
            </span>
            <h2 className="text-xl font-bold text-white">
              Akses Presensi Tidak Tersedia
            </h2>
            <p className="text-sm text-slate-300 mt-2 leading-relaxed">
              Halo, <strong>{user?.nama}</strong>. Akun Anda telah resmi
              berstatus sebagai Alumni SMKN 21 Jakarta. Siswa yang telah lulus
              tidak lagi memiliki kewajiban presensi harian sekolah.
            </p>
          </div>
          <div className="pt-2">
            <Link
              to={"/portal-siswa"}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold rounded-xl shadow-lg shadow-blue-500/25 transition-all text-sm"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali ke Portal Siswa
            </Link>
          </div>
        </div>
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
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-lg transition"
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
      ) : (
        <>
          {/* 1. Kamera Fullscreen Memenuhi Layar */}
          <Webcam
            audio={false}
            ref={webcamRef}
            mirrored={true}
            screenshotFormat="image/jpeg"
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
          {!isLiveVerified && !loading && <div className="scanner-line"></div>}

          {/* 3. Presisi Siluet Kontur Wajah Manusia */}
          <FaceSilhouetteGuide
            isDetected={isFaceDetected}
            theme="blue"
            countdown={countdown}
            loading={loading}
            isLiveVerified={isLiveVerified}
            eyeState={eyeState}
            isOfflineFallback={isOfflineFallback}
          />
        </>
      )}

      {/* 4. Top Floating Bar (WCAG 2.1 SC 2.5.5 >= 48x48px Touch Targets) */}
      <div className="absolute top-2 sm:top-4 inset-x-3 sm:inset-x-6 flex items-center justify-between z-20 pointer-events-auto pt-[max(0.5rem,env(safe-area-inset-top,0px))]">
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

        <div className="flex items-center gap-2">
          {/* Tombol Suara Konfirmasi */}
          <button
            type="button"
            onClick={() => {
              const nextMuted = toggleVoiceMuted();
              setMutedVoice(nextMuted);
            }}
            title={
              mutedVoice
                ? "Suara konfirmasi dimatikan (Klik untuk aktifkan)"
                : "Suara konfirmasi gerbang aktif (Klik untuk matikan)"
            }
            className={`p-3 min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl sm:rounded-2xl border backdrop-blur-md transition-all shadow-md active:scale-95 text-xs font-bold ${
              mutedVoice
                ? "bg-rose-950/70 border-rose-500/40 text-rose-300"
                : "bg-blue-950/70 border-blue-500/40 text-blue-300"
            }`}
          >
            {mutedVoice ? (
              <VolumeX className="w-5 h-5" />
            ) : (
              <Volume2 className="w-5 h-5 animate-pulse" />
            )}
          </button>

          {/* Tombol Buka Modal Antrean Offline Kiosk Buffer jika ada data */}
          {offlineQueueCount > 0 && (
            <button
              type="button"
              onClick={() => setShowOfflineModal(true)}
              title="Ada presensi darurat tersimpan di buffer lokal kiosk. Klik untuk melihat & menyinkronkan."
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[48px] rounded-xl sm:rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md transition-all active:scale-95 animate-pulse cursor-pointer shrink-0"
            >
              <CloudOff className="w-4 h-4 shrink-0" />
              <span>
                <span className="hidden sm:inline">Buffer </span>Offline (
                {offlineQueueCount})
              </span>
            </button>
          )}

          {/* Developer GPS Simulation Button */}
          <button
            type="button"
            onClick={() => simulateLocation(!geoState.isWithinRadius)}
            title="Toggle Simulasi Lokasi SMKN 21 (Developer Test)"
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 min-h-[48px] rounded-xl backdrop-blur-md border text-xs font-bold transition active:scale-95 cursor-pointer shadow-md ${
              geoState.simulated
                ? "bg-purple-950/80 border-purple-400 text-purple-200 hover:bg-purple-900/90"
                : "bg-black/60 hover:bg-purple-950/50 border-white/20 hover:border-purple-400/50 text-purple-300"
            }`}
          >
            <FlaskConical className="w-4 h-4 text-purple-400 shrink-0" />
            <span className="hidden sm:inline">
              {geoState.simulated
                ? geoState.isWithinRadius
                  ? "Dev: SMKN 21"
                  : "Dev: Luar"
                : "Simulasi GPS"}
            </span>
            <span className="sm:hidden">Dev</span>
          </button>

          <div className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[48px] rounded-xl bg-black/60 backdrop-blur-md border border-white/20 text-slate-300 text-xs font-semibold shadow-lg">
            <Clock className="w-4 h-4 text-blue-400" />
            <span>
              {attendanceToday?.jam_buka || "05:00"} -{" "}
              {attendanceToday?.jam_batas || "06:30"} WIB
              {attendanceToday?.mode_darurat ? " (Darurat)" : ""}
            </span>
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[48px] rounded-xl bg-black/60 backdrop-blur-md border border-white/20 text-white text-xs font-semibold shadow-lg">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse"></span>
            <span className="font-bold text-xs sm:text-sm text-blue-300">
              {currentTime || "00:00:00 WIB"}
            </span>
          </div>
        </div>
      </div>

      {/* Banner Peringatan Manipulasi Jam HP */}
      {isTimeTampered && (
        <div className="absolute top-16 sm:top-18 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-30 flex justify-center animate-in fade-in">
          <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-rose-600/95 border border-rose-400 text-white font-bold text-xs shadow-2xl backdrop-blur-md max-w-md text-center">
            <ShieldAlert className="w-5 h-5 text-white shrink-0 animate-bounce" />
            <span>
              Jam HP Tidak Sinkron ({timeDriftSeconds} detik)! Harap aktifkan
              "Waktu Otomatis" di setelan HP sebelum presensi.
            </span>
          </div>
        </div>
      )}

      {/* Banner Notifikasi Khusus jika Hari Masuk Khusus */}
      {isSpecialSchoolDay && !result && (
        <div className="absolute top-16 sm:top-18 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-20 pointer-events-none flex justify-center animate-in fade-in">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-amber-500/90 border border-amber-400 text-slate-950 font-bold text-xs shadow-xl backdrop-blur-md">
            <Flag className="w-4 h-4 text-slate-950 shrink-0" />
            <span>
              Kegiatan Khusus:{" "}
              {attendanceToday?.holiday_name || "Wajib Masuk Sekolah"}
            </span>
          </div>
        </div>
      )}

      {/* Banner Notifikasi Dispensasi Medis Biometrik Aktif */}
      {isMedicalExempt && !result && (
        <div className="absolute top-16 sm:top-18 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-20 flex justify-center animate-in fade-in">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-emerald-600/95 border border-emerald-400 text-white font-bold text-xs shadow-xl backdrop-blur-md">
            <Stethoscope className="w-4 h-4 text-emerald-200 shrink-0" />
            <span>
              Dispensasi Medis Biometrik:{" "}
              {user?.medical_exemption_alasan || "Cedera/Perban Wajah"} (Kedipan
              Dibypass)
            </span>
          </div>
        </div>
      )}

      {/* 5. Loading Indicator Saat Memverifikasi */}
      {loading && (
        <div className="absolute inset-0 bg-black/75 backdrop-blur-xs flex flex-col items-center justify-center text-white gap-3 z-30 pointer-events-none p-4 text-center">
          <Loader2 className="w-10 h-10 sm:w-12 sm:h-12 animate-spin text-blue-400" />
          <span className="text-xs sm:text-base font-bold tracking-wide">
            Sedang Mencocokkan Wajah dengan Database...
          </span>
        </div>
      )}

      {/* 6. High-Contrast Kiosk Result Card (Terbaca Jelas dari Jarak 3–5 Meter) */}
      {result && (
        <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-6 z-30 animate-in fade-in zoom-in-95 duration-150">
          <div
            className={`w-full max-w-xl sm:max-w-2xl p-6 sm:p-8 rounded-3xl border-2 shadow-2xl text-center flex flex-col items-center gap-4 ${
              result.isOfflineBuffer
                ? "bg-amber-950/95 border-amber-400 text-amber-50 shadow-amber-950/80"
                : result.success
                  ? (result.statusKehadiran || "")
                      .toLowerCase()
                      .includes("terlambat")
                    ? "bg-amber-950/95 border-amber-400 text-amber-50 shadow-amber-950/80"
                    : "bg-emerald-950/95 border-emerald-400 text-emerald-50 shadow-emerald-950/80"
                  : "bg-rose-950/95 border-rose-400 text-rose-50 shadow-rose-950/80"
            }`}
          >
            {/* Status Badge Ekstra Besar untuk Pemantauan Guru Piket */}
            <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-sm sm:text-base font-black tracking-wider uppercase border-2 shadow-lg">
              {result.isOfflineBuffer ? (
                <>
                  <CloudOff className="w-5 h-5 text-amber-300" />
                  <span className="text-amber-200">BUFFER OFFLINE KIOSK</span>
                </>
              ) : result.success ? (
                <>
                  <CheckCircle2 className="w-6 h-6 text-emerald-300" />
                  <span>{result.statusKehadiran || "TEPAT WAKTU"}</span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-6 h-6 text-rose-300" />
                  <span>PRESENSI GAGAL</span>
                </>
              )}
            </div>

            {/* Nama Siswa Ekstra Besar (3-5 Meter) */}
            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight leading-tight max-w-full truncate px-2">
              {result.nama ||
                (result.success ? "Siswa SMKN 21" : "Tidak Teridentifikasi")}
            </h1>

            {/* Kelas & Waktu Absen */}
            {(result.kelas || result.waktuAbsen) && (
              <div className="flex flex-wrap items-center justify-center gap-3 text-sm sm:text-xl font-bold text-slate-200">
                {result.kelas && (
                  <span className="px-3.5 py-1 rounded-xl bg-white/15 border border-white/20">
                    Kelas: {result.kelas}
                  </span>
                )}
                {result.waktuAbsen && (
                  <span className="px-3.5 py-1 rounded-xl bg-white/15 border border-white/20 font-mono">
                    {result.waktuAbsen} WIB
                  </span>
                )}
              </div>
            )}

            {/* Pesan Keterangan */}
            <p className="text-xs sm:text-base font-medium opacity-90 max-w-md mx-auto mt-1 leading-relaxed">
              {result.message}
            </p>

            {result.is_medical_exempt && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-400/30">
                <Stethoscope className="w-4 h-4 shrink-0" />
                <span>Pengecualian Medis Biometrik Aktif</span>
              </div>
            )}

            {result.is_flagged_proxy && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500/20 text-amber-300 text-xs font-bold border border-amber-500/40">
                <Flag className="w-4 h-4 shrink-0" />
                <span>
                  {result.proxy_note ||
                    "Peringatan: 1 HP terdeteksi bergantian"}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Overlay: Siswa Sudah Melakukan Presensi Hari Ini */}
      {isSiswa && attendanceToday?.already_attended && (
        <div className="absolute inset-0 bg-slate-950/92 backdrop-blur-md flex flex-col items-center justify-center text-white z-50 p-4 sm:p-6 text-center animate-in fade-in duration-200 overflow-y-auto max-h-screen py-8">
          <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-3xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center mb-5 shadow-xl shadow-emerald-950/50">
            <CheckCircle2 className="w-10 h-10 sm:w-12 sm:h-12" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-xs font-bold uppercase tracking-wider mb-2">
            <span>Sudah Presensi Hari Ini</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white mb-1">
            Halo, {user?.nama || "Siswa SMKN 21"}!
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-md mb-6 leading-relaxed">
            Anda sudah tercatat melakukan presensi kehadiran harian untuk hari
            ini. Presensi mandiri dibatasi 1 kali per hari demi ketertiban
            absensi sekolah
          </p>

          <div className="bg-white/10 border border-white/15 rounded-2xl p-4 w-full max-w-sm mb-6 text-left space-y-2 backdrop-blur-md">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Jam Presensi</span>
              <span className="font-bold text-white font-mono">
                {attendanceToday.data?.waktu || "-"} WIB
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Status Kehadiran</span>
              <span className="font-bold px-2 py-0.5 rounded-full bg-emerald-500/30 text-emerald-300 border border-emerald-400/30 text-[11px]">
                {attendanceToday.data?.status || "Hadir"}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Siswa / Kelas</span>
              <span className="font-bold text-white">
                {user?.nama || attendanceToday.data?.nama}{" "}
                {user?.kelas ? `${user.kelas}` : ""}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full max-w-sm">
            <Link
              to={backTarget}
              className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Kembali</span>
            </Link>
          </div>
        </div>
      )}

      {/* Overlay: Presensi Harian Belum Dibuka (< 05:00 WIB) */}
      {isSiswa &&
        attendanceToday &&
        attendanceToday.is_presensi_open === false &&
        !attendanceToday.already_attended && (
          <div className="absolute inset-0 bg-slate-950/92 backdrop-blur-md flex flex-col items-center justify-center text-white z-50 p-4 sm:p-6 text-center animate-in fade-in duration-200 overflow-y-auto max-h-screen py-8">
            <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-3xl bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center mb-5 shadow-xl shadow-amber-950/50">
              <Clock className="w-10 h-10 sm:w-12 sm:h-12" />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-300 text-xs font-bold uppercase tracking-wider mb-2">
              <span>Presensi Belum Dibuka</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white mb-2">
              Presensi Dibuka Pukul 05:00 WIB
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-md mb-6 leading-relaxed">
              Sistem presensi kehadiran harian SMKN 21 Jakarta dibuka setiap
              hari mulai pukul <strong>05:00 WIB</strong> sampai{" "}
              <strong>06:30 WIB</strong> (Tepat Waktu), dan lewat 06:30 WIB
              dihitung Terlambat.
            </p>

            <div className="bg-white/10 border border-white/15 rounded-2xl p-4 w-full max-w-sm mb-6 text-left space-y-2.5 backdrop-blur-md">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Waktu Saat Ini</span>
                <span className="font-bold text-amber-300 font-mono">
                  {currentTime || "00:00 WIB"}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Jadwal Buka Presensi</span>
                <span className="font-bold text-emerald-400 font-mono">
                  05:00 - 06:30 WIB
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Status Jam</span>
                <span className="font-semibold text-rose-300 text-[11px]">
                  Belum Waktunya Presensi
                </span>
              </div>
            </div>

            <Link
              to={backTarget}
              className="w-full max-w-sm py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Portal</span>
            </Link>
          </div>
        )}

      {/* 7A. Overlay Menunggu GPS */}
      {!isPjjActive && isGpsWaiting && (
        <div className="absolute inset-0 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center text-white z-40 p-4 sm:p-6 text-center animate-in fade-in duration-200 overflow-y-auto max-h-screen py-8">
          <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-blue-500/20 text-blue-400 border border-blue-500/40 flex items-center justify-center mb-4 sm:mb-5">
            <Loader2 className="w-8 h-8 sm:w-10 sm:h-10 animate-spin text-blue-400" />
            <MapPin className="w-4 h-4 text-blue-300 absolute" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white mb-2">
            Menunggu Titik Lokasi GPS...
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-md mb-5 leading-relaxed">
            Presensi kehadiran mewajibkan verifikasi lokasi berada di lingkungan
            SMKN 21 Jakarta. Pastikan Lokasi perangkat Anda aktif dan izinkan
            akses lokasi pada browser
          </p>

          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-blue-950/70 border border-blue-800/70 text-blue-300 text-xs font-semibold mb-6 shadow-lg">
            <span className="w-2 h-2 rounded-full bg-blue-400 animate-ping"></span>
            <span>Mencari Sinyal Lokasi </span>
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

      {/* 7B. Geofence Lock Screen Overlay */}
      {!isPjjActive && isGpsBlocked && (
        <div className="absolute inset-0 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center text-white z-40 p-4 sm:p-6 text-center animate-in fade-in duration-300 overflow-y-auto max-h-screen py-8">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/40 flex items-center justify-center mb-4 sm:mb-5">
            <AlertTriangle className="w-8 h-8 sm:w-10 sm:h-10" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white mb-2">
            {geoState.error
              ? "Akses Lokasi Diperlukan"
              : "Di Luar Lingkungan SMKN 21"}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-md mb-4 leading-relaxed">
            Presensi biometrik wajah hanya dapat dilakukan saat Anda berada di
            lingkungan sekolah SMKN 21 Jakarta.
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
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs sm:text-sm flex items-center gap-2 transition-all active:scale-95 shadow-lg shadow-blue-500/25 cursor-pointer"
            >
              <span>Cek Ulang</span>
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
              to="/izin"
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs sm:text-sm flex items-center gap-2 transition-all active:scale-95 shadow-lg shadow-amber-500/25"
            >
              <span>Ajukan Izin / Sakit</span>
            </Link>

            <Link
              to={backTarget}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs sm:text-sm transition-all border border-white/10"
            >
              Kembali
            </Link>
          </div>
        </div>
      )}

      {/* Modal Antrean Presensi Offline Buffer */}
      <OfflineQueueModal
        isOpen={showOfflineModal}
        onClose={() => setShowOfflineModal(false)}
        onSynced={(count) => {
          setOfflineQueueCount(getOfflineQueue().length);
          speakIndonesian(`Sinkronisasi ${count} presensi offline berhasil.`);
        }}
      />

      {/* Modal Kebijakan Privasi Biometrik */}
      <BiometricPrivacyModal
        isOpen={showPrivacyModal}
        onClose={() => setShowPrivacyModal(false)}
      />
    </div>
  );
}
