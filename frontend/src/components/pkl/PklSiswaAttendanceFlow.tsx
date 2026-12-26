import React from "react";
import Webcam from "react-webcam";
import {
  Camera,
  CheckCircle2,
  MapPin,
  RefreshCw,
  Loader2,
  ImagePlus,
  X,
} from "lucide-react";
import permissionCameraImg from "../../assets/permission-camera.webp";
import type { PklGeoState, VerifiedSession } from "./pklSiswaTypes";

export interface PklSiswaAttendanceFlowProps {
  webcamRef: React.RefObject<Webcam | null>;
  verifiedSession: VerifiedSession | null;
  geo: PklGeoState;
  hasValidGps: boolean;
  onRefreshLocation: () => void;
  camError: string | null;
  onCameraError: () => void;
  isFaceDetected: boolean;
  isLiveVerified: boolean;
  isOfflineFallback: boolean;
  livenessHint: { kind: string; message: string } | null;
  verifyingFace: boolean;
  onVerifyFace: () => void;
  kegiatan: string;
  onKegiatanChange: (value: string) => void;
  kendala: string;
  onKendalaChange: (value: string) => void;
  fotoDataUrl: string | null;
  onClearFoto: () => void;
  compressingFoto: boolean;
  onPhotoSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  submittingLogbook: boolean;
  onSubmitLogbook: (e: React.FormEvent) => void;
  onRescan: () => void;
}

export default function PklSiswaAttendanceFlow({
  webcamRef,
  verifiedSession,
  geo,
  hasValidGps,
  onRefreshLocation,
  camError,
  onCameraError,
  isFaceDetected,
  isLiveVerified,
  isOfflineFallback,
  livenessHint,
  verifyingFace,
  onVerifyFace,
  kegiatan,
  onKegiatanChange,
  kendala,
  onKendalaChange,
  fotoDataUrl,
  onClearFoto,
  compressingFoto,
  onPhotoSelect,
  submittingLogbook,
  onSubmitLogbook,
  onRescan,
}: PklSiswaAttendanceFlowProps): React.JSX.Element {
  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Indikator 2 Tahap */}
      <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/70 grid grid-cols-2 gap-3">
        <div
          className={`rounded-xl border px-3.5 py-2.5 flex items-center gap-2.5 ${
            !verifiedSession
              ? "border-blue-500 bg-blue-50/70 text-blue-800"
              : "border-emerald-200 bg-emerald-50/70 text-emerald-800"
          }`}
        >
          <span
            className={`w-6 h-6 rounded-full text-xs font-bold grid place-items-center shrink-0 ${
              !verifiedSession
                ? "bg-blue-600 text-white"
                : "bg-emerald-600 text-white"
            }`}
          >
            1
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">Scan Wajah &amp; GPS</p>
            <p className="text-[11px] opacity-80 truncate">
              {verifiedSession
                ? `Terverifikasi · ${verifiedSession.jam_scan.slice(0, 5)} WIB`
                : "Bebas lokasi luar SMKN 21"}
            </p>
          </div>
        </div>

        <div
          className={`rounded-xl border px-3.5 py-2.5 flex items-center gap-2.5 ${
            verifiedSession
              ? "border-blue-500 bg-blue-50/70 text-blue-800"
              : "border-slate-200 bg-white text-slate-500"
          }`}
        >
          <span
            className={`w-6 h-6 rounded-full text-xs font-bold grid place-items-center shrink-0 ${
              verifiedSession
                ? "bg-blue-600 text-white"
                : "bg-slate-200 text-slate-600"
            }`}
          >
            2
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">Isi Logbook Harian</p>
            <p className="text-[11px] opacity-80 truncate">
              Wajib langsung setelah scan
            </p>
          </div>
        </div>
      </div>

      {!verifiedSession ? (
        /* TAHAP 1: SCAN WAJAH + GEOLOCATION */
        <div className="p-5 sm:p-6 space-y-5">
          {/* Status GPS */}
          <div
            className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
              geo.error || geo.isMock
                ? "border-rose-200 bg-rose-50 text-rose-800"
                : hasValidGps
                  ? "border-emerald-200 bg-emerald-50/60 text-emerald-900"
                  : "border-slate-200 bg-slate-50 text-slate-700"
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <MapPin className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="min-w-0">
                {geo.loading ? (
                  <p className="font-semibold">
                    Mengambil titik koordinat GPS perangkat...
                  </p>
                ) : geo.error ? (
                  <p className="font-semibold">{geo.error}</p>
                ) : geo.isMock ? (
                  <p className="font-semibold">
                    Lokasi terindikasi Fake GPS / Mock Location.
                  </p>
                ) : (
                  <>
                    <p className="font-bold">
                      Lokasi GPS siap dicatat (bebas di luar area SMKN 21)
                    </p>
                    <p className="text-[11px] opacity-85 tabular-nums mt-0.5">
                      Koordinat: {geo.latitude?.toFixed(5)},{" "}
                      {geo.longitude?.toFixed(5)}
                      {geo.accuracy
                        ? ` · akurasi ±${Math.round(geo.accuracy)}m`
                        : ""}
                    </p>
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onRefreshLocation}
              disabled={geo.loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${geo.loading ? "animate-spin" : ""}`}
              />
              <span>Perbarui GPS</span>
            </button>
          </div>

          {/* Kamera Wajah */}
          <div className="max-w-md mx-auto space-y-4">
            <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-950 aspect-[4/3] flex items-center justify-center">
              {camError ? (
                <div className="p-5 text-center text-white space-y-2.5">
                  <img
                    src={permissionCameraImg}
                    alt="Kamera tidak dapat diakses"
                    className="mx-auto h-28 sm:h-32 w-auto object-contain select-none pointer-events-none"
                  />
                  <p className="text-xs font-medium text-slate-200 max-w-xs mx-auto leading-relaxed">
                    {camError}
                  </p>
                </div>
              ) : (
                <>
                  <Webcam
                    ref={webcamRef}
                    audio={false}
                    screenshotFormat="image/jpeg"
                    screenshotQuality={0.85}
                    mirrored
                    videoConstraints={{
                      facingMode: "user",
                      width: 640,
                      height: 480,
                    }}
                    onUserMediaError={onCameraError}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-3 inset-x-3 flex items-center justify-center">
                    <span className="px-3 py-1 rounded-xl bg-slate-900/75 text-white text-xs font-medium backdrop-blur-xs">
                      {isLiveVerified
                        ? "Wajah & kedipan terverifikasi — silakan tekan tombol di bawah"
                        : isFaceDetected
                          ? livenessHint?.message || "Kedipkan mata perlahan..."
                          : isOfflineFallback
                            ? "Posisikan wajah lurus di tengah kamera"
                            : "Arahkan wajah ke tengah kamera"}
                    </span>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              disabled={verifyingFace || !hasValidGps || Boolean(camError)}
              onClick={onVerifyFace}
              className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-sm font-bold shadow-xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {verifyingFace ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memverifikasi Wajah...</span>
                </>
              ) : (
                <>
                  <Camera className="w-4 h-4" />
                  <span>Verifikasi Wajah &amp; Lanjut Isi Logbook</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        /* TAHAP 2: FORM LOGBOOK HARIAN (WAJIB LANGSUNG DIISI) */
        <form onSubmit={onSubmitLogbook} className="p-5 sm:p-6 space-y-5">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                <strong>Wajah &amp; GPS terverifikasi</strong> pukul{" "}
                <span className="tabular-nums font-bold">
                  {verifiedSession.jam_scan.slice(0, 5)} WIB
                </span>{" "}
                ({verifiedSession.status_kehadiran}). Isi logbook di bawah untuk
                menyelesaikan presensi hari ini.
              </span>
            </div>
            <a
              href={verifiedSession.maps_url}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-emerald-800 hover:underline inline-flex items-center gap-1"
            >
              <MapPin className="w-3.5 h-3.5" />
              Cek Pin Peta
            </a>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="pkl-kegiatan"
                className="block text-xs font-bold text-slate-700"
              >
                Uraian Kegiatan PKL Hari Ini{" "}
                <span className="text-rose-500">*</span>
              </label>
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  kegiatan.length >= 1000
                    ? "text-rose-600 font-bold"
                    : "text-slate-400"
                }`}
              >
                {kegiatan.length} / 1000 karakter
              </span>
            </div>
            <textarea
              id="pkl-kegiatan"
              rows={4}
              required
              minLength={10}
              maxLength={1000}
              value={kegiatan}
              onChange={(e) => onKegiatanChange(e.target.value)}
              placeholder="Tuliskan pekerjaan / tugas yang Anda lakukan di tempat PKL hari ini (minimal 10 karakter)..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:outline-hidden transition-all resize-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="pkl-kendala"
                className="block text-xs font-bold text-slate-700"
              >
                Kendala / Catatan Tambahan{" "}
                <span className="text-slate-400 font-normal">(Opsional)</span>
              </label>
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  kendala.length >= 500
                    ? "text-rose-600 font-bold"
                    : "text-slate-400"
                }`}
              >
                {kendala.length} / 500 karakter
              </span>
            </div>
            <textarea
              id="pkl-kendala"
              rows={2}
              maxLength={500}
              value={kendala}
              onChange={(e) => onKendalaChange(e.target.value)}
              placeholder="Jika ada kendala teknis, peralatan, atau hal yang perlu diketahui pembimbing..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:outline-hidden transition-all resize-none"
            />
          </div>

          {/* Opsional Unggah Foto Kegiatan */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Foto Bukti Kegiatan{" "}
              <span className="text-slate-400 font-normal">(Opsional)</span>
            </label>

            {fotoDataUrl ? (
              <div className="inline-flex items-start gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                <img
                  src={fotoDataUrl}
                  alt="Pratinjau foto kegiatan"
                  className="h-24 w-32 object-cover rounded-lg border border-slate-200"
                />
                <button
                  type="button"
                  onClick={onClearFoto}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  title="Hapus foto"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <label className="flex flex-col sm:flex-row items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 hover:bg-blue-50/30 hover:border-blue-400 px-4 py-4 text-xs font-semibold text-slate-600 cursor-pointer transition-colors">
                {compressingFoto ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                    <span>Mengompresi foto...</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="w-4 h-4 text-blue-600" />
                    <span>
                      Pilih atau ambil foto kegiatan PKL (JPG/PNG/WEBP)
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={onPhotoSelect}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={submittingLogbook}
              onClick={onRescan}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
            >
              Scan Ulang
            </button>
            <button
              type="submit"
              disabled={submittingLogbook || kegiatan.trim().length < 10}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submittingLogbook ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan Presensi &amp; Logbook...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Simpan Presensi &amp; Logbook PKL</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
