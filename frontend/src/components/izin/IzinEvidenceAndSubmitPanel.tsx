import React from "react";
import {
  Camera,
  CheckCircle2,
  Loader2,
  X,
  MapPin,
  Upload,
  FileText,
} from "lucide-react";
import {
  formatFileSize,
  type ChecklistItem,
  type GeoLocationState,
  type JenisIzin,
  type SiswaRingkas,
  type SuratMeta,
} from "./pengajuanIzinTypes";

export interface IzinEvidenceAndSubmitPanelProps {
  cameraInputRef: React.RefObject<HTMLInputElement | null>;
  galleryInputRef: React.RefObject<HTMLInputElement | null>;
  suratBukti: string | null;
  suratPreview: string | null;
  suratMeta: SuratMeta | null;
  isDragging: boolean;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDragOver: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragLeave: (e: React.DragEvent<HTMLDivElement>) => void;
  onDrop: (e: React.DragEvent<HTMLDivElement>) => void;
  onHapusFoto: () => void;
  studentSignature: string | null;
  onOpenSigModal: () => void;
  onClearSignature: () => void;
  geoLoc: GeoLocationState;
  onDetectGps: () => void;
  onSimulateGps: () => void;
  checks: ChecklistItem[];
  isFormComplete: boolean;
  loading: boolean;
  siswaData: SiswaRingkas | null;
  alasan: string;
  jenis: JenisIzin;
}

export default function IzinEvidenceAndSubmitPanel({
  cameraInputRef,
  galleryInputRef,
  suratBukti,
  suratPreview,
  suratMeta,
  isDragging,
  onFileChange,
  onDragOver,
  onDragLeave,
  onDrop,
  onHapusFoto,
  studentSignature,
  onOpenSigModal,
  onClearSignature,
  geoLoc,
  onDetectGps,
  onSimulateGps,
  checks,
  isFormComplete,
  loading,
  siswaData,
  alasan,
  jenis,
}: IzinEvidenceAndSubmitPanelProps): React.JSX.Element {
  const isLocalDev =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1");

  return (
    <div className="lg:col-span-5 bg-white rounded-[22px] border border-white/95 shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] p-5 sm:p-6 flex flex-col justify-between gap-4">
      <div className="space-y-4">
        {/* Field 5: Foto Surat Keterangan / Bukti — 1 Kolom Drag & Drop + Pilihan Upload / Kamera */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              Bukti Surat Keterangan <span className="text-rose-500">*</span>
            </label>
            <span className="text-[11px] text-slate-500 font-medium">
              Maks. 3 MB
            </span>
          </div>

          {/* Hidden Inputs untuk Galeri/File & Kamera (Hanya JPG, PNG, PDF) */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/jpeg,image/png,.jpg,.jpeg,.png"
            capture="environment"
            onChange={onFileChange}
            className="hidden"
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
            onChange={onFileChange}
            className="hidden"
          />

          {suratPreview ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {suratMeta?.isPdf ? (
                  <div className="w-14 h-14 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 flex items-center justify-center flex-shrink-0">
                    <FileText className="w-6 h-6" />
                  </div>
                ) : (
                  <img
                    src={suratPreview}
                    alt="Pratinjau Surat"
                    className="w-14 h-14 object-cover rounded-lg border border-slate-200 flex-shrink-0 bg-white"
                  />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate">
                    {suratMeta?.name || "Foto Surat Siap Diunggah"}
                  </p>
                  <p className="text-[11px] text-emerald-600 font-medium flex items-center gap-1 mt-0.5">
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span>
                      Terlampir
                      {suratMeta?.size
                        ? ` · ${formatFileSize(suratMeta.size)}`
                        : ""}
                    </span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onHapusFoto}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer shrink-0"
                title="Hapus Lampiran"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          ) : (
            <div
              onDragEnter={onDragOver}
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={onDrop}
              className={`rounded-2xl border-2 border-dashed p-5 text-center transition-all ${
                isDragging
                  ? "border-blue-500 bg-blue-50/70 ring-4 ring-blue-500/10"
                  : "border-slate-300 bg-slate-50/60 hover:border-slate-400"
              }`}
            >
              <div
                className={`w-11 h-11 rounded-xl mx-auto mb-2.5 flex items-center justify-center transition-colors ${
                  isDragging
                    ? "bg-blue-600 text-white"
                    : "bg-white border border-slate-200 text-slate-500"
                }`}
              >
                <Upload className="w-5 h-5" />
              </div>

              <p className="text-xs sm:text-sm font-semibold text-slate-800">
                {isDragging
                  ? "Lepaskan file di sini..."
                  : "Tarik & lepas file bukti surat ke kotak ini"}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Format JPG, PNG, atau PDF · Maksimal 3 MB
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold transition cursor-pointer shadow-2xs"
                >
                  <Upload className="w-3.5 h-3.5 text-blue-600" />
                  <span>Upload File</span>
                </button>

                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold transition cursor-pointer shadow-2xs"
                >
                  <Camera className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Kamera</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Field 6: Tanda Tangan Digital */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
            Tanda Tangan Digital Siswa / Orang Tua{" "}
            <span className="text-rose-500">*</span>
          </label>

          {studentSignature ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="bg-white border border-slate-200 rounded-lg p-1 w-24 h-12 flex items-center justify-center flex-shrink-0">
                  <img
                    src={studentSignature}
                    alt="TTD Siswa"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate">
                    Tanda Tangan Terlampir
                  </p>
                  <p className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    Dicantumkan
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  type="button"
                  onClick={onOpenSigModal}
                  className="px-2.5 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer border border-blue-200"
                >
                  Ubah
                </button>
                <button
                  type="button"
                  onClick={onClearSignature}
                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                  title="Hapus Tanda Tangan"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenSigModal}
              className="w-full border-2 border-dashed border-rose-300 hover:border-blue-400 rounded-xl p-3.5 flex items-center justify-center gap-2 text-xs font-bold text-rose-700 hover:text-blue-600 bg-rose-50/50 hover:bg-blue-50/30 transition-colors cursor-pointer"
            >
              <span>Bubuhkan Tanda Tangan Digital</span>
            </button>
          )}
        </div>

        {/* GPS Location Status Indicator */}
        <div
          className={`p-3.5 rounded-xl border transition-all overflow-hidden ${
            geoLoc.latitude
              ? "bg-emerald-50/70 border-emerald-300"
              : geoLoc.error
                ? "bg-rose-50/70 border-rose-300"
                : "bg-blue-50/60 border-blue-200"
          }`}
        >
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5 ${
                  geoLoc.latitude
                    ? "bg-emerald-600 text-white"
                    : geoLoc.loading
                      ? "bg-blue-600 text-white animate-pulse"
                      : "bg-rose-600 text-white"
                }`}
              >
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="font-bold text-slate-900 text-xs block">
                  {geoLoc.loading
                    ? "Mendeteksi Titik GPS..."
                    : geoLoc.latitude
                      ? "Titik GPS Terdeteksi"
                      : "Akses GPS Diperlukan"}
                </span>
                <p className="text-slate-600 text-xs mt-0.5 break-words">
                  {geoLoc.loading
                    ? "Sedang membaca koordinat GPS perangkat Anda..."
                    : geoLoc.latitude
                      ? `${geoLoc.latitude.toFixed(5)}, ${geoLoc.longitude?.toFixed(5)} ${
                          geoLoc.accuracy
                            ? `±${Math.round(geoLoc.accuracy)}m`
                            : "Lokasi Valid"
                        }`
                      : geoLoc.error ||
                        "Lokasi tidak aktif atau izin ditolak oleh browser"}
                </p>
              </div>
            </div>

            {geoLoc.latitude ? (
              <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 font-bold rounded-lg text-xs flex-shrink-0 border border-emerald-200">
                Siap
              </span>
            ) : (
              <button
                type="button"
                onClick={onDetectGps}
                disabled={geoLoc.loading}
                className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-xs flex-shrink-0 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <span>{geoLoc.loading ? "Mencari..." : "Deteksi GPS"}</span>
              </button>
            )}
          </div>

          {!geoLoc.latitude && !geoLoc.loading && (
            <div className="mt-2.5 pt-2 border-t border-rose-200/80 text-[11px] text-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="break-words">
                Pastikan izin lokasi browser aktif.
              </span>
              {isLocalDev && (
                <button
                  type="button"
                  onClick={onSimulateGps}
                  className="text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2 py-1 rounded border border-indigo-200 transition-colors cursor-pointer self-start sm:self-auto flex-shrink-0"
                >
                  Uji GPS Dev
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Checklist Ringkas & Tombol Kirim */}
      <div className="pt-3 border-t border-slate-100 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {checks.map((c) => (
            <span
              key={c.label}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                c.ok
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-slate-50 text-slate-400 border-slate-200"
              }`}
            >
              <CheckCircle2 className="w-3 h-3" />
              {c.label}
            </span>
          ))}
        </div>

        <button
          type="submit"
          disabled={loading || !isFormComplete}
          className="press flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Mengirim Pengajuan...</span>
            </>
          ) : !isFormComplete ? (
            <span>
              Lengkapi{" "}
              {!siswaData
                ? "Data Siswa"
                : alasan.trim().length < 5
                  ? "Alasan (min. 5 huruf)"
                  : !suratBukti
                    ? "Foto Bukti"
                    : !studentSignature
                      ? "Tanda Tangan"
                      : "Lokasi GPS"}
            </span>
          ) : (
            <span>Kirim Surat Pengajuan {jenis}</span>
          )}
        </button>
      </div>
    </div>
  );
}
