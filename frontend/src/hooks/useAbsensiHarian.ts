import { useRef, useState, useCallback, useEffect } from "react";
import type Webcam from "react-webcam";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useNavigationHistory } from "../context/NavigationHistoryContext";
import { SMKN21_COORDINATES } from "../utils/geoUtils";
import { useAudioFeedback, useLivenessDetector } from "./useFaceScanner";
import useGeofence from "./useGeofence";
import useWakeLock from "./useWakeLock";
import { getDeviceId } from "../utils/deviceFingerprint";
import {
  speakAttendanceSuccess,
  speakAlreadyAttended,
  speakMismatchWarning,
  speakOutsideSchoolWarning,
  speakLocationWarning,
  speakTimeTamperedWarning,
  speakProxyWarning,
  speakIndonesian,
  stopVoiceFeedback,
  isVoiceMuted,
  toggleVoiceMuted,
} from "../utils/voiceFeedback";
import {
  enqueueOfflineAttendance,
  getOfflineQueue,
  setServerTimeAnchor,
  getRejectedNotice,
  clearRejectedNotice,
  type RejectedNotice,
} from "../services/offlineQueue";
import {
  formatScheduleLabel,
  getClientTimestampMs,
  type AttendanceResult,
  type AttendanceTodayResponse,
  type CaptureOverride,
  type DisambiguationState,
} from "../components/presensi/absensiHarianTypes";

interface VerifyHarianErrorData {
  needs_disambiguation?: boolean;
  ticket?: string;
  digits?: number;
  retry?: boolean;
  message?: string;
  already_attended?: boolean;
  already_present?: boolean;
  siswa?: { nama?: string; kelas?: string };
  nama?: string;
  waktu?: string;
  status?: string;
  time_tampered?: boolean;
}

interface AxiosLikeError {
  code?: string;
  response?: {
    status?: number;
    data?: VerifyHarianErrorData;
  };
}

export function useAbsensiHarian() {
  const { user, isSiswa, isPiket, isAdmin } = useAuth();
  const { goBack } = useNavigationHistory();
  const backTarget = isPiket
    ? "/portal-piket"
    : isAdmin
      ? "/portal-admin"
      : isSiswa
        ? "/portal-siswa"
        : "/";

  const webcamRef = useRef<Webcam | null>(null);
  const isMountedRef = useRef(true);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetSeqRef = useRef(0);
  const verifiedTokenRef = useRef<string | null>(null);
  const isSubmittingRef = useRef<boolean>(false);

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AttendanceResult | null>(null);
  const [currentTime, setCurrentTime] = useState("");
  const [countdown, setCountdown] = useState(3);
  const [attendanceToday, setAttendanceToday] =
    useState<AttendanceTodayResponse | null>(null);
  const [statusChecked, setStatusChecked] = useState(false);
  const [isPjjActive, setIsPjjActive] = useState(false);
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
  // Faktor kedua kiosk: server minta 3 digit terakhir NIS bila wajah mirip lebih dari satu siswa (kembar)
  const [disambig, setDisambig] = useState<DisambiguationState | null>(null);
  const [secondFactor, setSecondFactor] = useState("");
  // Rekaman offline yang ditolak server saat sinkronisasi (tidak tercatat sebagai presensi)
  const [rejectedNotice, setRejectedNotice] = useState<RejectedNotice | null>(
    () => getRejectedNotice(),
  );

  useWakeLock();
  const { playSound } = useAudioFeedback();

  // Bersihkan timer pending dan hentikan suara saat halaman unmount agar tidak terjadi stale state update
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      resetSeqRef.current += 1;
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
        resetTimerRef.current = null;
      }
      stopVoiceFeedback();
    };
  }, []);

  // Dengarkan event sinkronisasi offline PWA Background Sync secara real-time
  useEffect(() => {
    const handleQueued = () => setOfflineQueueCount(getOfflineQueue().length);
    const handleSynced = () => setOfflineQueueCount(getOfflineQueue().length);
    const handleCleared = () => setOfflineQueueCount(0);
    const handleRejected = () => setRejectedNotice(getRejectedNotice());

    window.addEventListener("offline-attendance-queued", handleQueued);
    window.addEventListener("offline-attendance-synced", handleSynced);
    window.addEventListener("offline-attendance-cleared", handleCleared);
    window.addEventListener("offline-attendance-rejected", handleRejected);
    window.addEventListener(
      "offline-attendance-rejected-cleared",
      handleRejected,
    );

    return () => {
      window.removeEventListener("offline-attendance-rejected", handleRejected);
      window.removeEventListener(
        "offline-attendance-rejected-cleared",
        handleRejected,
      );
      window.removeEventListener("offline-attendance-queued", handleQueued);
      window.removeEventListener("offline-attendance-synced", handleSynced);
      window.removeEventListener("offline-attendance-cleared", handleCleared);
    };
  }, []);

  // Pengecekan Presensi & Status Operasional Hari Ini (Hari Sekolah, Libur, Sudah Absen)
  useEffect(() => {
    const checkTodayAttendance = async () => {
      try {
        const params: Record<string, unknown> = {};
        if (isSiswa && user?.id) {
          params.siswa_id = user.id;
        }
        const res = await api.get("/presensi/status_today", { params });
        if (res.data) {
          setAttendanceToday(res.data);
          if (res.data.server_timestamp) {
            setServerTimeAnchor(res.data.server_timestamp);
            const serverMs = new Date(res.data.server_timestamp).getTime();
            const localMs = getClientTimestampMs();
            const driftSec = Math.abs(localMs - serverMs) / 1000;
            if (driftSec > 120) {
              setIsTimeTampered(true);
              setTimeDriftSeconds(Math.round(driftSec));
              void speakTimeTamperedWarning();
            } else {
              setIsTimeTampered(false);
            }
          }
        }
      } catch {
        // Lanjutkan jika ada kendala jaringan sesaat
      } finally {
        setStatusChecked(true);
      }
    };
    void checkTodayAttendance();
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
          }
        } else if (!isSiswa) {
          // Kiosk mode untuk Admin / Guru Piket: radius GPS otomatis dibebaskan
          setIsPjjActive(true);
        }
      } catch {
        // Abaikan jika endpoint gagal
      }
    };
    void checkPjj();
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
  // Presensi ditutup jika hari libur resmi, ATAU akhir pekan (kecuali ada kegiatan masuk khusus).
  // Tunggu statusChecked agar akhir pekan dengan Masuk Khusus tidak berkedip menampilkan layar libur.
  const isAttendanceClosed =
    statusChecked && (isHoliday || (isRawWeekend && !isSpecialSchoolDay));

  // Status Dispensasi Khusus Medis Biometrik (Misal cedera atau perban wajah)
  const isMedicalExempt = Boolean(
    user?.is_medical_exempt ||
      (user?.medical_exemption_until &&
        new Date(user.medical_exemption_until + "T23:59:59") >= new Date()),
  );

  // Rekaman offline hanya berguna bila server mau menerimanya: kiosk (operator) selalu,
  // siswa mandiri hanya saat Mode Darurat Jaringan aktif. Di luar itu jangan berpura-pura tercatat.
  const canBufferOffline = !isSiswa || Boolean(attendanceToday?.mode_darurat);

  const captureRef = useRef<(override?: CaptureOverride) => Promise<void>>(
    () => Promise.resolve(),
  );

  // Liveness Detection Adaptif & Anti-DDoS Polling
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
      statusChecked &&
      !isAttendanceClosed &&
      !loading &&
      !result &&
      !disambig &&
      effectiveGpsValid &&
      (!isSiswa || !attendanceToday?.already_attended),
    onLiveVerified: (token) => {
      if (token) verifiedTokenRef.current = token;
      setCountdown(0);
      // Eksekusi pemotretan otomatis pasca-kedipan valid
      captureRef.current();
    },
    pollIntervalMs: 250,
    allowOfflineFallback: canBufferOffline,
  });

  const isReadyForCapture =
    isLiveVerified || isMedicalExempt || isOfflineFallback;

  const scheduleReset = useCallback(
    (
      minDisplayMs: number,
      clearVerifiedToken = true,
      voicePromise?: Promise<void> | null,
    ) => {
      const seq = ++resetSeqRef.current;
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
        resetTimerRef.current = null;
      }

      const applyReset = () => {
        if (!isMountedRef.current || resetSeqRef.current !== seq) return;
        if (resetTimerRef.current) {
          clearTimeout(resetTimerRef.current);
          resetTimerRef.current = null;
        }
        // Pastikan tidak ada suara tertinggal saat overlay hasil ditutup
        stopVoiceFeedback();
        setResult(null);
        setCountdown(3);
        if (clearVerifiedToken) {
          verifiedTokenRef.current = null;
        }
        resetLiveness();
      };

      if (!voicePromise) {
        resetTimerRef.current = setTimeout(applyReset, minDisplayMs);
        return;
      }

      // Selaraskan durasi overlay dengan suara: tunggu durasi minimal DAN ucapan selesai,
      // namun tetap punya batas atas agar overlay tidak pernah macet bila TTS browser bermasalah.
      const maxWaitMs = Math.max(minDisplayMs + 2800, 5200);
      resetTimerRef.current = setTimeout(applyReset, maxWaitMs);

      const minTimerPromise = new Promise<void>((resolve) => {
        setTimeout(resolve, minDisplayMs);
      });

      void Promise.all([minTimerPromise, voicePromise]).then(() => {
        if (!isMountedRef.current || resetSeqRef.current !== seq) return;
        if (resetTimerRef.current) {
          clearTimeout(resetTimerRef.current);
        }
        resetTimerRef.current = setTimeout(applyReset, 220);
      });
    },
    [resetLiveness],
  );

  const captureAndVerify = useCallback(
    async (override?: CaptureOverride) => {
      if (isSubmittingRef.current || loading) return;
      if (isAttendanceClosed) return;
      if (!effectiveGpsValid) return;
      if (isSiswa && attendanceToday?.already_attended) return;
      if (isTimeTampered) {
        const voiceDone = speakTimeTamperedWarning();
        setResult({
          success: false,
          errorType: "time_tampered",
          message: `Presensi Ditolak: Jam HP Anda tidak akurat (selisih ~${timeDriftSeconds}s). Aktifkan 'Set Waktu Otomatis' (NTP) di pengaturan HP Anda.`,
        });
        scheduleReset(3000, true, voiceDone);
        return;
      }
      if (!override && !webcamRef.current) return;
      if (!override) playSound("shutter");
      // Lanjutan faktor kedua tidak membawa gambar: server memakai tiket hasil pemindaian sebelumnya
      const imageSrc = override ? "" : webcamRef.current!.getScreenshot();
      if (!override && !imageSrc) {
        setResult({
          success: false,
          message: "Kamera belum siap mengambil gambar. Menyiapkan ulang...",
        });
        scheduleReset(2500);
        return;
      }

      isSubmittingRef.current = true;
      setLoading(true);
      try {
        const tokenToUse = verifiedTokenRef.current || livenessToken;
        verifiedTokenRef.current = null; // Segera kosongkan agar token sekali pakai tidak terkirim dua kali

        const payload: Record<string, unknown> = {
          image: imageSrc,
          latitude: geoState.latitude,
          longitude: geoState.longitude,
          accuracy: geoState.accuracy,
          is_mock: geoState.isMock,
          gps_samples: geoState.gpsSamples || null,
          expected_siswa_id: isSiswa ? user?.id : null,
          liveness_token: tokenToUse,
          device_id: getDeviceId(),
          client_timestamp: getClientTimestampMs(),
        };
        if (override) {
          delete payload.image;
          delete payload.liveness_token;
          payload.disambiguation_ticket = override.ticket;
          payload.second_factor = override.secondFactor;
        }

        const res = await api.post("/verify_harian", payload);
        if (override) {
          setDisambig(null);
          setSecondFactor("");
        }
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

        const voiceRate = !isSiswa ? 1.18 : 1.12;
        const voiceDone = res.data?.is_flagged_proxy
          ? speakProxyWarning({ rate: voiceRate })
          : speakAttendanceSuccess(studentName, status, { rate: voiceRate });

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
          setAttendanceToday((prev) => ({
            ...(prev || {}),
            already_attended: true,
            data: {
              waktu: waktuFormatted,
              status: status,
              nama: user?.nama,
            },
          }));
        }

        // Selaraskan jeda reset dengan suara konfirmasi agar overlay tidak menutup lebih cepat dari ucapan
        const resetDelayMs = !isSiswa ? 2200 : 2800;
        scheduleReset(resetDelayMs, true, voiceDone);
      } catch (rawErr: unknown) {
        const err = (rawErr || {}) as AxiosLikeError;
        // Server tidak bisa memastikan siapa (kembar / sangat mirip): minta faktor kedua, bukan menolak
        const dd = err.response?.data;
        if (dd?.needs_disambiguation && dd?.ticket) {
          if (!override) void speakIndonesian("Masukkan tiga digit terakhir NIS.");
          setDisambig({
            ticket: dd.ticket,
            digits: dd.digits || 3,
            error: dd.retry ? dd.message : undefined,
          });
          setSecondFactor("");
          return;
        }
        if (override) {
          setDisambig(null);
          setSecondFactor("");
        }

        // Tangani lebih dulu kasus sudah presensi hari ini (HTTP 409) agar tidak memutar suara "wajah tidak cocok"
        const isAlreadyAttended = Boolean(
          dd?.already_attended || dd?.already_present,
        );
        if (isAlreadyAttended) {
          const studentInfo =
            dd?.siswa?.nama || dd?.nama || (isSiswa ? user?.nama || "" : "");
          const kelasRaw =
            dd?.siswa?.kelas || (isSiswa ? user?.kelas || "" : "");
          const kelasInfo = kelasRaw ? `(${kelasRaw})` : "";
          playSound("warning");
          if ("vibrate" in navigator) navigator.vibrate(30);
          const voiceDone = speakAlreadyAttended(studentInfo, {
            rate: !isSiswa ? 1.18 : 1.12,
          });

          if (isSiswa) {
            setAttendanceToday((prev) => ({
              ...(prev || {}),
              already_attended: true,
              data: {
                waktu: dd?.waktu || "-",
                status: dd?.status || "Hadir",
                nama: user?.nama,
              },
            }));
          }
          setResult({
            success: true,
            nama: studentInfo || undefined,
            kelas: kelasRaw || undefined,
            statusKehadiran: dd?.status || "Sudah Hadir",
            waktuAbsen: dd?.waktu || undefined,
            message: !isSiswa
              ? `Siswa ${studentInfo} ${kelasInfo} sudah tercatat hadir hari ini${dd?.waktu ? ` pukul ${dd.waktu}` : ""}.`.replace(
                  /\s+/g,
                  " ",
                )
              : dd?.message || "Anda sudah melakukan presensi hari ini.",
          });
          scheduleReset(!isSiswa ? 2200 : 3000, true, voiceDone);
          return;
        }

        playSound("error");
        if ("vibrate" in navigator) navigator.vibrate([60, 40, 60]);

        // Deteksi Kegagalan Jaringan / Listrik Padam (Offline Emergency Buffer)
        // Timeout / tidak ada balasan (jaringan masih ada) BUKAN offline: server mungkin sudah mencatat.
        const isNetworkOffline =
          !navigator.onLine || err.code === "ERR_NETWORK";
        if (!isNetworkOffline && !err.response) {
          setResult({
            success: false,
            message:
              "Server lambat merespons, presensi belum dipastikan tercatat. Pindai ulang; bila sudah tercatat, sistem akan memberi tahu.",
          });
          scheduleReset(3500);
          return;
        }
        if (isNetworkOffline && (!canBufferOffline || override)) {
          setResult({
            success: false,
            message:
              "Tidak ada koneksi. Presensi belum tercatat. Coba lagi setelah jaringan pulih atau hubungi guru piket.",
          });
          scheduleReset(3500);
          return;
        }
        if (isNetworkOffline) {
          if (!imageSrc) {
            setResult({
              success: false,
              message: "Foto wajah tidak tersedia. Silakan pindai ulang.",
            });
            scheduleReset(3500);
            return;
          }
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
            scheduleReset(3500);
            return;
          }
          setOfflineQueueCount(getOfflineQueue().length);
          const voiceDone = speakIndonesian(
            "Koneksi terputus. Presensi tersimpan di antrean offline.",
            true,
            { rate: !isSiswa ? 1.18 : 1.12 },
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
              "Jaringan terputus. Bukti foto tersimpan di perangkat dan BELUM tercatat resmi; server akan memverifikasi wajah dan mencatatnya saat jaringan pulih.",
          });
          const resetDelayMs = !isSiswa ? 1800 : 2800;
          scheduleReset(resetDelayMs, false, voiceDone);
          return;
        }

        const errMsg = String(dd?.message || "");
        const errStatus = err.response?.status;
        const isOutsideSchool =
          /di luar area|luar lingkungan|luar kawasan|luar wilayah/i.test(
            errMsg,
          );
        const isLocationError =
          !isOutsideSchool &&
          !dd?.time_tampered &&
          /lokasi palsu|fake gps|mock|akses lokasi|akurasi gps|sinyal gps|gps terlalu lemah|sinyal lokasi|sensor gps|koordinat/i.test(
            errMsg,
          );
        const isFaceMismatch =
          !isOutsideSchool &&
          !isLocationError &&
          (errStatus === 401 ||
            errStatus === 404 ||
            /wajah.*(tidak cocok|belum terdaftar|tidak dikenali|tidak terdeteksi)/i.test(
              errMsg,
            ));

        let voiceDone: Promise<void> | null = null;
        let errorType: AttendanceResult["errorType"] = "general";

        if (dd?.time_tampered) {
          errorType = "time_tampered";
          voiceDone = speakTimeTamperedWarning();
        } else if (isOutsideSchool) {
          errorType = "outside_school";
          voiceDone = speakOutsideSchoolWarning();
        } else if (isLocationError) {
          errorType = "location";
          voiceDone = /sinyal gps|gps terlalu lemah|sinyal lokasi/i.test(errMsg)
            ? speakIndonesian(
                "Sinyal lokasi terlalu lemah. Pindah ke area terbuka.",
                true,
              )
            : speakLocationWarning();
        } else if (isFaceMismatch) {
          errorType = "face_mismatch";
          voiceDone = speakMismatchWarning(isSiswa);
        }

        setResult({
          success: false,
          errorType,
          message:
            errMsg ||
            "Wajah tidak cocok atau belum terdaftar. Menyiapkan pemindaian ulang...",
        });
        scheduleReset(2800, true, voiceDone);
      } finally {
        setLoading(false);
        isSubmittingRef.current = false;
      }
    },
    [
      effectiveGpsValid,
      geoState,
      isSiswa,
      user,
      attendanceToday,
      playSound,
      isTimeTampered,
      timeDriftSeconds,
      isAttendanceClosed,
      livenessToken,
      loading,
      canBufferOffline,
      scheduleReset,
    ],
  );

  // Sinkronkan ref handler capture pada effect agar bebas mutasi ref saat render
  useEffect(() => {
    captureRef.current = captureAndVerify;
  }, [captureAndVerify]);

  // Countdown Timer: Otomatis memicu pemotretan untuk dispensasi medis biometrik atau fallback offline
  // Jika kedipan liveness berhasil (isLiveVerified), onLiveVerified telah memicu pemotretan secara langsung.
  const shouldRunFallbackCountdown =
    !isAttendanceClosed &&
    !loading &&
    !result &&
    !disambig &&
    effectiveGpsValid &&
    isReadyForCapture &&
    !isLiveVerified &&
    !(isSiswa && attendanceToday?.already_attended);

  useEffect(() => {
    if (!shouldRunFallbackCountdown) {
      return;
    }

    let cancelled = false;
    let remaining = 3;
    const timer = setInterval(() => {
      if (cancelled) return;
      remaining -= 1;
      setCountdown(Math.max(0, remaining));
      if (remaining <= 0) {
        clearInterval(timer);
        captureRef.current();
      }
    }, 1000);

    return () => {
      cancelled = true;
      clearInterval(timer);
      if (isMountedRef.current) {
        queueMicrotask(() => {
          if (isMountedRef.current) setCountdown(3);
        });
      }
    };
  }, [shouldRunFallbackCountdown]);

  const displayCountdown = isLiveVerified
    ? 0
    : shouldRunFallbackCountdown
      ? countdown
      : 3;

  const cancelDisambig = useCallback(() => {
    setDisambig(null);
    setSecondFactor("");
    setCountdown(3);
    verifiedTokenRef.current = null;
    resetLiveness();
  }, [resetLiveness]);

  const submitDisambig = useCallback(() => {
    if (!disambig || secondFactor.length < disambig.digits || loading) return;
    captureRef.current({ ticket: disambig.ticket, secondFactor });
  }, [disambig, secondFactor, loading]);

  // Tiket server kedaluwarsa 90 detik: tutup panel sedikit lebih awal agar tidak menggantung
  useEffect(() => {
    if (!disambig) return;
    const t = setTimeout(cancelDisambig, 80_000);
    return () => clearTimeout(t);
  }, [disambig, cancelDisambig]);

  const handleGoBack = useCallback(() => {
    goBack(backTarget);
  }, [goBack, backTarget]);

  const handleToggleVoice = useCallback(() => {
    const nextMuted = toggleVoiceMuted();
    setMutedVoice(nextMuted);
  }, []);

  const handleCameraError = useCallback((err: string | DOMException) => {
    setCamError(
      typeof err === "string"
        ? err
        : err?.message ||
            "Akses kamera ditolak atau perangkat kamera tidak ditemukan.",
    );
  }, []);

  const handleOfflineSynced = useCallback((count: number) => {
    setOfflineQueueCount(getOfflineQueue().length);
    void speakIndonesian(`Sinkronisasi ${count} presensi offline berhasil.`);
  }, []);

  const jamBukaLabel = formatScheduleLabel(attendanceToday?.jam_buka, "05:00");
  const jamBatasLabel = formatScheduleLabel(
    attendanceToday?.jam_batas,
    "06:30",
  );

  return {
    user,
    isSiswa,
    webcamRef,
    loading,
    result,
    currentTime,
    countdown: displayCountdown,
    attendanceToday,
    isPjjActive,
    isHoliday,
    isSpecialSchoolDay,
    isAttendanceClosed,
    isMedicalExempt,
    showSuratPreview,
    setShowSuratPreview,
    mutedVoice,
    offlineQueueCount,
    showOfflineModal,
    setShowOfflineModal,
    showPrivacyModal,
    setShowPrivacyModal,
    isTimeTampered,
    timeDriftSeconds,
    camError,
    disambig,
    secondFactor,
    setSecondFactor,
    rejectedNotice,
    clearRejectedNotice,
    geoState,
    checkGeofence,
    simulateLocation,
    isGpsWaiting,
    isGpsBlocked,
    isFaceDetected,
    eyeState,
    isLiveVerified,
    isOfflineFallback,
    livenessHint,
    jamBukaLabel,
    jamBatasLabel,
    handleGoBack,
    handleToggleVoice,
    handleCameraError,
    handleOfflineSynced,
    cancelDisambig,
    submitDisambig,
  };
}
