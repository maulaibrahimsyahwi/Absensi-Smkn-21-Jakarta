import { useState, useCallback } from "react";
import { liburService, HolidayPayload } from "../../../services/liburService";
import type { HolidayEvent, HolidayFormData, NotificationState } from "../types";
import {
  validateAttachmentFile,
  notifyHolidaySyncChannels,
  extractErrorMessage,
} from "../utils/holidayUtils";

const INITIAL_FORM_STATE: HolidayFormData = {
  nama: "",
  kategori: "libur_semester",
  tanggalMulai: "",
  tanggalSelesai: "",
  tipeHari: "libur",
  keterangan: "",
  fileSurat: null,
  lampiranUrl: "",
  lampiranNamaFile: "",
};

interface UseHolidayFormProps {
  onSuccess: () => void;
  onRefreshData: () => Promise<void>;
  onRefreshStatus?: () => void;
  setNotification: (notif: NotificationState | null) => void;
}

export function useHolidayForm({
  onSuccess,
  onRefreshData,
  onRefreshStatus,
  setNotification,
}: UseHolidayFormProps) {
  const [formData, setFormData] = useState<HolidayFormData>(INITIAL_FORM_STATE);
  const [editingId, setEditingId] = useState<string | number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isUploadingSurat, setIsUploadingSurat] = useState<boolean>(false);

  const resetForm = useCallback(() => {
    setEditingId(null);
    setFormData(INITIAL_FORM_STATE);
  }, []);

  const updateFormField = useCallback(
    <K extends keyof HolidayFormData>(field: K, value: HolidayFormData[K]) => {
      setFormData((prev) => ({ ...prev, [field]: value }));
    },
    []
  );

  const setFormDateRange = useCallback((start: string, end?: string) => {
    setFormData((prev) => {
      const nextEnd = end !== undefined ? end : (!prev.tanggalSelesai || prev.tanggalSelesai < start ? start : prev.tanggalSelesai);
      return {
        ...prev,
        tanggalMulai: start,
        tanggalSelesai: nextEnd,
      };
    });
  }, []);

  const initEditForm = useCallback((item: HolidayEvent) => {
    setEditingId(item.id ?? null);
    setFormData({
      nama: item.nama || "",
      kategori: item.kategori || "libur_semester",
      tanggalMulai: item.tanggal_mulai || "",
      tanggalSelesai: item.tanggal_selesai || item.tanggal_mulai || "",
      tipeHari: item.tipe_hari === "masuk_khusus" ? "masuk_khusus" : "libur",
      keterangan: item.keterangan || "",
      lampiranUrl: item.lampiran_surat || "",
      lampiranNamaFile: item.nama_file_surat || "",
      fileSurat: null,
    });
  }, []);

  const initNewForm = useCallback((prefilledDate?: string) => {
    resetForm();
    if (prefilledDate) {
      setFormData((prev) => ({
        ...prev,
        tanggalMulai: prefilledDate,
        tanggalSelesai: prefilledDate,
      }));
    }
  }, [resetForm]);

  const handleSelectAttachment = useCallback(
    (file: File) => {
      const validation = validateAttachmentFile(file);
      if (!validation.isValid) {
        setNotification({
          type: "error",
          message: validation.error || "Berkas lampiran tidak valid.",
        });
        return;
      }
      updateFormField("fileSurat", file);
    },
    [setNotification, updateFormField]
  );

  const handleRemoveAttachment = useCallback(() => {
    setFormData((prev) => ({
      ...prev,
      lampiranUrl: "",
      lampiranNamaFile: "",
      fileSurat: null,
    }));
  }, []);

  /**
   * Submit form penambahan atau pembaruan agenda kalender libur.
   * Alur: Validasi input -> Upload lampiran surat bila ada berkas baru -> Simpan data libur.
   */
  const submitForm = async (e: React.FormEvent<HTMLFormElement>): Promise<boolean> => {
    e.preventDefault();

    if (!formData.nama.trim() || !formData.tanggalMulai) {
      setNotification({
        type: "error",
        message: "Nama kegiatan dan tanggal mulai wajib diisi.",
      });
      return false;
    }

    setIsSubmitting(true);
    try {
      let finalFileUrl = formData.lampiranUrl;
      let finalFileName = formData.lampiranNamaFile;

      // 1. Upload berkas lampiran terlebih dahulu jika user memilih file baru
      if (formData.fileSurat) {
        setIsUploadingSurat(true);
        try {
          const uploadRes = await liburService.uploadSuratEdaran(formData.fileSurat);
          if (uploadRes?.success && uploadRes.data) {
            finalFileUrl = uploadRes.data.url || "";
            finalFileName = uploadRes.data.filename || "";
          }
        } catch (errUpload) {
          console.error("Gagal mengunggah surat edaran:", errUpload);
          setNotification({
            type: "error",
            message: "Gagal mengunggah berkas Surat Edaran. Periksa format dan ukuran file.",
          });
          setIsSubmitting(false);
          setIsUploadingSurat(false);
          return false;
        } finally {
          setIsUploadingSurat(false);
        }
      }

      // 2. Siapkan payload yang dinormalisasi
      const payload: HolidayPayload = {
        nama: formData.nama.trim(),
        kategori: formData.kategori,
        tanggal_mulai: formData.tanggalMulai,
        tanggal_selesai: formData.tanggalSelesai || formData.tanggalMulai,
        tipe_hari: formData.tipeHari,
        keterangan: formData.keterangan.trim(),
        lampiran_surat: finalFileUrl || null,
        nama_file_surat: finalFileName || null,
        is_active: true,
      };

      // 3. Simpan atau perbarui data
      if (editingId && !String(editingId).startsWith("auto_")) {
        await liburService.updateHariLibur(editingId, payload);
        setNotification({
          type: "success",
          message: `Jadwal '${payload.nama}' berhasil diperbarui.`,
        });
      } else {
        await liburService.createHariLibur(payload);
        setNotification({
          type: "success",
          message: `Jadwal '${payload.nama}' berhasil disimpan ke kalender sekolah.`,
        });
      }

      resetForm();
      onSuccess();
      await onRefreshData();
      notifyHolidaySyncChannels();
      onRefreshStatus?.();
      return true;
    } catch (err) {
      setNotification({
        type: "error",
        message: extractErrorMessage(err, "Gagal menyimpan jadwal libur."),
      });
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    formData,
    editingId,
    isSubmitting,
    isUploadingSurat,
    resetForm,
    updateFormField,
    setFormDateRange,
    initEditForm,
    initNewForm,
    handleSelectAttachment,
    handleRemoveAttachment,
    submitForm,
  };
}

