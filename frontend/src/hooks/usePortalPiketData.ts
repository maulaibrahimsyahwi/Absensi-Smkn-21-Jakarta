import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { ToastNotificationProps } from "../components/common/ToastNotification";
import { useAuth } from "../context/AuthContext";
import { useDelayedLoading } from "./useDelayedLoading";
import api from "../services/api";
import { liburService } from "../services/liburService";
import { useRealtimeSubscription } from "../services/realtimeService";
import type { HolidayStatusResponse } from "../types/libur";
import { getPageCache, setPageCache } from "../utils/pageCache";
import {
  DEFAULT_PIKET_SUMMARY,
  addMinutesToHHMM,
  buildUnifiedQueue,
  type PendingIzinItem,
  type PendingPelanggaranItem,
  type PiketTab,
  type PiketTabOption,
  type PortalPiketCachePayload,
  type SummaryDataPiket,
} from "../components/piket/portalPiketTypes";

export function usePortalPiketData() {
  const navigate = useNavigate();
  const { user, isAdmin, saveSignature } = useAuth();

  const piketCacheKey = user?.id ? `portal_piket:${user.id}` : "";
  const initialPiketCache = piketCacheKey
    ? getPageCache<PortalPiketCachePayload>(piketCacheKey)
    : null;

  const [loading, setLoading] = useState<boolean>(!initialPiketCache);
  const [hasLoadedOnce, setHasLoadedOnce] = useState<boolean>(
    Boolean(initialPiketCache),
  );
  const [summaryData, setSummaryData] = useState<SummaryDataPiket>(
    initialPiketCache?.summaryData ?? DEFAULT_PIKET_SUMMARY,
  );
  const showPiketLoader = useDelayedLoading(loading, hasLoadedOnce);

  // Active Triage Tab
  const [activeTab, setActiveTab] = useState<PiketTab>("semua");
  const [processingKey, setProcessingKey] = useState<string | null>(null);

  const [notification, setNotification] =
    useState<ToastNotificationProps["notification"]>(null);
  const [liburStatus, setLiburStatus] = useState<HolidayStatusResponse | null>(
    initialPiketCache?.liburStatus ?? null,
  );

  // Mode Darurat Jaringan (+toleransi presensi)
  const [jamBatasMasuk, setJamBatasMasuk] = useState<string>(
    initialPiketCache?.jamBatasMasuk ?? "06:30",
  );
  const [modeDarurat, setModeDarurat] = useState<boolean>(
    initialPiketCache?.modeDarurat ?? false,
  );
  const [toleransiMenit, setToleransiMenit] = useState<number>(
    initialPiketCache?.toleransiMenit ?? 15,
  );
  const [togglingDarurat, setTogglingDarurat] = useState<boolean>(false);
  const [showDaruratConfirm, setShowDaruratConfirm] = useState<boolean>(false);
  const [selectedToleransi, setSelectedToleransi] = useState<number>(15);

  // Antrean Triage: Izin/Sakit Menunggu & Catatan Siswa (Lapor Mandiri / Prestasi)
  const [pendingIzin, setPendingIzin] = useState<PendingIzinItem[]>(
    initialPiketCache?.pendingIzin ?? [],
  );
  const [pendingPelanggaran, setPendingPelanggaran] = useState<
    PendingPelanggaranItem[]
  >(initialPiketCache?.pendingPelanggaran ?? []);

  // Notifikasi izin siswa untuk guru piket
  const [pengajuanList, setPengajuanList] = useState<any[]>(
    initialPiketCache?.pengajuanList ?? [],
  );
  const [dismissedNotifIds, setDismissedNotifIds] = useState<
    (string | number)[]
  >(() => {
    try {
      const raw = localStorage.getItem(`read_piket_notif_${user?.id}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const handleDismissNotif = (notifId: string | number) => {
    setDismissedNotifIds((prev) => {
      const next = [...prev, notifId];
      if (user?.id) {
        localStorage.setItem(
          `read_piket_notif_${user.id}`,
          JSON.stringify(next),
        );
      }
      return next;
    });
  };

  const handleDismissAllNotif = () => {
    const allIds = pengajuanList.map((n) => n.id);
    setDismissedNotifIds(allIds);
    if (user?.id) {
      localStorage.setItem(
        `read_piket_notif_${user.id}`,
        JSON.stringify(allIds),
      );
    }
  };

  // Ringkasan operasional hari ini, antrean izin, & catatan siswa
  const fetchSummary = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [
          resSummary,
          resNotif,
          resLibur,
          resDarurat,
          resPelanggaran,
          resPendingIzin,
        ] = await Promise.allSettled([
          api.get("/piket/summary_today"),
          api.get("/piket/notifikasi"),
          liburService.getStatusToday(),
          api.get("/piket/mode_darurat"),
          api.get("/pelanggaran?status_verifikasi=Menunggu Konfirmasi"),
          api.get("/pengajuan_izin?status=Menunggu"),
        ]);

        let nextSummary = summaryData;
        let nextNotif = pengajuanList;
        let nextLibur = liburStatus;
        let nextJamBatas = jamBatasMasuk;
        let nextModeDarurat = modeDarurat;
        let nextToleransi = toleransiMenit;
        let nextPendingPelanggaran = pendingPelanggaran;
        let nextPendingIzin = pendingIzin;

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
        if (resLibur.status === "fulfilled" && resLibur.value?.success) {
          nextLibur = resLibur.value as HolidayStatusResponse;
          setLiburStatus(nextLibur);
          if (
            !isAdmin &&
            user?.role !== "admin" &&
            !resLibur.value.is_school_day
          ) {
            navigate("/libur", { replace: true });
            return;
          }
        }
        if (
          resDarurat.status === "fulfilled" &&
          resDarurat.value.data?.success
        ) {
          const payload = resDarurat.value.data;
          const cfg = payload?.data || {};
          nextModeDarurat = Boolean(
            payload.mode_darurat ?? cfg.mode_darurat_jaringan ?? false,
          );
          nextToleransi = Number(
            payload.toleransi_menit ?? cfg.toleransi_darurat_menit ?? 15,
          );
          setModeDarurat(nextModeDarurat);
          setToleransiMenit(nextToleransi);
          if (cfg.jam_batas_masuk) {
            nextJamBatas = String(cfg.jam_batas_masuk).slice(0, 5);
            setJamBatasMasuk(nextJamBatas);
          }
        }
        if (
          resPelanggaran.status === "fulfilled" &&
          resPelanggaran.value.data?.success
        ) {
          nextPendingPelanggaran = resPelanggaran.value.data.data || [];
          setPendingPelanggaran(nextPendingPelanggaran);
        }
        if (
          resPendingIzin.status === "fulfilled" &&
          Array.isArray(resPendingIzin.value.data)
        ) {
          nextPendingIzin = resPendingIzin.value.data;
          setPendingIzin(nextPendingIzin);
        }

        setHasLoadedOnce(true);
        if (piketCacheKey) {
          setPageCache(piketCacheKey, {
            summaryData: nextSummary,
            pengajuanList: nextNotif,
            liburStatus: nextLibur,
            jamBatasMasuk: nextJamBatas,
            modeDarurat: nextModeDarurat,
            toleransiMenit: nextToleransi,
            pendingIzin: nextPendingIzin,
            pendingPelanggaran: nextPendingPelanggaran,
          });
        }
      } catch {
        // Fallback silent
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [isAdmin, navigate, piketCacheKey, user],
  );

  useEffect(() => {
    fetchSummary(Boolean(initialPiketCache));
  }, [fetchSummary]);

  // Sinkronisasi realtime lintas tab & perangkat meja piket
  useRealtimeSubscription(
    ["piket", "presensi", "izin", "pelanggaran", "libur", "siswa"],
    () => {
      fetchSummary();
    },
  );

  const handleSaveSignature = async (dataUrl: string) => {
    try {
      const res = await saveSignature(dataUrl);
      if (res.success) {
        setNotification({
          type: "success",
          message: "Tanda tangan digital Guru Piket berhasil disimpan!",
        });
      }
    } catch {
      setNotification({
        type: "error",
        message: "Gagal menyimpan tanda tangan digital.",
      });
    }
  };

  const handleToggleModeDarurat = () => {
    setSelectedToleransi(toleransiMenit || 15);
    setShowDaruratConfirm(true);
  };

  const executeToggleModeDarurat = async () => {
    const nextStatus = !modeDarurat;
    setTogglingDarurat(true);
    try {
      const res = await api.post("/piket/mode_darurat", {
        status: nextStatus,
        toleransi_menit: nextStatus ? selectedToleransi : toleransiMenit,
        keterangan: nextStatus
          ? `Diaktifkan oleh ${user?.nama || "Guru Piket"} (+${selectedToleransi} menit) karena kendala jaringan di gerbang`
          : "",
      });
      if (res.data?.success) {
        setModeDarurat(nextStatus);
        if (nextStatus) {
          setToleransiMenit(selectedToleransi);
        }
        setShowDaruratConfirm(false);
        setNotification({
          type: "success",
          message:
            res.data.message ||
            (nextStatus
              ? `Mode Darurat Jaringan Aktif (+${selectedToleransi} Menit Toleransi)`
              : "Mode Darurat Dinonaktifkan, kembali normal"),
        });
      } else {
        setNotification({
          type: "error",
          message: res.data?.message || "Gagal mengubah status Mode Darurat.",
        });
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.response?.data?.message || "Gagal mengubah mode darurat.",
      });
    } finally {
      setTogglingDarurat(false);
    }
  };

  const handleQuickChangeToleransi = async (menit: number) => {
    if (togglingDarurat || menit === toleransiMenit) return;
    setTogglingDarurat(true);
    try {
      const res = await api.post("/piket/mode_darurat", {
        status: true,
        toleransi_menit: menit,
        keterangan: `Toleransi disesuaikan menjadi +${menit} menit oleh ${user?.nama || "Guru Piket"}`,
      });
      if (res.data?.success) {
        setToleransiMenit(menit);
        setNotification({
          type: "success",
          message: `Toleransi darurat diperbarui menjadi +${menit} menit.`,
        });
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        message:
          err.response?.data?.message || "Gagal memperbarui toleransi darurat.",
      });
    } finally {
      setTogglingDarurat(false);
    }
  };

  const handleVerifikasiIzin = async (
    id: number | string,
    aksi: "Disetujui" | "Ditolak",
  ) => {
    const key = `izin-${id}`;
    setProcessingKey(key);
    try {
      const res = await api.post(`/pengajuan_izin/${id}/verifikasi`, {
        aksi,
        catatan:
          aksi === "Disetujui"
            ? `Disetujui oleh ${user?.nama || "Guru Piket"}`
            : `Ditolak oleh ${user?.nama || "Guru Piket"}`,
      });
      if (res.data?.success) {
        setNotification({
          type: "success",
          message:
            res.data.message ||
            `Pengajuan izin berhasil ${aksi.toLowerCase()}.`,
        });
        setPendingIzin((prev) => prev.filter((item) => item.id !== id));
        fetchSummary();
      } else {
        setNotification({
          type: "error",
          message: res.data?.message || "Gagal memverifikasi pengajuan izin.",
        });
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        message:
          err.response?.data?.message ||
          "Terjadi kesalahan saat memverifikasi izin.",
      });
    } finally {
      setProcessingKey(null);
    }
  };

  const handleKonfirmasiPelanggaran = async (
    id: number | string,
    tindakan: "setujui" | "tolak",
  ) => {
    const key = `catatan-${id}`;
    setProcessingKey(key);
    try {
      const res = await api.post(`/pelanggaran/${id}/konfirmasi`, {
        aksi: tindakan,
        tindakan,
      });
      if (res.data?.success) {
        setNotification({
          type: "success",
          message: res.data.message,
        });
        setPendingPelanggaran((prev) => prev.filter((p) => p.id !== id));
        fetchSummary();
      } else {
        setNotification({
          type: "error",
          message:
            res.data?.message || "Gagal memproses verifikasi catatan siswa.",
        });
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.response?.data?.message || "Terjadi kesalahan.",
      });
    } finally {
      setProcessingKey(null);
    }
  };

  // Gabungkan antrean verifikasi (Izin/Sakit + Catatan Siswa)
  const unifiedQueue = useMemo(
    () => buildUnifiedQueue(pendingIzin, pendingPelanggaran),
    [pendingIzin, pendingPelanggaran],
  );

  const filteredQueue = useMemo(() => {
    if (activeTab === "semua") return unifiedQueue;
    if (activeTab === "izin")
      return unifiedQueue.filter((item) => item.type === "izin");
    if (activeTab === "catatan")
      return unifiedQueue.filter((item) => item.type === "catatan");
    return [];
  }, [activeTab, unifiedQueue]);

  const izinCount = pendingIzin.length;
  const catatanCount = pendingPelanggaran.length;
  const totalActionCount = izinCount + catatanCount;
  const slipCount = summaryData.recent_izin?.length || 0;

  const tabOptions: PiketTabOption[] = [
    {
      key: "semua",
      label: "Perlu tindakan",
      sub: "Semua antrean",
      count: totalActionCount,
      dot: "bg-amber-500",
    },
    {
      key: "izin",
      label: "Izin & Sakit",
      sub: "Verifikasi surat",
      count: izinCount,
      dot: "bg-blue-500",
    },
    {
      key: "catatan",
      label: "Catatan siswa",
      sub: "Lapor & prestasi",
      count: catatanCount,
      dot: "bg-rose-500",
    },
    {
      key: "slip",
      label: "Slip hari ini",
      sub: "Masuk / keluar",
      count: slipCount,
      dot: "bg-emerald-500",
    },
  ];

  const effectiveDeadline = modeDarurat
    ? addMinutesToHHMM(jamBatasMasuk, toleransiMenit)
    : jamBatasMasuk;

  return {
    user,
    isAdmin,
    navigate,
    summaryData,
    showPiketLoader,
    activeTab,
    setActiveTab,
    processingKey,
    notification,
    setNotification,
    liburStatus,
    jamBatasMasuk,
    modeDarurat,
    toleransiMenit,
    togglingDarurat,
    showDaruratConfirm,
    setShowDaruratConfirm,
    selectedToleransi,
    setSelectedToleransi,
    pengajuanList,
    dismissedNotifIds,
    filteredQueue,
    izinCount,
    catatanCount,
    totalActionCount,
    slipCount,
    tabOptions,
    effectiveDeadline,
    fetchSummary,
    handleDismissNotif,
    handleDismissAllNotif,
    handleSaveSignature,
    handleToggleModeDarurat,
    executeToggleModeDarurat,
    handleQuickChangeToleransi,
    handleVerifikasiIzin,
    handleKonfirmasiPelanggaran,
  };
}
