import React from "react";
import { FileText, Trash2, Upload, Loader2 } from "lucide-react";
import CustomDatePicker from "../../CustomDatePicker";
import CustomDropdown from "../../CustomDropdown";
import type { HolidayFormData } from "../types";
import {
  KATEGORI_OPTIONS,
  DAMPAK_PRESENSI_OPTIONS,
  UI_CLASSES,
} from "../constants";
import { formatFileSize } from "../utils/holidayUtils";

interface TabFormJadwalProps {
  formData: HolidayFormData;
  editingId: string | number | null;
  isSubmitting: boolean;
  isUploadingSurat: boolean;
  onFieldChange: <K extends keyof HolidayFormData>(
    field: K,
    value: HolidayFormData[K]
  ) => void;
  onDateRangeChange: (start: string, end?: string) => void;
  onAttachmentSelected: (file: File) => void;
  onAttachmentRemoved: () => void;
  onPreviewAttachment: () => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}

export default function TabFormJadwal({
  formData,
  editingId,
  isSubmitting,
  isUploadingSurat,
  onFieldChange,
  onDateRangeChange,
  onAttachmentSelected,
  onAttachmentRemoved,
  onPreviewAttachment,
  onCancel,
  onSubmit,
}: TabFormJadwalProps): React.JSX.Element {
  return (
    <form onSubmit={onSubmit} className="max-w-3xl mx-auto space-y-5">
      {/* Nama Kegiatan / Hari Libur */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="jadwal-nama" className={UI_CLASSES.label}>
            Nama hari libur / kegiatan <span className="text-rose-500">*</span>
          </label>
          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
            {formData.nama.length}/100
          </span>
        </div>
        <input
          id="jadwal-nama"
          type="text"
          maxLength={100}
          value={formData.nama}
          onChange={(e) => onFieldChange("nama", e.target.value)}
          placeholder="Contoh: Libur Kenaikan Kelas TA 2025/2026"
          required
          className={UI_CLASSES.input}
        />
      </div>

      {/* Rentang Tanggal */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
        <div className="min-w-0">
          <p className={UI_CLASSES.label}>
            Tanggal mulai <span className="text-rose-500">*</span>
          </p>
          <CustomDatePicker
            value={formData.tanggalMulai}
            onChange={(val: string) => {
              onDateRangeChange(val);
            }}
            placeholder="Pilih tanggal mulai"
            className="w-full"
          />
        </div>
        <div className="min-w-0">
          <p className={UI_CLASSES.label}>Tanggal selesai</p>
          <CustomDatePicker
            value={formData.tanggalSelesai}
            minDate={formData.tanggalMulai}
            onChange={(val: string) => onFieldChange("tanggalSelesai", val)}
            placeholder="Pilih tanggal selesai"
            align="right"
            className="w-full"
          />
        </div>
      </div>

      {/* Kategori & Dampak Presensi */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
        <div className="min-w-0">
          <p className={UI_CLASSES.label}>Kategori</p>
          <CustomDropdown
            value={formData.kategori}
            onChange={(val: string) => onFieldChange("kategori", val)}
            options={KATEGORI_OPTIONS}
            placeholder="Pilih kategori"
            className="w-full"
          />
        </div>
        <div className="min-w-0">
          <p className={UI_CLASSES.label}>Dampak terhadap presensi</p>
          <CustomDropdown
            value={formData.tipeHari}
            onChange={(val: string) =>
              onFieldChange("tipeHari", val as "libur" | "masuk_khusus")
            }
            options={DAMPAK_PRESENSI_OPTIONS}
            placeholder="Pilih dampak presensi"
            className="w-full"
          />
        </div>
      </div>

      {/* Keterangan */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="jadwal-keterangan" className={UI_CLASSES.label}>
            Keterangan / nomor surat edaran{" "}
            <span className="text-slate-400 font-normal">(opsional)</span>
          </label>
          <span
            className={`text-[11px] font-mono tabular-nums ${
              formData.keterangan.length >= 250
                ? "text-rose-600 font-bold"
                : "text-slate-400"
            }`}
          >
            {formData.keterangan.length}/250
          </span>
        </div>
        <textarea
          id="jadwal-keterangan"
          maxLength={250}
          value={formData.keterangan}
          onChange={(e) => onFieldChange("keterangan", e.target.value)}
          placeholder="Contoh: Berdasarkan Surat Edaran Disdik DKI Jakarta No. 421/2026"
          rows={2}
          className={`${UI_CLASSES.input} resize-none`}
        />
      </div>

      {/* Lampiran Surat Edaran */}
      <div>
        <div className="flex items-baseline justify-between mb-1.5">
          <p className="text-sm font-medium text-slate-700">
            Lampiran surat edaran
          </p>
          <span className="text-xs text-slate-400">
            PDF, PNG, JPG · maks. 10MB
          </span>
        </div>

        {/* Berkas Tersimpan di Server */}
        {formData.lampiranUrl && !formData.fileSurat && (
          <div className="px-3 py-2.5 border border-slate-200 rounded-md flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileText className="w-4 h-4 text-slate-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">
                  {formData.lampiranNamaFile || "Berkas surat edaran terlampir"}
                </p>
                <p className="text-xs text-slate-500">Tersimpan di server</p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onPreviewAttachment}
                className="px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Pratinjau
              </button>
              <button
                type="button"
                onClick={onAttachmentRemoved}
                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                title="Hapus lampiran"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Berkas Baru Siap Diunggah */}
        {formData.fileSurat && (
          <div className="px-3 py-2.5 border border-slate-200 rounded-md flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileText className="w-4 h-4 text-slate-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">
                  {formData.fileSurat.name}
                </p>
                <p className="text-xs text-slate-500">
                  {formatFileSize(formData.fileSurat.size)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onAttachmentRemoved}
              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
              title="Batalkan file ini"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Input File Baru */}
        {!formData.lampiranUrl && !formData.fileSurat && (
          <div className="border border-dashed border-slate-300 hover:border-slate-400 rounded-md transition-colors">
            <input
              type="file"
              id="suratEdaranInput"
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onAttachmentSelected(file);
                }
              }}
              className="hidden"
            />
            <label
              htmlFor="suratEdaranInput"
              className="cursor-pointer flex items-center justify-center gap-2 px-4 py-5 text-sm text-slate-600 hover:text-slate-900"
            >
              <Upload className="w-4 h-4" />
              <span>Pilih berkas surat edaran</span>
            </label>
          </div>
        )}
      </div>

      {/* Tombol Aksi Form */}
      <div className="sticky bottom-0 -mx-5 px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-end gap-2 z-10">
        <button
          type="button"
          onClick={onCancel}
          className={UI_CLASSES.ghostButton}
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={isSubmitting || isUploadingSurat}
          className={UI_CLASSES.primaryButton}
        >
          {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>
            {editingId ? "Simpan perubahan" : "Tambahkan ke kalender"}
          </span>
        </button>
      </div>
    </form>
  );
}

