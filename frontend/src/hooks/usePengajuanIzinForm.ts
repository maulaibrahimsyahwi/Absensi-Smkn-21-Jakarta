import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useNavigationHistory } from "../context/NavigationHistoryContext";
import { getCurrentLocation } from "../utils/geoUtils";
import { realtimeService } from "../services/realtimeService";
import {
  SIMULATED_DEV_COORDS,
  getTodayWibDateString,
  hitungDurasiHari,
  processSuratAttachmentFile,
  type ChecklistItem,
  type GeoLocationState,
  type JenisIzin,
  type SiswaRingkas,
  type SubmittedIzinReceipt,
  type SuratMeta,
} from "../components/izin/pengajuanIzinTypes";

export function usePengajuanIzinForm() {
  const { user, isSiswa, isPiket, isAdmin, saveSignature } = useAuth();
  const { goBack } = useNavigationHistory();

  const backTarget = isSiswa
    ? "/portal-siswa"
    : isPiket
      ? "/portal-piket"
      : isAdmin
        ? "/portal-admin"
        : "/";

  const todayStr = useMemo(() => getTodayWibDateString(), []);

  // State NIS & pencarian siswa (khusus staf/admin; untuk siswa diturunkan langsung dari user auth)
  const [nisInput, setNisInput] = useState("");
  const [checkingNis, setCheckingNis] = useState(false);
  const [lookedUpSiswa, setLookedUpSiswa] = useState<SiswaRingkas | null>(null);
  const [nisError, setNisError] = useState("");

  const nis = isSiswa && user?.nis ? user.nis : nisInput;
  const siswaData: SiswaRingkas | null = useMemo(
    () =>
      isSiswa && user?.nis
        ? { id: user.id, nama: user.nama, nis: user.nis, kelas: user.kelas }
        : lookedUpSiswa,
    [isSiswa, user, lookedUpSiswa],
  );

  // State formulir utama
  const [jenis, setJenis] = useState<JenisIzin>("Sakit");
  const [tanggalMulai, setTanggalMulai] = useState(todayStr);
  const [tanggalSelesai, setTanggalSelesai] = useState(todayStr);
  const [alasan, setAlasan] = useState("");
  const [suratBukti, setSuratBukti] = useState<string | null>(null);
  const [suratPreview, setSuratPreview] = useState<string | null>(null);
  const [suratMeta, setSuratMeta] = useState<SuratMeta | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Tanda tangan: undefined berarti mengikuti profil awal siswa; string/null berarti override manual pengguna
  const [signatureOverride, setSignatureOverride] = useState<
    string | null | undefined
  >(undefined);
  const studentSignature =
    signatureOverride !== undefined
      ? signatureOverride
      : isSiswa
        ? user?.tanda_tangan || null
        : null;
  const [showSigModal, setShowSigModal] = useState(false);

  // GPS Location State
  const [geoLoc, setGeoLoc] = useState<GeoLocationState>({
    latitude: null,
    longitude: null,
    accuracy: null,
    loading: false,
    error: null,
  });

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const errorRef = useRef<HTMLDivElement | null>(null);
  const [submittedData, setSubmittedData] =
    useState<SubmittedIzinReceipt | null>(null);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (errorMsg && errorRef.current) {
      errorRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [errorMsg]);

  const ambilLokasiGPS = useCallback(() => {
    setGeoLoc((prev) => ({ ...prev, loading: true, error: null }));
    getCurrentLocation()
      .then((loc) => {
        setGeoLoc({
          latitude: loc.latitude,
          longitude: loc.longitude,
          accuracy: loc.accuracy ?? null,
          loading: false,
          error: null,
          simulated: false,
        });
        setErrorMsg("");
      })
      .catch((err) => {
        setGeoLoc((prev) => ({
          ...prev,
          loading: false,
          error: err.message,
        }));
      });
  }, []);

  const handleSimulasiLokasi = useCallback(() => {
    setGeoLoc({
      latitude: SIMULATED_DEV_COORDS.latitude,
      longitude: SIMULATED_DEV_COORDS.longitude,
      accuracy: SIMULATED_DEV_COORDS.accuracy,
      loading: false,
      error: null,
      simulated: true,
    });
    setErrorMsg("");
  }, []);

  // Deteksi lokasi awal secara aman tanpa sinkron setState langsung di tubuh effect
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        ambilLokasiGPS();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [ambilLokasiGPS]);

  const handleNisChange = useCallback((rawValue: string) => {
    const clean = rawValue.replace(/\D/g, "");
    setNisInput(clean);
    if (clean.trim().length < 4) {
      setLookedUpSiswa(null);
      setNisError("");
    }
  }, []);

  // Otomatis cek NIS saat staf/admin selesai mengetik (>= 4 digit)
  useEffect(() => {
    if (isSiswa) return;
    const trimmedNis = nisInput.trim();
    if (trimmedNis.length < 4) {
      return;
    }

    const timer = setTimeout(async () => {
      setCheckingNis(true);
      setNisError("");
      try {
        const res = await api.get(
          `/cek_siswa_nis/${encodeURIComponent(trimmedNis)}`,
        );
        if (res.data && res.data.success) {
          setLookedUpSiswa(res.data.siswa);
          setNisError("");
        } else {
          setLookedUpSiswa(null);
          setNisError("Siswa dengan NIS ini tidak ditemukan");
        }
      } catch (err: any) {
        setLookedUpSiswa(null);
        setNisError(
          err.response?.data?.message ||
            "NIS tidak terdaftar dalam sistem SMKN 21",
        );
      } finally {
        setCheckingNis(false);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [nisInput, isSiswa]);

  const handleTanggalMulaiChange = useCallback(
    (val: string) => {
      setTanggalMulai(val);
      if (val > tanggalSelesai) {
        setTanggalSelesai(val);
      }
    },
    [tanggalSelesai],
  );

  const handleSaveSignature = useCallback(
    async (dataUrl: string) => {
      setSignatureOverride(dataUrl);
      if (user && isSiswa && !user.has_signature && !user.tanda_tangan) {
        await saveSignature(dataUrl);
      }
    },
    [user, isSiswa, saveSignature],
  );

  const handleClearSignature = useCallback(() => {
    setSignatureOverride(null);
  }, []);

  const processSelectedFile = useCallback(async (file: File | undefined) => {
    if (!file) return;
    const processed = await processSuratAttachmentFile(file);
    if (!processed.ok) {
      setErrorMsg(processed.error);
      return;
    }
    setErrorMsg("");
    setSuratBukti(processed.dataUrl);
    setSuratPreview(processed.dataUrl);
    setSuratMeta(processed.meta);
  }, []);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      void processSelectedFile(file);
      e.target.value = "";
    },
    [processSelectedFile],
  );

  const handleDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (!isDragging) setIsDragging(true);
    },
    [isDragging],
  );

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      const file = e.dataTransfer?.files?.[0];
      void processSelectedFile(file);
    },
    [processSelectedFile],
  );

  const handleHapusFoto = useCallback(() => {
    setSuratBukti(null);
    setSuratPreview(null);
    setSuratMeta(null);
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (galleryInputRef.current) galleryInputRef.current.value = "";
  }, []);

  const durasiHari = useMemo(
    () => hitungDurasiHari(tanggalMulai, tanggalSelesai),
    [tanggalMulai, tanggalSelesai],
  );

  const checks: ChecklistItem[] = useMemo(
    () => [
      { label: "Data Siswa", ok: !!siswaData },
      { label: "Alasan", ok: alasan.trim().length >= 5 },
      { label: "Foto Bukti", ok: !!suratBukti },
      { label: "Tanda Tangan", ok: !!studentSignature },
      { label: "Lokasi GPS", ok: !!geoLoc.latitude },
    ],
    [siswaData, alasan, suratBukti, studentSignature, geoLoc.latitude],
  );

  const completedCount = checks.filter((c) => c.ok).length;
  const isFormComplete = completedCount === checks.length;

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setErrorMsg("");

      if (isSiswa && user?.status === "Alumni") {
        setErrorMsg("Akun berstatus Alumni / Lulus tidak dapat mengajukan izin.");
        return;
      }

      if (!siswaData) {
        setErrorMsg("Harap masukkan NIS yang valid dan terdaftar.");
        return;
      }

      if (!tanggalMulai || !tanggalSelesai) {
        setErrorMsg("Tanggal mulai dan selesai wajib dipilih.");
        return;
      }

      if (tanggalSelesai < tanggalMulai) {
        setErrorMsg("Tanggal selesai tidak boleh sebelum tanggal mulai.");
        return;
      }

      if (!alasan.trim()) {
        setErrorMsg("Alasan / keterangan ketidakhadiran wajib diisi.");
        return;
      }

      if (alasan.trim().length > 200) {
        setErrorMsg("Alasan ketidakhadiran maksimal 200 karakter.");
        return;
      }

      if (!suratBukti) {
        setErrorMsg(
          `Foto Surat Keterangan / Bukti wajib diunggah (${jenis === "Sakit" ? "Surat Dokter / Resep Obat" : "Surat Permohonan Orang Tua"}).`,
        );
        return;
      }

      if (!geoLoc.latitude || !geoLoc.longitude) {
        setErrorMsg(
          "Titik lokasi GPS wajib terdeteksi saat mengajukan izin / sakit. Harap aktifkan izin GPS browser Anda dan klik 'Deteksi GPS'.",
        );
        return;
      }

      if (!studentSignature) {
        setErrorMsg(
          "Tanda tangan digital siswa / orang tua wajib dibubuhkan sebelum mengajukan izin.",
        );
        setShowSigModal(true);
        return;
      }

      setLoading(true);
      try {
        const res = await api.post("/pengajuan_izin", {
          nis: siswaData.nis,
          jenis,
          tanggal_mulai: tanggalMulai,
          tanggal_selesai: tanggalSelesai,
          alasan: alasan.trim(),
          surat_bukti: suratBukti,
          tanda_tangan_siswa: studentSignature || null,
          latitude: geoLoc.latitude,
          longitude: geoLoc.longitude,
          lokasi_teks: geoLoc.accuracy
            ? `Akurasi ±${Math.round(geoLoc.accuracy)}m`
            : null,
        });

        if (res.data && res.data.success) {
          realtimeService.notifyLocalMutation(["izin", "presensi"]);
          setSubmittedData({
            ...res.data.data,
            latitude: geoLoc.latitude,
            longitude: geoLoc.longitude,
            durasi: durasiHari,
          });
        } else {
          setErrorMsg(res.data?.message || "Gagal mengirim pengajuan izin.");
        }
      } catch (err: any) {
        setErrorMsg(
          err.response?.data?.message ||
            "Terjadi kesalahan saat mengirim pengajuan. Pastikan koneksi server aktif.",
        );
      } finally {
        setLoading(false);
      }
    },
    [
      isSiswa,
      user?.status,
      siswaData,
      tanggalMulai,
      tanggalSelesai,
      alasan,
      suratBukti,
      jenis,
      geoLoc.latitude,
      geoLoc.longitude,
      geoLoc.accuracy,
      studentSignature,
      durasiHari,
    ],
  );

  const handleReset = useCallback(() => {
    setSubmittedData(null);
    if (!isSiswa) {
      setNisInput("");
      setLookedUpSiswa(null);
      setSignatureOverride(null);
    }
    setNisError("");
    setJenis("Sakit");
    setTanggalMulai(todayStr);
    setTanggalSelesai(todayStr);
    setAlasan("");
    setSuratBukti(null);
    setSuratPreview(null);
    setSuratMeta(null);
    setErrorMsg("");
    ambilLokasiGPS();
  }, [isSiswa, todayStr, ambilLokasiGPS]);

  const handleGoBack = useCallback(() => {
    goBack(backTarget);
  }, [goBack, backTarget]);

  const handleGoBackAlumni = useCallback(() => {
    goBack("/portal-siswa");
  }, [goBack]);

  return {
    user,
    isSiswa,
    nis,
    checkingNis,
    siswaData,
    nisError,
    handleNisChange,
    jenis,
    setJenis,
    tanggalMulai,
    tanggalSelesai,
    setTanggalSelesai,
    handleTanggalMulaiChange,
    durasiHari,
    alasan,
    setAlasan,
    suratBukti,
    suratPreview,
    suratMeta,
    isDragging,
    cameraInputRef,
    galleryInputRef,
    handleFileChange,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleHapusFoto,
    studentSignature,
    showSigModal,
    setShowSigModal,
    handleSaveSignature,
    handleClearSignature,
    geoLoc,
    ambilLokasiGPS,
    handleSimulasiLokasi,
    checks,
    completedCount,
    isFormComplete,
    loading,
    errorMsg,
    errorRef,
    submittedData,
    handleSubmit,
    handleReset,
    handleGoBack,
    handleGoBackAlumni,
  };
}
