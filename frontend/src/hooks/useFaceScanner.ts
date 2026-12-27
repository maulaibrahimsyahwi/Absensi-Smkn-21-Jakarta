import { useState, useRef, useCallback, useEffect, RefObject } from "react";
import api from "../services/api";

let sharedAudioCtx: AudioContext | null = null;
const getAudioCtx = (): AudioContext | null => {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  sharedAudioCtx ??= new Ctor();
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
};

/**
 * Custom Hook untuk mengelola audio synthesizer feedback presensi (Beep Sukses / Gagal)
 * menggunakan AudioContext tunggal bersama untuk mencegah batas browser audio context.
 */
export function useAudioFeedback() {
  const playSound = useCallback(
    (
      type: "success" | "warning" | "shutter" | "late" | "error" | string = "success",
    ) => {
      try {
        const ctx = getAudioCtx();
        if (!ctx) return;

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.onended = () => {
          try {
            osc.disconnect();
            gain.disconnect();
          } catch {
            // ignore
          }
        };

        const now = ctx.currentTime;
        if (type === "shutter") {
          // Nada jepretan shutter kamera tajam (C6: 1046.5 Hz, ~80ms)
          osc.type = "sine";
          osc.frequency.setValueAtTime(1046.5, now);
          gain.gain.setValueAtTime(0.2, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
          osc.start(now);
          osc.stop(now + 0.08);
        } else if (type === "success") {
          // Nada ceria dua nada (D5 -> A5)
          osc.type = "sine";
          osc.frequency.setValueAtTime(587.33, now);
          osc.frequency.setValueAtTime(880.0, now + 0.1);
          gain.gain.setValueAtTime(0.25, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
          osc.start(now);
          osc.stop(now + 0.35);
        } else if (type === "late") {
          // Nada peringatan terlambat (A4: 440 Hz datar, ~250ms)
          osc.type = "triangle";
          osc.frequency.setValueAtTime(440.0, now);
          gain.gain.setValueAtTime(0.28, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
          osc.start(now);
          osc.stop(now + 0.25);
        } else if (type === "error") {
          // Nada kegagalan turun (E4 -> A3: 329.63 -> 220 Hz)
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(329.63, now);
          osc.frequency.setValueAtTime(220.0, now + 0.12);
          gain.gain.setValueAtTime(0.25, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.32);
          osc.start(now);
          osc.stop(now + 0.32);
        } else {
          // Nada peringatan default (E4 -> C4)
          osc.type = "sine";
          osc.frequency.setValueAtTime(329.63, now);
          osc.frequency.setValueAtTime(261.63, now + 0.12);
          gain.gain.setValueAtTime(0.3, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
          osc.start(now);
          osc.stop(now + 0.35);
        }
      } catch {
        // AudioContext dibungkam jika browser membatasi autoplay
      }
    },
    [],
  );

  return { playSound };
}

export interface WebcamRefLike {
  video?: HTMLVideoElement | null;
}

/** Lebar & kualitas frame untuk polling liveness. 320px membuat patch mata hanya ~10-15 px sehingga skor
 * keterbukaan mata tidak stabil; 480px menaikkan detail tanpa membuat payload terlalu besar (~30-45 KB). */
export const LIVENESS_FRAME_WIDTH = 480;
export const LIVENESS_FRAME_QUALITY = 0.8;
const LIVENESS_REQUEST_TIMEOUT_MS = 4000;
/** Pesan petunjuk ditahan minimal selama ini agar tidak berkedip-kedip antar frame. */
const HINT_HOLD_MS = 2500;
/** Fallback karena server bermasalah (bukan karena offline murni) baru aktif setelah gagal berturut-turut selama ini. */
const SERVER_FAIL_MIN_COUNT = 3;
const SERVER_FAIL_MIN_SPAN_MS = 3000;
const OFFLINE_FALLBACK_DELAY_MS = 1200;

/**
 * Mengompresi dan mengambil frame webcam ringan untuk inferensi cepat tanpa lag.
 */
export function getOptimizedWebcamFrame(
  webcamRef?: RefObject<WebcamRefLike | null> | { current: WebcamRefLike | null } | null,
  width = 320,
  quality = 0.65,
): string | null {
  if (!webcamRef?.current?.video) return null;
  const video = webcamRef.current.video;
  if (video.readyState < 2 || !video.videoWidth) return null;

  const canvas = document.createElement("canvas");
  const scale = width / video.videoWidth;
  canvas.width = width;
  canvas.height = Math.round(video.videoHeight * scale);

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

export type LivenessHintKind = "glare" | "blur" | "mismatch" | "server" | "offline";

export interface LivenessHint {
  kind: LivenessHintKind;
  message: string;
}

export interface UseLivenessDetectorProps {
  webcamRef: RefObject<WebcamRefLike | null> | { current: WebcamRefLike | null } | null;
  isActive?: boolean;
  onLiveVerified?: (token?: string | null) => void;
  pollIntervalMs?: number;
  /**
   * Boleh memakai fallback offline (token palsu `OFFLINE_FALLBACK_TOKEN`) saat benar-benar offline atau
   * server tidak merespons. Set false bila rekaman offline TIDAK akan diterima server (mis. siswa mandiri
   * di luar Mode Darurat), supaya siswa tidak mengira presensinya tercatat.
   */
  allowOfflineFallback?: boolean;
}

/** Terjemahkan respons /detect_liveness menjadi petunjuk untuk pengguna (null bila tidak ada masalah). */
function deriveHint(data: Record<string, unknown>): LivenessHint | null {
  const eye = String(data.eye_state ?? "");
  if (data.is_spoof === true || eye === "SPOOF_SCREEN_GLARE") {
    return {
      kind: "glare",
      message: "Wajah terlalu silau. Geser dari cahaya yang menyorot langsung ke wajah.",
    };
  }
  if (eye === "MOTION_BLUR") {
    return {
      kind: "blur",
      message: "Gambar kurang tajam. Tahan kepala diam dan bersihkan lensa kamera.",
    };
  }
  if (data.liveness_verified === false) {
    const msg = typeof data.message === "string" && data.message ? data.message : "";
    return {
      kind: "mismatch",
      message: msg || "Verifikasi wajah belum berhasil. Coba berkedip sekali lagi.",
    };
  }
  return null;
}

/**
 * Custom Hook untuk Liveness Detection (deteksi kedipan mata alami).
 * Server adalah satu-satunya sumber kebenaran status mata dan penyelesaian siklus kedip;
 * hook ini hanya meneruskan hasilnya ke UI dan menyajikan petunjuk bila server menolak frame.
 */
export function useLivenessDetector({
  webcamRef,
  isActive = true,
  onLiveVerified,
  pollIntervalMs = 250,
  allowOfflineFallback = true,
}: UseLivenessDetectorProps) {
  const [isFaceDetected, setIsFaceDetected] = useState<boolean>(false);
  const [eyeState, setEyeState] = useState<"UNKNOWN" | "OPEN" | "CLOSED">("UNKNOWN");
  const [isLiveVerified, setIsLiveVerified] = useState<boolean>(false);
  const [livenessToken, setLivenessToken] = useState<string | null>(null);
  const [isOfflineFallback, setIsOfflineFallback] = useState<boolean>(false);
  const [livenessHint, setLivenessHint] = useState<LivenessHint | null>(null);

  const onVerifiedRef = useRef(onLiveVerified);
  useEffect(() => {
    onVerifiedRef.current = onLiveVerified;
  });
  const isLiveVerifiedRef = useRef(false);
  const isActiveRef = useRef(isActive);
  useEffect(() => {
    isActiveRef.current = isActive;
  });
  const allowFallbackRef = useRef(allowOfflineFallback);
  useEffect(() => {
    allowFallbackRef.current = allowOfflineFallback;
  });

  const isCheckingRef = useRef<boolean>(false);
  const noFaceCountRef = useRef<number>(0);
  const livenessTokenRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const networkFailCountRef = useRef<number>(0);
  const firstFailAtRef = useRef<number>(0);
  const hintAtRef = useRef<number>(0);
  const offlineTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Alasan fallback aktif: "offline" (tanpa jaringan) atau "server" (online tetapi server tidak merespons)
  const fallbackReasonRef = useRef<"offline" | "server" | null>(null);

  const showHint = useCallback((hint: LivenessHint) => {
    hintAtRef.current = Date.now();
    setLivenessHint((prev) =>
      prev && prev.kind === hint.kind && prev.message === hint.message ? prev : hint,
    );
  }, []);

  /** Hapus petunjuk hanya setelah ditahan cukup lama (hindari berkedip-kedip). */
  const releaseHint = useCallback(() => {
    if (Date.now() - hintAtRef.current >= HINT_HOLD_MS) {
      setLivenessHint((prev) => (prev ? null : prev));
    }
  }, []);

  const clearOfflineTimer = useCallback(() => {
    if (offlineTimerRef.current) {
      clearTimeout(offlineTimerRef.current);
      offlineTimerRef.current = null;
    }
  }, []);

  const stopOfflineFallback = useCallback(() => {
    fallbackReasonRef.current = null;
    clearOfflineTimer();
    setIsOfflineFallback(false);
  }, [clearOfflineTimer]);

  const startOfflineFallback = useCallback((reason: "offline" | "server") => {
    fallbackReasonRef.current = reason;
    setIsOfflineFallback(true);
    setIsFaceDetected(true);
    setEyeState("OPEN");
    setLivenessHint(null);
    if (!offlineTimerRef.current && !isLiveVerifiedRef.current) {
      offlineTimerRef.current = setTimeout(() => {
        offlineTimerRef.current = null;
        if (
          !isLiveVerifiedRef.current &&
          isActiveRef.current &&
          allowFallbackRef.current
        ) {
          const fallbackToken = "OFFLINE_FALLBACK_TOKEN";
          livenessTokenRef.current = fallbackToken;
          setLivenessToken(fallbackToken);
          isLiveVerifiedRef.current = true;
          setIsLiveVerified(true);
          onVerifiedRef.current?.(fallbackToken);
        }
      }, OFFLINE_FALLBACK_DELAY_MS);
    }
  }, []);

  const checkLivenessFrame = useCallback(async () => {
    if (
      !webcamRef?.current ||
      isCheckingRef.current ||
      isLiveVerifiedRef.current ||
      !isActiveRef.current ||
      document.hidden
    )
      return;

    // Offline murni (tidak ada jaringan sama sekali)
    const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
    if (isOffline) {
      if (allowFallbackRef.current) {
        startOfflineFallback("offline");
      } else {
        setIsFaceDetected(false);
        setEyeState("UNKNOWN");
        showHint({
          kind: "offline",
          message: "Tidak ada koneksi internet. Presensi mandiri belum bisa dicatat, hubungi guru piket.",
        });
      }
      return;
    }

    // Jaringan kembali: batalkan fallback "offline" yang sedang menunggu
    if (fallbackReasonRef.current === "offline") stopOfflineFallback();

    const frameData = getOptimizedWebcamFrame(
      webcamRef,
      LIVENESS_FRAME_WIDTH,
      LIVENESS_FRAME_QUALITY,
    );
    if (!frameData) return;

    // Batalkan request sebelumnya jika server belum selesai merespons
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    isCheckingRef.current = true;
    try {
      const res = await api.post(
        "/detect_liveness",
        { image: frameData },
        {
          timeout: LIVENESS_REQUEST_TIMEOUT_MS,
          signal: abortControllerRef.current.signal,
        },
      );
      const data = (res.data || {}) as Record<string, unknown>;

      // Jaringan sehat, reset counter kegagalan
      networkFailCountRef.current = 0;
      firstFailAtRef.current = 0;
      if (fallbackReasonRef.current) stopOfflineFallback();

      if (!data.face_detected) {
        setIsFaceDetected(false);
        setEyeState("UNKNOWN");
        noFaceCountRef.current += 1;
        releaseHint();
        return;
      }

      noFaceCountRef.current = 0;
      setIsFaceDetected(true);

      // Server telah memvalidasi siklus OPEN -> CLOSED -> OPEN (dan identitas siswa) dan menerbitkan token.
      if (typeof data.liveness_token === "string" && data.liveness_token) {
        livenessTokenRef.current = data.liveness_token;
        setLivenessToken(data.liveness_token);
        setLivenessHint(null);
        setEyeState("OPEN");
        isLiveVerifiedRef.current = true;
        setIsLiveVerified(true);
        onVerifiedRef.current?.(data.liveness_token);
        return;
      }

      // Status mata murni dari server. SPOOF_SCREEN_GLARE / MOTION_BLUR bukan "mata terpejam".
      const serverEye = String(data.eye_state ?? "UNKNOWN");
      setEyeState(
        serverEye === "OPEN" ? "OPEN" : serverEye === "CLOSED" ? "CLOSED" : "UNKNOWN",
      );

      const hint = deriveHint(data);
      if (hint) {
        showHint(hint);
      } else {
        releaseHint();
      }
    } catch (err: unknown) {
      const errorName = (err as { name?: string })?.name;
      if (errorName !== "CanceledError" && errorName !== "AbortError") {
        const now = Date.now();
        if (networkFailCountRef.current === 0) firstFailAtRef.current = now;
        networkFailCountRef.current += 1;

        const failedLongEnough =
          networkFailCountRef.current >= SERVER_FAIL_MIN_COUNT &&
          now - firstFailAtRef.current >= SERVER_FAIL_MIN_SPAN_MS;
        if (failedLongEnough) {
          if (allowFallbackRef.current) {
            startOfflineFallback("server");
          } else {
            setIsFaceDetected(false);
            setEyeState("UNKNOWN");
            showHint({
              kind: "server",
              message: "Server belum merespons. Mencoba lagi, tetap di depan kamera.",
            });
          }
        }
      }
    } finally {
      isCheckingRef.current = false;
    }
  }, [webcamRef, startOfflineFallback, stopOfflineFallback, showHint, releaseHint]);

  // Polling terkendali berjarak aman & adaptif
  useEffect(() => {
    let isMounted = true;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    if (!isActive || isLiveVerified) {
      if (!isLiveVerified) {
        setIsFaceDetected(false);
        setEyeState("UNKNOWN");
        setLivenessHint(null);
        noFaceCountRef.current = 0;
      }
      return;
    }

    const runLoop = async () => {
      if (!isMounted) return;
      if (isActiveRef.current && !isLiveVerifiedRef.current && !document.hidden) {
        await checkLivenessFrame();
      }
      if (isMounted && !isLiveVerifiedRef.current) {
        const currentDelay =
          noFaceCountRef.current > 2
            ? Math.max(pollIntervalMs, 800)
            : pollIntervalMs;
        timerId = setTimeout(runLoop, currentDelay);
      }
    };

    void runLoop();

    const handleVisibilityChange = () => {
      if (!document.hidden && isActiveRef.current && !isLiveVerifiedRef.current) {
        void runLoop();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      isMounted = false;
      abortControllerRef.current?.abort();
      clearOfflineTimer();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (timerId) clearTimeout(timerId);
    };
  }, [isActive, isLiveVerified, checkLivenessFrame, pollIntervalMs, clearOfflineTimer]);

  const resetLiveness = useCallback(() => {
    isLiveVerifiedRef.current = false;
    abortControllerRef.current?.abort();
    stopOfflineFallback();
    networkFailCountRef.current = 0;
    firstFailAtRef.current = 0;
    hintAtRef.current = 0;
    noFaceCountRef.current = 0;
    setIsLiveVerified(false);
    setIsFaceDetected(false);
    setEyeState("UNKNOWN");
    setLivenessToken(null);
    setLivenessHint(null);
    livenessTokenRef.current = null;
    isCheckingRef.current = false;
  }, [stopOfflineFallback]);

  return {
    isFaceDetected,
    eyeState,
    isLiveVerified,
    livenessToken,
    isOfflineFallback,
    livenessHint,
    resetLiveness,
  };
}
