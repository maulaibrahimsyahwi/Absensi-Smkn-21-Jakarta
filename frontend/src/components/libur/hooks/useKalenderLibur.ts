import { useState, useEffect, useCallback } from "react";
import { liburService } from "../../../services/liburService";
import type {
  HolidayEvent,
  HolidayStatusResponse,
  NotificationState,
  QuickOverridePayload,
} from "../types";
import {
  notifyHolidaySyncChannels,
  extractErrorMessage,
} from "../utils/holidayUtils";

interface UseKalenderLiburProps {
  isOpen: boolean;
  onRefreshStatus?: () => void;
}

export function useKalenderLibur({ isOpen, onRefreshStatus }: UseKalenderLiburProps) {
  const [liburList, setLiburList] = useState<HolidayEvent[]>([]);
  const [statusToday, setStatusToday] = useState<HolidayStatusResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [notification, setNotification] = useState<NotificationState | null>(null);

  const [selectedTahun, setSelectedTahun] = useState<string>(
    String(new Date().getFullYear())
  );
  const [calendarMonth, setCalendarMonth] = useState<number>(
    new Date().getMonth()
  );

  // Auto-dismiss notifikasi setelah 4.5 detik
  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(() => {
      setNotification(null);
    }, 4500);
    return () => clearTimeout(timer);
  }, [notification]);

  // Mengambil daftar libur tahunan dan status operasional hari ini
  const fetchAllData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [listRes, statusRes] = await Promise.all([
        liburService.getHariLiburList({ tahun: selectedTahun }),
        liburService.getStatusToday(),
      ]);
      setLiburList(Array.isArray(listRes) ? listRes : []);
      setStatusToday(statusRes || null);
    } catch (err) {
      console.error("Gagal mengambil data kalender libur:", err);
    } finally {
      setIsLoading(false);
    }
  }, [selectedTahun]);

  useEffect(() => {
    if (isOpen) {
      fetchAllData();
    }
  }, [isOpen, fetchAllData]);

  // Hapus data agenda libur
  const deleteHoliday = async (item: HolidayEvent): Promise<boolean> => {
    if (!item.id) return false;
    try {
      await liburService.deleteHariLibur(item.id);
      setNotification({
        type: "success",
        message: `Jadwal '${item.nama}' berhasil dihapus.`,
      });
      await fetchAllData();
      notifyHolidaySyncChannels();
      onRefreshStatus?.();
      return true;
    } catch (err) {
      setNotification({
        type: "error",
        message: extractErrorMessage(err, "Gagal menghapus jadwal libur."),
      });
      return false;
    }
  };

  // Quick override status operasional hari ini
  const quickOverrideToday = async (
    payload: QuickOverridePayload
  ): Promise<boolean> => {
    setIsSubmitting(true);
    try {
      await liburService.quickOverrideToday({
        action: payload.action,
        nama: payload.nama.trim(),
        keterangan: payload.keterangan.trim(),
      });
      setNotification({
        type: "success",
        message: `Status hari ini berhasil diubah: ${
          payload.action === "libur" ? "Diliburkan Khusus" : "Wajib Masuk Khusus"
        }.`,
      });
      await fetchAllData();
      notifyHolidaySyncChannels();
      onRefreshStatus?.();
      return true;
    } catch (err) {
      setNotification({
        type: "error",
        message: extractErrorMessage(err, "Gagal melakukan override hari ini."),
      });
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    liburList,
    statusToday,
    isLoading,
    isSubmitting,
    notification,
    selectedTahun,
    calendarMonth,
    setSelectedTahun,
    setCalendarMonth,
    setNotification,
    fetchAllData,
    deleteHoliday,
    quickOverrideToday,
  };
}

