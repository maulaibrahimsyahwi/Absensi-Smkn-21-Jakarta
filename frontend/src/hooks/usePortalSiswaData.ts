import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { ToastNotificationData } from "../components/common/ToastNotification";
import { useAuth } from "../context/AuthContext";
import { getStatusPembinaan } from "../data/pelanggaranData";
import { useDelayedLoading } from "./useDelayedLoading";
import api from "../services/api";
import {
  isPushSupported,
  isSubscribedToPush,
  subscribeToPush,
} from "../services/pushNotificationService";
import { useRealtimeSubscription } from "../services/realtimeService";
import type { Pelanggaran } from "../types/pelanggaran";
import { playNotificationSound } from "../utils/audioUtils";
import { getPageCache, setPageCache } from "../utils/pageCache";
import {
  computeAlumniExpiryInfo,
  computeDisciplineSummary,
  computeMorningWindow,
  getNowWibParts,
  type PengajuanIzinItem,
  type PersonalDataResponse,
  type PklStatusSummary,
  type PortalSiswaCachePayload,
  type PresensiTodayStatus,
  type PushSubscriptionStatus,
  type RekapStatistik,
} from "../components/siswa/portalSiswaTypes";

const BIOMETRIC_LOCKED_MESSAGE =
  "Lakukan perekaman biometrik wajah melalui Admin / Tata Usaha terlebih dahulu";

export function usePortalSiswaData() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, saveSignature, updateUserProfile } = useAuth();

  const cacheKey = user?.id ? `portal_siswa:${user.id}` : "";
  const initialCache = cacheKey
    ? getPageCache<PortalSiswaCachePayload>(cacheKey)
    : null;

  const [loading, setLoading] = useState(!initialCache?.personalData);
  const [personalData, setPersonalData] = useState<PersonalDataResponse | null>(
    initialCache?.personalData ?? null,
  );
  const [todayPresensi, setTodayPresensi] =
    useState<PresensiTodayStatus | null>(initialCache?.todayPresensi ?? null);
  const [pklStatus, setPklStatus] = useState<PklStatusSummary | null>(
    initialCache?.pklStatus ?? null,
  );
  const [notification, setNotification] =
    useState<ToastNotificationData | null>(null);
  const [pelanggaranList, setPelanggaranList] = useState<Pelanggaran[]>(
    initialCache?.pelanggaranList ?? [],
  );
  const [notifikasiList, setNotifikasiList] = useState<any[]>(
    initialCache?.notifikasiList ?? [],
  );
  const showInitialSkeleton = useDelayedLoading(loading, Boolean(personalData));
  const prevNotifIdsRef = useRef<(string | number)[] | null>(null);
  const prevPengajuanRef = useRef<PengajuanIzinItem[] | null>(null);
  const [wibNow, setWibNow] = useState(() => getNowWibParts());

  // Perbarui jam WIB setiap 30 detik untuk garis progres jendela pagi
  useEffect(() => {
    const id = setInterval(() => setWibNow(getNowWibParts()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Jika belum login, arahkan ke halaman login
  useEffect(() => {
    if (!user) {
      navigate("/login");
    }
  }, [user, navigate]);

  // Peringatan saat dialihkan dari rute operasional yang terkunci
  useEffect(() => {
    if (location.state?.biometricLocked) {
      setNotification({
        type: "error",
        message: BIOMETRIC_LOCKED_MESSAGE,
      });
      navigate(location.pathname + location.search, {
        replace: true,
        state: null,
      });
    }
  }, [location.state, location.pathname, location.search, navigate]);

  const fetchPersonalData = async (isSilent = false) => {
    if (!user) return;
    if (!isSilent) setLoading(true);
    try {
      const [resRekap, resPelanggaran, resNotif, resToday, resPkl] =
        await Promise.allSettled([
          api.get("/siswa/me/rekap", {
            params: { siswa_id: user.id, nis: user.nis },
          }),
          api.get("/pelanggaran", {
            params: { siswa_id: user.id, nis: user.nis },
          }),
          api.get("/siswa/notifikasi"),
          api.get("/presensi/status_today"),
          api.get("/pkl/me"),
        ]);

      let nextPersonalData = personalData;
      let nextTodayPresensi = todayPresensi;
      let nextPklStatus = pklStatus;
      let nextPelanggaranList = pelanggaranList;
      let nextNotifikasiList = notifikasiList;

      if (
        resRekap.status === "fulfilled" &&
        resRekap.value?.data &&
        resRekap.value.data.success
      ) {
        const newRekap = resRekap.value.data;
        const newPengajuan = newRekap.riwayat_pengajuan || [];

        if (
          newRekap.siswa &&
          (newRekap.siswa.status !== user?.status ||
            newRekap.siswa.jenis_kelamin !== user?.jenis_kelamin ||
            newRekap.siswa.kelas !== user?.kelas ||
            newRekap.siswa.nama !== user?.nama ||
            Boolean(newRekap.siswa.is_ketua_kelas) !==
              Boolean(user?.is_ketua_kelas))
        ) {
          updateUserProfile({
            status: newRekap.siswa.status,
            kelas: newRekap.siswa.kelas,
            nama: newRekap.siswa.nama,
            jenis_kelamin: newRekap.siswa.jenis_kelamin,
            is_ketua_kelas: Boolean(newRekap.siswa.is_ketua_kelas),
          });
        }

        if (
          newRekap.status_hari_ini &&
          !newRekap.status_hari_ini.is_school_day
        ) {
          navigate("/libur", { replace: true });
          return;
        }

        prevPengajuanRef.current = newPengajuan;
        nextPersonalData = newRekap;
        setPersonalData(newRekap);
      }

      if (
        resToday.status === "fulfilled" &&
        resToday.value?.data &&
        resToday.value.data.success
      ) {
        nextTodayPresensi = resToday.value.data;
        setTodayPresensi(resToday.value.data);
      }

      if (
        resPkl.status === "fulfilled" &&
        resPkl.value?.data &&
        resPkl.value.data.success
      ) {
        nextPklStatus = resPkl.value.data;
        setPklStatus(resPkl.value.data);
      }

      if (
        resPelanggaran.status === "fulfilled" &&
        resPelanggaran.value?.data &&
        resPelanggaran.value.data.success
      ) {
        nextPelanggaranList = resPelanggaran.value.data.data || [];
        setPelanggaranList(nextPelanggaranList);
      }

      if (
        resNotif.status === "fulfilled" &&
        resNotif.value?.data &&
        resNotif.value.data.success
      ) {
        const incomingNotifs = resNotif.value.data.notifikasi || [];
        nextNotifikasiList = incomingNotifs;
        setNotifikasiList(incomingNotifs);

        if (prevNotifIdsRef.current !== null) {
          const oldIds = prevNotifIdsRef.current;
          const freshItems = incomingNotifs.filter(
            (item: any) => !oldIds.includes(item.id),
          );
          if (freshItems.length > 0) {
            const topItem = freshItems[0];
            const isDanger = freshItems.some(
              (i: any) => i.category === "danger",
            );
            const isSuccess = freshItems.some(
              (i: any) => i.category === "success",
            );
            if (isDanger) {
              playNotificationSound("error");
              setNotification({
                type: "error",
                message: `${topItem.judul}: ${topItem.pesan}`,
              });
            } else if (isSuccess) {
              playNotificationSound("success");
              setNotification({
                type: "success",
                message: `${topItem.judul}: ${topItem.pesan}`,
              });
            } else {
              playNotificationSound("info");
              setNotification({
                type: "info",
                message: `${topItem.judul}: ${topItem.pesan}`,
              });
            }
          }
        }
        prevNotifIdsRef.current = incomingNotifs.map((n: any) => n.id);
      }

      if (cacheKey && nextPersonalData) {
        setPageCache<PortalSiswaCachePayload>(cacheKey, {
          personalData: nextPersonalData,
          todayPresensi: nextTodayPresensi,
          pklStatus: nextPklStatus,
          pelanggaranList: nextPelanggaranList,
          notifikasiList: nextNotifikasiList,
        });
      }
    } catch (err) {
      if (!isSilent) {
        console.error("Gagal memuat rekap pribadi siswa:", err);
      }
    } finally {
      if (!isSilent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const cached = cacheKey
      ? getPageCache<PortalSiswaCachePayload>(cacheKey)
      : null;
    void fetchPersonalData(Boolean(cached?.personalData));
  }, [user]);

  useRealtimeSubscription(
    [
      "presensi",
      "izin",
      "pelanggaran",
      "piket",
      "siswa",
      "pjj",
      "libur",
      "pkl",
    ],
    () => {
      void fetchPersonalData(true);
    },
  );

  // Poin bersih: total pelanggaran dikurangi prestasi terkonfirmasi
  const { totalPoinPelanggaran, totalPoinPrestasi, netPoinKedisiplinan } =
    useMemo(() => computeDisciplineSummary(pelanggaranList), [pelanggaranList]);

  const statusKedisiplinan = useMemo(
    () => getStatusPembinaan(netPoinKedisiplinan),
    [netPoinKedisiplinan],
  );

  // Web Push Notification State (PWA)
  const [pushStatus, setPushStatus] =
    useState<PushSubscriptionStatus>("checking");
  const [subscribingPush, setSubscribingPush] = useState(false);
  const [dismissedPushBanner, setDismissedPushBanner] = useState(() => {
    return localStorage.getItem("dismissed_pwa_push_banner") === "1";
  });

  useEffect(() => {
    if (!isPushSupported()) {
      setPushStatus("unsupported");
      return;
    }
    void isSubscribedToPush().then((subscribed) => {
      setPushStatus(subscribed ? "subscribed" : "unsubscribed");
    });
  }, []);

  const handleEnablePush = async () => {
    setSubscribingPush(true);
    const res = await subscribeToPush();
    setSubscribingPush(false);
    if (res.success) {
      setPushStatus("subscribed");
      playNotificationSound("success");
      setNotification({
        type: "success",
        message:
          "Notifikasi Web Push PWA berhasil diaktifkan! Pengingat presensi akan muncul di layar HP Anda.",
      });
    } else {
      playNotificationSound("error");
      setNotification({
        type: "error",
        message: res.message,
      });
    }
  };

  const handleDismissPushBanner = () => {
    setDismissedPushBanner(true);
    localStorage.setItem("dismissed_pwa_push_banner", "1");
  };

  const [dismissedNotifIds, setDismissedNotifIds] = useState<
    (string | number)[]
  >(() => {
    try {
      const raw = localStorage.getItem(`read_izin_notif_${user?.id}`);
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
          `read_izin_notif_${user.id}`,
          JSON.stringify(next),
        );
      }
      return next;
    });
  };

  const handleDismissAllNotif = () => {
    const all = (personalData?.riwayat_pengajuan || [])
      .filter(
        (n) =>
          n.status_pengajuan === "Disetujui" ||
          n.status_pengajuan === "Ditolak",
      )
      .map((n) => n.id);
    setDismissedNotifIds(all);
    if (user?.id) {
      localStorage.setItem(`read_izin_notif_${user.id}`, JSON.stringify(all));
    }
  };

  const handleSaveSignature = async (sigBase64: string) => {
    const res = await saveSignature(sigBase64);
    if (res.success) {
      setNotification({
        type: "success",
        message: "Tanda tangan digital Anda berhasil disimpan!",
      });
      void fetchPersonalData();
    } else {
      setNotification({
        type: "error",
        message: res.message || "Gagal menyimpan tanda tangan digital",
      });
    }
  };

  const stat: RekapStatistik = personalData?.statistik || {
    total_hadir: 0,
    tepat_waktu: 0,
    terlambat: 0,
    sakit: 0,
    izin: 0,
    alpa: 0,
  };
  const alpaCount = stat.alpa ?? 0;
  const totalRecordedDays =
    (stat.total_hadir || 0) + (stat.sakit || 0) + (stat.izin || 0) + alpaCount;
  const attendancePct =
    totalRecordedDays > 0
      ? Math.round(((stat.total_hadir || 0) / totalRecordedDays) * 1000) / 10
      : null;

  const isAlumni =
    user?.status === "Alumni" || personalData?.siswa?.status === "Alumni";
  const hasSignature = Boolean(user?.has_signature || user?.tanda_tangan);

  // Masa aktif akun alumni (3 bulan / 90 hari sejak tanggal_lulus)
  const alumniExpInfo = useMemo(
    () =>
      computeAlumniExpiryInfo(
        isAlumni,
        user?.tanggal_lulus || personalData?.siswa?.tanggal_lulus,
      ),
    [isAlumni, user?.tanggal_lulus, personalData?.siswa?.tanggal_lulus],
  );

  // Kalkulasi jendela waktu pagi (jam_buka -> jam_batas)
  const morningWindow = useMemo(
    () =>
      computeMorningWindow(
        todayPresensi?.jam_buka,
        todayPresensi?.jam_batas,
        wibNow.minutes,
      ),
    [todayPresensi?.jam_buka, todayPresensi?.jam_batas, wibNow.minutes],
  );

  const semesterLabel = personalData?.periode?.semester
    ? `Semester ${personalData.periode.semester}${personalData.periode.tahun_ajaran ? ` · ${personalData.periode.tahun_ajaran}` : ""}`
    : "Semester berjalan";

  const handleGoPresensi = () => {
    if (!user?.terdaftar) {
      setNotification({ type: "error", message: BIOMETRIC_LOCKED_MESSAGE });
      return;
    }
    navigate("/harian");
  };

  const handleGoIzin = () => {
    if (!user?.terdaftar) {
      setNotification({ type: "error", message: BIOMETRIC_LOCKED_MESSAGE });
      return;
    }
    navigate("/izin");
  };

  const handleNotifNavigate = (target: unknown) => {
    if (typeof target === "string") {
      navigate(target);
    }
  };

  const handleNotifActionClick = (notif: { action_url?: string }) => {
    if (notif.action_url === "modal_face") {
      setNotification({
        type: "error",
        message:
          "Perekaman biometrik wajah wajib dilakukan melalui Administrator / Tata Usaha Sekolah",
      });
    } else if (notif.action_url) {
      navigate(notif.action_url);
    }
  };

  return {
    user,
    loading,
    showInitialSkeleton,
    personalData,
    todayPresensi,
    pklStatus,
    pelanggaranList,
    notifikasiList,
    notification,
    setNotification,
    wibNow,
    stat,
    alpaCount,
    totalRecordedDays,
    attendancePct,
    isAlumni,
    hasSignature,
    alumniExpInfo,
    morningWindow,
    semesterLabel,
    totalPoinPelanggaran,
    totalPoinPrestasi,
    netPoinKedisiplinan,
    statusKedisiplinan,
    pushStatus,
    subscribingPush,
    dismissedPushBanner,
    dismissedNotifIds,
    fetchPersonalData,
    handleEnablePush,
    handleDismissPushBanner,
    handleDismissNotif,
    handleDismissAllNotif,
    handleSaveSignature,
    handleGoPresensi,
    handleGoIzin,
    handleNotifNavigate,
    handleNotifActionClick,
  };
}
