import React from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import SignaturePad, { type SignaturePadHandle } from "../ui/SignaturePad";
import type { KategoriCatatanForm } from "./catatPelanggaranTypes";

export interface PelanggaranSignaturePanelProps {
  kategoriForm: KategoriCatatanForm;
  keterangan: string;
  onKeteranganChange: (value: string) => void;
  savedSignature?: string | null;
  useSavedSig: boolean;
  onUseSavedSigChange: (useSaved: boolean) => void;
  sigPadRef: React.RefObject<SignaturePadHandle | null>;
  onSigValidChange: (valid: boolean) => void;
  submitting: boolean;
}

export default function PelanggaranSignaturePanel({
  kategoriForm,
  keterangan,
  onKeteranganChange,
  savedSignature,
  useSavedSig,
  onUseSavedSigChange,
  sigPadRef,
  onSigValidChange,
  submitting,
}: PelanggaranSignaturePanelProps): React.JSX.Element {
  return (
    <div className="lg:col-span-5 rounded-2xl bg-[#F6F9FF] border border-[#E6EEFB] p-4 sm:p-5 flex flex-col gap-4 min-w-0">
      {/* Keterangan Tambahan */}
      <div>
        <div className="mb-1.5 flex h-5 items-center justify-between gap-2">
          <label
            htmlFor="pelanggaran-keterangan-tambahan"
            className="text-xs font-bold text-[#172554]"
          >
            Keterangan Tambahan{" "}
            <span className="text-slate-400 font-medium">(Opsional)</span>
          </label>
          <span
            className={`text-[11px] font-mono font-semibold tabular-nums ${
              keterangan.length >= 250
                ? "text-rose-600 font-bold"
                : keterangan.length > 200
                  ? "text-amber-600"
                  : "text-slate-400"
            }`}
          >
            {keterangan.length}/250
          </span>
        </div>
        <textarea
          id="pelanggaran-keterangan-tambahan"
          value={keterangan}
          maxLength={250}
          onChange={(e) => onKeteranganChange(e.target.value)}
          placeholder={
            kategoriForm === "Prestasi"
              ? "Contoh: Membantu ketertiban, juara 1 lomba desain..."
              : "Contoh: Ditegur di gerbang, tidak memakai dasi & sabuk..."
          }
          rows={3}
          className="w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-[#172554] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium resize-none transition-colors"
        />
      </div>

      {/* Tanda Tangan Pengesahan */}
      <div className="space-y-1.5">
        <div className="flex h-5 items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#172554]">
            {kategoriForm === "Prestasi"
              ? "Tanda Tangan Konfirmasi"
              : "Tanda Tangan Pengakuan"}{" "}
            <span
              className={
                kategoriForm === "Prestasi"
                  ? "text-emerald-500"
                  : "text-rose-500"
              }
            >
              *
            </span>
          </p>
          {!useSavedSig && savedSignature && (
            <button
              type="button"
              onClick={() => onUseSavedSigChange(true)}
              className="rounded-full bg-[#EEF5FF] hover:bg-[#DCEAFE] px-2.5 py-0.5 text-[11px] font-bold text-[#2563EB] transition-colors cursor-pointer"
            >
              Pakai TTD Akun
            </button>
          )}
        </div>

        {useSavedSig && savedSignature ? (
          <div className="flex flex-col justify-center gap-3 p-4 bg-white border border-[#DCE7FB] rounded-2xl min-h-[164px]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-16 w-28 bg-[#F8FAFF] rounded-xl border border-slate-200 p-1.5 flex items-center justify-center overflow-hidden shrink-0">
                <img
                  src={savedSignature}
                  alt="Tanda Tangan Profil"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[#172554] font-bold text-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="truncate">TTD Profil Terverifikasi</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                  Menggunakan tanda tangan digital resmi dari akun siswa.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onUseSavedSigChange(false)}
              className="text-xs font-bold text-[#2563EB] hover:underline cursor-pointer self-start"
            >
              Ganti Goresan Baru
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            <SignaturePad
              ref={sigPadRef}
              onChange={onSigValidChange}
              className="h-[164px] w-full"
            />
          </div>
        )}
      </div>

      {/* Tombol Simpan Pil Gradien */}
      <div className="pt-1">
        <button
          type="submit"
          disabled={submitting}
          className={`press w-full inline-flex items-center justify-center gap-2 px-5 py-3 ${
            kategoriForm === "Prestasi"
              ? "bg-gradient-to-r from-[#10B981] to-[#059669] hover:from-[#059669] hover:to-[#047857] shadow-[0_8px_20px_rgba(16,185,129,0.26)]"
              : "bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] shadow-[0_8px_20px_rgba(37,99,235,0.26)]"
          } disabled:opacity-50 text-white text-xs sm:text-sm font-bold rounded-full transition-all cursor-pointer whitespace-nowrap min-h-11`}
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Menyimpan...</span>
            </>
          ) : (
            <span>
              {kategoriForm === "Prestasi"
                ? "Simpan Catatan Prestasi"
                : "Simpan Catatan Pelanggaran"}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
