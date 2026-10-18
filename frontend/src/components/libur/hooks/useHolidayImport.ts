import { useState, useCallback } from "react";
import { liburService } from "../../../services/liburService";
import type { ImportStats, NotificationState } from "../types";
import {
  validateImportFile,
  notifyHolidaySyncChannels,
  extractErrorMessage,
} from "../utils/holidayUtils";

interface UseHolidayImportProps {
  onRefreshData: () => Promise<void>;
  onRefreshStatus?: () => void;
  setNotification: (notif: NotificationState | null) => void;
}

export function useHolidayImport({
  onRefreshData,
  onRefreshStatus,
  setNotification,
}: UseHolidayImportProps) {
  const [importFileObj, setImportFileObj] = useState<File | null>(null);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [importStats, setImportStats] = useState<ImportStats | null>(null);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);

  const resetImportState = useCallback(() => {
    setImportFileObj(null);
    setImportStats(null);
    setIsDragOver(false);
  }, []);

  const handleFileSelect = useCallback(
    (file: File | null) => {
      if (!file) return;
      const validation = validateImportFile(file);
      if (!validation.isValid) {
        setNotification({
          type: "error",
          message:
            validation.error || "Format berkas harus berupa Excel (.xlsx, .xls) atau CSV (.csv).",
        });
        return;
      }
      setImportFileObj(file);
      setImportStats(null);
    },
    [setNotification]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);

      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleFileSelect(e.dataTransfer.files[0]);
      }
    },
    [handleFileSelect]
  );

  const executeImport = async (e: React.FormEvent<HTMLFormElement>): Promise<boolean> => {
    e.preventDefault();
    if (!importFileObj) {
      setNotification({
        type: "error",
        message: "Silakan pilih file Excel (.xlsx) atau CSV (.csv) terlebih dahulu.",
      });
      return false;
    }

    setIsImporting(true);
    setImportStats(null);
    try {
      const formData = new FormData();
      formData.append("file", importFileObj);
      const res = await liburService.importFile(formData);

      if (res?.success) {
        const stats: ImportStats = {
          message: res.message || "File kalender berhasil diimpor!",
          added: (res.data as { added?: number })?.added ?? 0,
          skipped: (res.data as { skipped?: number })?.skipped ?? 0,
          errors: (res.data as { errors?: string[] })?.errors ?? [],
          isError: false,
        };
        setImportStats(stats);
        setNotification({
          type: "success",
          message: stats.message,
        });
        setImportFileObj(null);
        await onRefreshData();
        notifyHolidaySyncChannels();
        onRefreshStatus?.();
        return true;
      } else {
        const stats: ImportStats = {
          message: res?.message || "Gagal mengimpor file kalender.",
          isError: true,
        };
        setImportStats(stats);
        setNotification({
          type: "error",
          message: stats.message,
        });
        return false;
      }
    } catch (err: unknown) {
      const errMsg = extractErrorMessage(err, "Gagal mengunggah file kalender.");
      let errList: string[] = [];

      if (typeof err === "object" && err !== null && "response" in err) {
        const resData = (err as { response?: { data?: { errors?: string[] } } }).response?.data;
        if (Array.isArray(resData?.errors)) {
          errList = resData.errors;
        }
      }

      setImportStats({
        message: errMsg,
        errors: errList,
        added: 0,
        skipped: 0,
        isError: true,
      });
      setNotification({
        type: "error",
        message: errMsg,
      });
      return false;
    } finally {
      setIsImporting(false);
    }
  };

  return {
    importFileObj,
    isImporting,
    importStats,
    isDragOver,
    handleFileSelect,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    executeImport,
    resetImportState,
  };
}

