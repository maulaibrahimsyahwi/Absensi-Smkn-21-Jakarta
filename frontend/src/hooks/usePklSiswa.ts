import React, { useState, useEffect, useRef, useCallback } from "react";
import type Webcam from "react-webcam";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { getCurrentLocation } from "../utils/geoUtils";
import { useLivenessDetector, useAudioFeedback } from "./useFaceScanner";
import { useRealtimeSubscription } from "../services/realtimeService";
import type { ToastNotificationData } from "../components/common/ToastNotification";
import {
  compressImageToDataUrl,
  type PklGeoState,
  type PklMeResponse,
  type VerifiedSession,
} from "../components/pkl/pklSiswaTypes";

export function usePklSiswa() {
  const { user } = useAuth();
  const webcamRef = useRef<Webcam | null>(null);
  const verifiedTokenRef = useRef<string | null>(null);
  const prevPendaftaranOpenRef = useRef<boolean | null>(null);
  const { playSound } = useAudioFeedback();

  const [loading, setLoading] = useState(true);
  const [pklData, setPklData] = useState<PklMeResponse | null>(null);
  const [notification, setNotification] =
    useState<ToastNotificationData | null>(null);

  // GPS State (bebas di luar SMKN 21 Jakarta, tetap wajib aktif & anti-Fake GPS)
  const [geo, setGeo] = useState<PklGeoState>({
    loading: true,
    latitude: null,
    longitude: null,
    accuracy: null,
    isMock: false,
    error: null,
  });

  // Tahap 1 -> Tahap 2 state
  const [camError, setCamError] = useState<string | null>(null);
  const [verifyingFace, setVerifyingFace] = useState(false);
  const [verifiedSession, setVerifiedSession] =
    useState<VerifiedSession | null>(null);

  // Tahap 2: Form Logbook Harian (wajib diisi langsung setelah scan wajah)
  const [kegiatan, setKegiatan] = useState("");
  const [kendala, setKendala] = useState("");
  const [fotoDataUrl, setFotoDataUrl] = useState<string | null>(null);
  const [compressingFoto, setCompressingFoto] = useState(false);
  const [submittingLogbook, setSubmittingLogbook] = useState(false);

  // Lightbox foto
  const [previewFoto, setPreviewFoto] = useState<string | null>(null);

  const fetchPklStatus = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get<PklMeResponse>("/pkl/me", {
        params: { _t: Date.now() },
      });
      if (res.data?.success) {
        const nextOpen = Boolean(res.data.pendaftaran_pkl_dibuka);
        if (
          prevPendaftaranOpenRef.current === true &&
          !nextOpen &&
          !res.data.has_active_pkl &&
          !res.data.pending_placement
        ) {
          setNotification({
            type: "error",
            message:
              "Pendaftaran mandiri PKL baru saja ditutup oleh Administrator.",
          });
        }
        prevPendaftaranOpenRef.current = nextOpen;
        setPklData(res.data);
      }
    } catch {
      if (!silent) {
        setNotification({
          type: "error",
          message: "Gagal memuat data PKL. Periksa koneksi internet Anda.",
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void fetchPklStatus(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchPklStatus]);

  useRealtimeSubscription(["pkl", "presensi"], () => {
    void fetchPklStatus(true);
  });

  // Kunci formulir pendaftaran PKL secara otomatis bila Admin menutupnya saat halaman masih terbuka
  const isRegistrationFormOpen = Boolean(
    pklData &&
      !pklData.has_active_pkl &&
      !pklData.pending_placement &&
      pklData.is_kelas_xii &&
      pklData.pendaftaran_pkl_dibuka,
  );

  useEffect(() => {
    if (!isRegistrationFormOpen) return;

    let cancelled = false;
    const checkGate = async () => {
      try {
        const res = await api.get("/pkl/settings", {
          params: { _t: Date.now() },
        });
        if (!cancelled && res.data?.success && !res.data.pendaftaran_pkl_dibuka) {
          void fetchPklStatus(true);
        }
      } catch {
        // abaikan error jaringan sementara
      }
    };

    const intervalId = window.setInterval(checkGate, 4000);
    const onFocusOrVisible = () => {
      if (!document.hidden) void checkGate();
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [isRegistrationFormOpen, fetchPklStatus]);

  const refreshLocation = useCallback(async () => {
    setGeo((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const loc = await getCurrentLocation();
      setGeo({
        loading: false,
        latitude: loc.latitude,
        longitude: loc.longitude,
        accuracy: loc.accuracy ?? null,
        isMock: Boolean((loc as any).isMock),
        error: null,
      });
    } catch (err: any) {
      setGeo((prev) => ({
        ...prev,
        loading: false,
        error:
          err?.message ||
          "Gagal mendapatkan lokasi GPS. Aktifkan izin lokasi pada browser.",
      }));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void refreshLocation();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [refreshLocation]);

  const canScanToday = Boolean(
    pklData?.has_active_pkl &&
      pklData?.in_active_period &&
      pklData?.is_school_day &&
      !pklData?.today_logbook &&
      !verifiedSession,
  );

  const hasValidGps =
    geo.latitude !== null &&
    geo.longitude !== null &&
    !geo.error &&
    !geo.isMock;

  const {
    isFaceDetected,
    isLiveVerified,
    livenessToken,
    isOfflineFallback,
    livenessHint,
    resetLiveness,
  } = useLivenessDetector({
    webcamRef,
    isActive: canScanToday && hasValidGps && !verifyingFace && !camError,
    onLiveVerified: (token) => {
      if (token) verifiedTokenRef.current = token;
    },
    pollIntervalMs: 300,
  });

  const handleVerifyFace = useCallback(async () => {
    if (verifyingFace) return;
    if (!hasValidGps) {
      setNotification({
        type: "error",
        message:
          "Aktifkan GPS terlebih dahulu sebelum melakukan scan wajah PKL.",
      });
      return;
    }

    const imgSrc = webcamRef.current?.getScreenshot();
    if (!imgSrc && !user?.is_medical_exempt) {
      setNotification({
        type: "error",
        message:
          "Kamera belum siap menangkap wajah. Tunggu sejenak lalu coba lagi.",
      });
      return;
    }

    setVerifyingFace(true);
    try {
      playSound("shutter");
      const tokenToUse = verifiedTokenRef.current || livenessToken;
      verifiedTokenRef.current = null;

      const res = await api.post("/pkl/verify_face", {
        image: imgSrc,
        latitude: geo.latitude,
        longitude: geo.longitude,
        accuracy: geo.accuracy,
        is_mock: geo.isMock,
        liveness_token: tokenToUse,
      });

      if (res.data?.success && res.data.pkl_verify_token) {
        playSound("success");
        setVerifiedSession({
          token: res.data.pkl_verify_token,
          jam_scan: res.data.jam_scan,
          status_kehadiran: res.data.status_kehadiran,
          latitude: res.data.latitude,
          longitude: res.data.longitude,
          maps_url: res.data.maps_url,
        });
        setNotification({
          type: "success",
          message:
            res.data.message ||
            "Wajah terverifikasi! Segera isi logbook kegiatan hari ini.",
        });
      } else {
        playSound("error");
        setNotification({
          type: "error",
          message: res.data?.message || "Verifikasi wajah PKL gagal.",
        });
        resetLiveness();
      }
    } catch (err: any) {
      playSound("error");
      setNotification({
        type: "error",
        message:
          err.response?.data?.message ||
          "Wajah belum cocok atau terjadi kendala jaringan. Silakan coba lagi.",
      });
      resetLiveness();
    } finally {
      setVerifyingFace(false);
    }
  }, [
    verifyingFace,
    hasValidGps,
    user?.is_medical_exempt,
    playSound,
    livenessToken,
    geo.latitude,
    geo.longitude,
    geo.accuracy,
    geo.isMock,
    resetLiveness,
  ]);

  const handlePhotoSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        setNotification({
          type: "error",
          message: "Foto kegiatan wajib berupa berkas gambar (JPG, PNG, WEBP).",
        });
        return;
      }
      setCompressingFoto(true);
      try {
        const compressed = await compressImageToDataUrl(file);
        setFotoDataUrl(compressed);
      } catch (err: any) {
        setNotification({
          type: "error",
          message: err?.message || "Gagal memproses foto kegiatan.",
        });
      } finally {
        setCompressingFoto(false);
      }
    },
    [],
  );

  const handleSubmitLogbook = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!verifiedSession || submittingLogbook) return;

      const cleanKegiatan = kegiatan.trim();
      if (cleanKegiatan.length < 10) {
        setNotification({
          type: "error",
          message: "Uraian kegiatan PKL wajib diisi minimal 10 karakter.",
        });
        return;
      }

      setSubmittingLogbook(true);
      try {
        const res = await api.post("/pkl/logbook", {
          pkl_verify_token: verifiedSession.token,
          kegiatan: cleanKegiatan,
          kendala: kendala.trim(),
          foto_kegiatan: fotoDataUrl,
        });

        if (res.data?.success) {
          playSound("success");
          setNotification({
            type: "success",
            message:
              res.data.message ||
              "Presensi & logbook harian PKL berhasil disimpan!",
          });
          setVerifiedSession(null);
          setKegiatan("");
          setKendala("");
          setFotoDataUrl(null);
          void fetchPklStatus(true);
        } else {
          setNotification({
            type: "error",
            message: res.data?.message || "Gagal menyimpan logbook PKL.",
          });
        }
      } catch (err: any) {
        const msg =
          err.response?.data?.message || "Gagal menyimpan logbook harian PKL.";
        setNotification({ type: "error", message: msg });
        if (msg.toLowerCase().includes("kedaluwarsa")) {
          setVerifiedSession(null);
          resetLiveness();
        }
      } finally {
        setSubmittingLogbook(false);
      }
    },
    [
      verifiedSession,
      submittingLogbook,
      kegiatan,
      kendala,
      fotoDataUrl,
      playSound,
      fetchPklStatus,
      resetLiveness,
    ],
  );

  const handleRescan = useCallback(() => {
    setVerifiedSession(null);
    resetLiveness();
  }, [resetLiveness]);

  const handleCameraError = useCallback(() => {
    setCamError(
      "Izin kamera ditolak atau kamera tidak ditemukan. Aktifkan izin kamera pada browser Anda.",
    );
  }, []);

  const handleNotifySuccess = useCallback((message: string) => {
    setNotification({ type: "success", message });
  }, []);

  const handleNotifyError = useCallback((message: string) => {
    setNotification({ type: "error", message });
  }, []);

  const handleRefreshFull = useCallback(() => {
    void fetchPklStatus(false);
  }, [fetchPklStatus]);

  return {
    webcamRef,
    loading,
    pklData,
    placement: pklData?.active_placement ?? null,
    todayLogbook: pklData?.today_logbook ?? null,
    history: pklData?.recent_logbooks || [],
    notification,
    setNotification,
    geo,
    hasValidGps,
    refreshLocation,
    camError,
    handleCameraError,
    verifyingFace,
    verifiedSession,
    isFaceDetected,
    isLiveVerified,
    isOfflineFallback,
    livenessHint,
    handleVerifyFace,
    kegiatan,
    setKegiatan,
    kendala,
    setKendala,
    fotoDataUrl,
    setFotoDataUrl,
    compressingFoto,
    handlePhotoSelect,
    submittingLogbook,
    handleSubmitLogbook,
    handleRescan,
    previewFoto,
    setPreviewFoto,
    handleNotifySuccess,
    handleNotifyError,
    handleRefreshFull,
  };
}
