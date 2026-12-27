import React, { useState, useEffect } from "react";
import { Loader2 } from "lucide-react";
import Sheet from "../../ui/Sheet";
import { UI_CLASSES } from "../constants";

interface ModalOverrideHariIniProps {
  isOpen: boolean;
  action: "libur" | "masuk_khusus";
  onClose: () => void;
  onSubmit: (data: { nama: string; keterangan: string }) => void;
  isSubmitting: boolean;
}

export default function ModalOverrideHariIni({
  isOpen,
  action,
  onClose,
  onSubmit,
  isSubmitting,
}: ModalOverrideHariIniProps): React.JSX.Element | null {
  const [nama, setNama] = useState("");
  const [keterangan, setKeterangan] = useState("");

  const isLibur = action === "libur";

  useEffect(() => {
    if (isOpen) {
      setNama(
        isLibur
          ? "Diliburkan Khusus Hari Ini"
          : "Wajib Masuk Khusus Hari Ini"
      );
      setKeterangan("");
    }
  }, [isOpen, isLibur]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({ nama, keterangan });
  };

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="override-title"
      size="md"
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-5">
        <div>
          <h3
            id="override-title"
            className="text-base font-semibold text-slate-900"
          >
            {isLibur ? "Liburkan sekolah hari ini" : "Wajibkan hadir hari ini"}
          </h3>
          <p className="text-sm text-slate-500 mt-1">
            Mengubah status operasional untuk hari ini saja.
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="override-nama" className={UI_CLASSES.label}>
                Nama kegiatan / alasan
              </label>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {nama.length}/100
              </span>
            </div>
            <input
              id="override-nama"
              type="text"
              maxLength={100}
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Contoh: Rapat Dewan Guru atau Upacara Bendera"
              className={UI_CLASSES.input}
              required
            />
          </div>
          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="override-keterangan" className={UI_CLASSES.label}>
                Keterangan singkat
              </label>
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  keterangan.length >= 200
                    ? "text-rose-600 font-bold"
                    : "text-slate-400"
                }`}
              >
                {keterangan.length}/200
              </span>
            </div>
            <textarea
              id="override-keterangan"
              maxLength={200}
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder="Pesan yang tampil di layar scanner siswa"
              rows={2}
              className={`${UI_CLASSES.input} resize-none`}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className={UI_CLASSES.ghostButton}
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-white text-sm font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              isLibur
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Terapkan hari ini</span>
          </button>
        </div>
      </form>
    </Sheet>
  );
}

