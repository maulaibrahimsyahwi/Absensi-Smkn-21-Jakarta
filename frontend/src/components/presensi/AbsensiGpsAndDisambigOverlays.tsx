import React from "react";
import { Link } from "react-router-dom";
import {
  Loader2,
  FileText,
  FlaskConical,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { ShieldGateDuotoneIcon } from "../ui/ThemeIcons";
import { formatDistance } from "../../utils/geoUtils";
import type { GeoState } from "../../hooks/useGeofence";
import permissionLocationImg from "../../assets/permission-location.webp";
import permissionOutsideImg from "../../assets/permission-outside.webp";
import loadingSearchLocationVideo from "../../assets/loading search location.webm";
import {
  ABSENSI_UI_CLASSES,
  type DisambiguationState,
} from "./absensiHarianTypes";

export interface AbsensiGpsWaitingOverlayProps {
  onGoBack: () => void;
  onSimulateInside: () => void;
}

export function AbsensiGpsWaitingOverlay({
  onGoBack,
  onSimulateInside,
}: AbsensiGpsWaitingOverlayProps): React.JSX.Element {
  const { panelCls, cardCls, btnOutline, btnDevSubtle } = ABSENSI_UI_CLASSES;

  return (
    <div className={`${panelCls} z-40`}>
      <div className={cardCls}>
        <div className="text-center space-y-2.5">
          <div className="flex justify-center">
            <video
              src={loadingSearchLocationVideo}
              autoPlay
              loop
              muted
              playsInline
              disablePictureInPicture
              aria-hidden="true"
              className="mx-auto h-36 sm:h-44 w-auto object-contain select-none pointer-events-none"
            />
          </div>

          <h2 className="text-xl font-extrabold tracking-tight text-[#172554]">
            Memverifikasi Lokasi Anda
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            Presensi kehadiran mewajibkan verifikasi lokasi berada di lingkungan
            SMKN 21 Jakarta. Pastikan GPS aktif dan izinkan akses lokasi pada
            browser.
          </p>
        </div>

        <div className="space-y-2.5 pt-1">
          <button type="button" onClick={onGoBack} className={btnOutline}>
            <span>Kembali</span>
          </button>
          <button
            type="button"
            onClick={onSimulateInside}
            className={btnDevSubtle}
          >
            <FlaskConical className="h-3.5 w-3.5 text-slate-400" />
            <span>Mode Dev: Simulasi Lokasi SMKN 21</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export interface AbsensiGpsBlockedOverlayProps {
  geoState: GeoState;
  onCheckGeofence: () => void;
  onGoBack: () => void;
  onSimulateInside: () => void;
}

export function AbsensiGpsBlockedOverlay({
  geoState,
  onCheckGeofence,
  onGoBack,
  onSimulateInside,
}: AbsensiGpsBlockedOverlayProps): React.JSX.Element {
  const { panelCls, cardCls, btnPrimary, btnDevSubtle } = ABSENSI_UI_CLASSES;

  return (
    <div className={`${panelCls} z-40`}>
      <div className={cardCls}>
        <div className="text-center space-y-2.5">
          <div className="flex justify-center">
            <img
              src={
                geoState.error ? permissionLocationImg : permissionOutsideImg
              }
              alt={
                geoState.error
                  ? "Ilustrasi akses lokasi diperlukan"
                  : "Ilustrasi di luar lingkungan SMKN 21"
              }
              className="mx-auto h-36 sm:h-44 w-auto object-contain select-none pointer-events-none"
            />
          </div>

          <h2 className="text-xl font-extrabold tracking-tight text-[#172554]">
            {geoState.error
              ? "Akses Lokasi Diperlukan"
              : "Di Luar Lingkungan SMKN 21"}
          </h2>

          <p className="text-sm leading-relaxed text-slate-600">
            Presensi biometrik wajah hanya dapat dilakukan saat Anda berada di
            area sekolah SMKN 21 Jakarta.
          </p>
        </div>

        {(geoState.distanceMeters != null || geoState.error) && (
          <div
            className={`rounded-xl border px-3.5 py-3 text-xs leading-relaxed flex items-start gap-2.5 ${
              geoState.error
                ? "border-amber-200 bg-amber-50/70 text-amber-900"
                : "border-rose-200 bg-rose-50/70 text-rose-900"
            }`}
          >
            <AlertTriangle
              className={`h-4 w-4 shrink-0 mt-0.5 ${
                geoState.error ? "text-amber-600" : "text-rose-600"
              }`}
            />
            <div className="space-y-0.5">
              {geoState.distanceMeters != null && (
                <p className="font-semibold">
                  Jarak Anda saat ini ~{formatDistance(geoState.distanceMeters)}{" "}
                  dari sekolah.
                </p>
              )}
              {geoState.error && (
                <p className="font-medium">{geoState.error}</p>
              )}
            </div>
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={onCheckGeofence}
            disabled={geoState.loading}
            className={btnPrimary}
          >
            {geoState.loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            <span>
              {geoState.loading ? "Mengecek Lokasi..." : "Cek Ulang Lokasi"}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <Link
              to="/izin"
              className="press inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[#EEF5FF] hover:bg-[#DCEAFE] px-4 py-2 text-xs font-bold text-[#2563EB] transition-colors"
            >
              <FileText className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>Ajukan Izin</span>
            </Link>
            <button
              type="button"
              onClick={onGoBack}
              className="press inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-[#DCE7FB] bg-white px-4 py-2 text-xs font-bold text-[#172554] shadow-2xs transition-colors hover:bg-[#F5F9FF] cursor-pointer"
            >
              <span>Kembali</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onSimulateInside}
            className={btnDevSubtle}
          >
            <FlaskConical className="h-3.5 w-3.5 text-slate-400" />
            <span>Mode Dev: Simulasi Lokasi SMKN 21</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export interface AbsensiDisambiguationOverlayProps {
  disambig: DisambiguationState;
  secondFactor: string;
  onSecondFactorChange: (value: string) => void;
  loading: boolean;
  onCancel: () => void;
  onSubmit: () => void;
}

export function AbsensiDisambiguationOverlay({
  disambig,
  secondFactor,
  onSecondFactorChange,
  loading,
  onCancel,
  onSubmit,
}: AbsensiDisambiguationOverlayProps): React.JSX.Element {
  const { panelCls, cardCls, btnOutline, btnPrimary } = ABSENSI_UI_CLASSES;

  return (
    <div className={`${panelCls} z-50`}>
      <form
        className={cardCls}
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <div className="text-center space-y-2.5">
          <div className="mx-auto flex justify-center">
            <ShieldGateDuotoneIcon className="h-14 w-14" />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF7E8] px-3 py-1 text-xs font-bold text-amber-700">
            Verifikasi Identitas
          </span>
          <h2 className="text-xl font-extrabold tracking-tight text-[#172554]">
            Konfirmasi {disambig.digits} Digit Terakhir NIS
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            Wajah terdeteksi mirip lebih dari satu siswa. Masukkan{" "}
            {disambig.digits} digit terakhir NIS Anda untuk memastikan presensi
            tercatat ke akun yang tepat.
          </p>
          {disambig.error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-left text-xs font-medium text-rose-700"
            >
              {disambig.error}
            </div>
          )}
        </div>

        <div>
          <label
            htmlFor="second-factor"
            className="mb-1.5 block text-xs font-semibold text-slate-600"
          >
            {disambig.digits} Digit Terakhir NIS
          </label>
          <input
            id="second-factor"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            autoFocus
            maxLength={8}
            value={secondFactor}
            onChange={(e) =>
              onSecondFactorChange(e.target.value.replace(/\D/g, ""))
            }
            placeholder="Contoh: 123"
            className="w-full rounded-2xl border border-[#DCE7FB] bg-white px-3 py-3 text-center text-2xl font-extrabold tabular-nums tracking-widest text-[#172554] shadow-[0_6px_18px_rgba(37,99,235,0.06)] focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 focus:outline-hidden transition-all"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className={btnOutline}
          >
            <span>Batal</span>
          </button>
          <button
            type="submit"
            disabled={loading || secondFactor.length < disambig.digits}
            className={btnPrimary}
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Konfirmasi</span>
          </button>
        </div>
      </form>
    </div>
  );
}
