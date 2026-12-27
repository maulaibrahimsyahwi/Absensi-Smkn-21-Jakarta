import React from "react";
import { Clock, Volume2, VolumeX, CloudOff, FlaskConical } from "lucide-react";
import type { RejectedNotice } from "../../services/offlineQueue";
import { ABSENSI_UI_CLASSES } from "./absensiHarianTypes";

export interface AbsensiTopBarAndBannersProps {
  onGoBack: () => void;
  mutedVoice: boolean;
  onToggleVoice: () => void;
  offlineQueueCount: number;
  onOpenOfflineModal: () => void;
  geoSimulated: boolean;
  geoIsWithinRadius: boolean;
  onToggleSimulateLocation: () => void;
  jamBukaLabel: string;
  jamBatasLabel: string;
  modeDarurat: boolean;
  currentTime: string;
  isTimeTampered: boolean;
  timeDriftSeconds: number;
  rejectedNotice: RejectedNotice | null;
  onClearRejectedNotice: () => void;
  showMedicalExemptBanner: boolean;
  medicalExemptionAlasan?: string | null;
}

export default function AbsensiTopBarAndBanners({
  onGoBack,
  mutedVoice,
  onToggleVoice,
  offlineQueueCount,
  onOpenOfflineModal,
  geoSimulated,
  geoIsWithinRadius,
  onToggleSimulateLocation,
  jamBukaLabel,
  jamBatasLabel,
  modeDarurat,
  currentTime,
  isTimeTampered,
  timeDriftSeconds,
  rejectedNotice,
  onClearRejectedNotice,
  showMedicalExemptBanner,
  medicalExemptionAlasan,
}: AbsensiTopBarAndBannersProps): React.JSX.Element {
  const { chipCls, bannerCls } = ABSENSI_UI_CLASSES;

  return (
    <>
      {/* 4. Bar Atas (target sentuh >= 48px) */}
      <div className="pointer-events-auto absolute inset-x-3 top-2 z-20 flex items-center justify-between pt-[max(0.5rem,env(safe-area-inset-top,0px))] sm:inset-x-6 sm:top-4">
        <button
          type="button"
          onClick={onGoBack}
          title="Kembali"
          aria-label="Kembali"
          className={`${chipCls} min-w-12 justify-center transition-colors hover:bg-black/80 active:scale-95 cursor-pointer`}
        >
          <span className="hidden sm:inline">Kembali</span>
        </button>

        <div className="flex items-center gap-2">
          {/* Suara konfirmasi */}
          <button
            type="button"
            onClick={onToggleVoice}
            aria-pressed={mutedVoice}
            aria-label={
              mutedVoice
                ? "Aktifkan suara konfirmasi"
                : "Matikan suara konfirmasi"
            }
            title={
              mutedVoice
                ? "Suara konfirmasi dimatikan (Klik untuk aktifkan)"
                : "Suara konfirmasi gerbang aktif (Klik untuk matikan)"
            }
            className={`${chipCls} min-w-12 justify-center transition-colors hover:bg-black/80 active:scale-95 cursor-pointer ${
              mutedVoice ? "text-white/60" : ""
            }`}
          >
            {mutedVoice ? (
              <VolumeX className="h-5 w-5" />
            ) : (
              <Volume2 className="h-5 w-5" />
            )}
          </button>

          {/* Antrean offline kiosk */}
          {offlineQueueCount > 0 && (
            <button
              type="button"
              onClick={onOpenOfflineModal}
              title="Ada presensi darurat tersimpan di buffer lokal kiosk. Klik untuk melihat & menyinkronkan."
              className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-amber-400 px-3 text-xs font-semibold text-slate-900 transition-colors hover:bg-amber-300 active:scale-95"
            >
              <CloudOff className="h-4 w-4 shrink-0" />
              <span className="tabular-nums">
                <span className="hidden sm:inline">Buffer </span>offline (
                {offlineQueueCount})
              </span>
            </button>
          )}

          {/* Mode Dev: Simulasi GPS SMKN 21 */}
          <button
            type="button"
            onClick={onToggleSimulateLocation}
            title={
              geoSimulated
                ? "Mode Dev aktif (simulasi lokasi SMKN 21). Klik untuk mematikan dan kembali ke GPS asli."
                : "Aktifkan Mode Dev (simulasi lokasi SMKN 21)"
            }
            aria-pressed={geoSimulated}
            className={`${chipCls} cursor-pointer transition-colors active:scale-95 ${
              geoSimulated
                ? "border-amber-400/60 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30"
                : "hover:bg-black/80"
            }`}
          >
            <FlaskConical
              className={`h-4 w-4 shrink-0 ${
                geoSimulated ? "text-amber-300" : "text-white/70"
              }`}
            />
            <span className="hidden sm:inline">
              {geoSimulated
                ? geoIsWithinRadius
                  ? "Mode Dev: SMKN 21"
                  : "Mode Dev: Aktif"
                : "Mode Dev"}
            </span>
            <span className="sm:hidden">Dev</span>
          </button>

          <div className={`${chipCls} hidden md:inline-flex`}>
            <Clock className="h-4 w-4 text-white/60" />
            <span className="tabular-nums">
              {jamBukaLabel} – {jamBatasLabel} WIB
              {modeDarurat ? " (Darurat)" : ""}
            </span>
          </div>
          <div className={chipCls}>
            <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse"></span>
            <span className="text-xs font-semibold tabular-nums sm:text-sm">
              {currentTime || "00:00:00 WIB"}
            </span>
          </div>
        </div>
      </div>

      {/* Banner: jam HP tidak sinkron */}
      {isTimeTampered && (
        <div
          role="alert"
          className="absolute inset-x-3 top-16 z-30 flex justify-center animate-in fade-in sm:inset-x-auto sm:left-1/2 sm:top-18 sm:-translate-x-1/2"
        >
          <div className="inline-flex max-w-md items-start gap-2 rounded-xl border border-rose-400 bg-rose-600 px-3.5 py-2 text-xs font-medium text-white shadow-sm">
            <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-white" />
            <span>
              Jam HP tidak sinkron ({timeDriftSeconds} detik). Aktifkan "Waktu
              Otomatis" di setelan HP sebelum presensi.
            </span>
          </div>
        </div>
      )}

      {/* Banner: rekaman offline ditolak server */}
      {rejectedNotice && (
        <div
          role="alert"
          className="pointer-events-auto absolute inset-x-3 top-28 z-30 flex justify-center animate-in fade-in sm:inset-x-auto sm:left-1/2 sm:top-30 sm:-translate-x-1/2"
        >
          <div className="inline-flex max-w-md items-start gap-2 rounded-xl border border-rose-400 bg-rose-600 px-3.5 py-2 text-xs font-medium text-white shadow-sm">
            <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-white" />
            <span>
              {rejectedNotice.count} presensi offline ditolak server dan belum
              tercatat
              {rejectedNotice.reasons[0]
                ? `: ${rejectedNotice.reasons[0]}`
                : "."}{" "}
              Hubungi guru piket.{" "}
              <button
                type="button"
                onClick={onClearRejectedNotice}
                className="cursor-pointer underline underline-offset-2"
              >
                Tutup
              </button>
            </span>
          </div>
        </div>
      )}

      {/* Banner: dispensasi medis biometrik */}
      {showMedicalExemptBanner && (
        <div className="absolute inset-x-3 top-16 z-20 flex justify-center animate-in fade-in sm:inset-x-auto sm:left-1/2 sm:top-18 sm:-translate-x-1/2">
          <div className={bannerCls}>
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
            <span>
              Dispensasi medis biometrik:{" "}
              {medicalExemptionAlasan || "Cedera/Perban Wajah"} (kedipan
              dilewati)
            </span>
          </div>
        </div>
      )}
    </>
  );
}
