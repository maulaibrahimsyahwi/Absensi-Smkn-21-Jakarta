import React from "react";
import { Clock, Loader2 } from "lucide-react";
import ToastNotification from "../components/common/ToastNotification";
import { BriefcaseDuotoneIcon } from "../components/ui/ThemeIcons";
import FormPengajuanPklSiswa from "../components/pkl/FormPengajuanPklSiswa";
import {
  PklSiswaHolidayNotice,
  PklSiswaNonXiiGate,
  PklSiswaOutOfPeriodNotice,
  PklSiswaPlacementCard,
  PklSiswaTodayLogbookCard,
} from "../components/pkl/PklSiswaPlacementCard";
import PklSiswaAttendanceFlow from "../components/pkl/PklSiswaAttendanceFlow";
import {
  PklSiswaHistorySection,
  PklSiswaPhotoLightbox,
} from "../components/pkl/PklSiswaHistorySection";
import { usePklSiswa } from "../hooks/usePklSiswa";

export default function PklSiswa(): React.JSX.Element {
  const {
    webcamRef,
    loading,
    pklData,
    placement,
    todayLogbook,
    history,
    notification,
    setNotification,
    geo,
    hasValidGps,
    refreshLocation,
    camError,
    handleCameraError,
    verifyingFace,
    verifiedSession,
    isFaceDetected,
    isLiveVerified,
    isOfflineFallback,
    livenessHint,
    handleVerifyFace,
    kegiatan,
    setKegiatan,
    kendala,
    setKendala,
    fotoDataUrl,
    setFotoDataUrl,
    compressingFoto,
    handlePhotoSelect,
    submittingLogbook,
    handleSubmitLogbook,
    handleRescan,
    previewFoto,
    setPreviewFoto,
    handleNotifySuccess,
    handleNotifyError,
    handleRefreshFull,
  } = usePklSiswa();

  return (
    <div className="w-full min-w-0 max-w-8xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-7 pb-28 lg:pb-12 space-y-6">
      <ToastNotification
        notification={notification}
        onClose={() => setNotification(null)}
      />

      {/* Header Card */}
      <header className="bg-white rounded-[22px] border border-white/95 shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <BriefcaseDuotoneIcon className="w-7 h-7 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight text-[#172554] truncate">
              PKL &amp; Logbook Harian
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
              Presensi di lokasi magang &amp; catatan kegiatan
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-full bg-[#EEF5FF] text-[#2563EB]">
          <Clock className="w-3.5 h-3.5" />
          Batas aman s/d 15:00 WIB
        </span>
      </header>

      {loading ? (
        <div className="bg-white rounded-[22px] border border-white/95 shadow-[0_12px_32px_rgba(37,99,235,0.065)] p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
          <span>Memuat data penempatan PKL Anda...</span>
        </div>
      ) : !pklData?.has_active_pkl || !placement ? (
        pklData?.is_kelas_xii ? (
          <FormPengajuanPklSiswa
            pendaftaranDibuka={Boolean(pklData?.pendaftaran_pkl_dibuka)}
            pendingPlacement={pklData?.pending_placement || null}
            rejectedPlacement={pklData?.rejected_placement || null}
            onSuccess={handleNotifySuccess}
            onError={handleNotifyError}
            onRefresh={handleRefreshFull}
          />
        ) : (
          <PklSiswaNonXiiGate />
        )
      ) : (
        <>
          <PklSiswaPlacementCard placement={placement} />

          {todayLogbook ? (
            <PklSiswaTodayLogbookCard
              todayLogbook={todayLogbook}
              onPreviewFoto={setPreviewFoto}
            />
          ) : !pklData.is_school_day ? (
            <PklSiswaHolidayNotice holidayMessage={pklData.holiday_message} />
          ) : !pklData.in_active_period ? (
            <PklSiswaOutOfPeriodNotice
              tanggalMulai={placement.tanggal_mulai}
              tanggalSelesai={placement.tanggal_selesai}
            />
          ) : (
            <PklSiswaAttendanceFlow
              webcamRef={webcamRef}
              verifiedSession={verifiedSession}
              geo={geo}
              hasValidGps={hasValidGps}
              onRefreshLocation={refreshLocation}
              camError={camError}
              onCameraError={handleCameraError}
              isFaceDetected={isFaceDetected}
              isLiveVerified={isLiveVerified}
              isOfflineFallback={isOfflineFallback}
              livenessHint={livenessHint}
              verifyingFace={verifyingFace}
              onVerifyFace={handleVerifyFace}
              kegiatan={kegiatan}
              onKegiatanChange={setKegiatan}
              kendala={kendala}
              onKendalaChange={setKendala}
              fotoDataUrl={fotoDataUrl}
              onClearFoto={() => setFotoDataUrl(null)}
              compressingFoto={compressingFoto}
              onPhotoSelect={handlePhotoSelect}
              submittingLogbook={submittingLogbook}
              onSubmitLogbook={handleSubmitLogbook}
              onRescan={handleRescan}
            />
          )}

          <PklSiswaHistorySection
            history={history}
            onPreviewFoto={setPreviewFoto}
          />
        </>
      )}

      <PklSiswaPhotoLightbox
        previewFoto={previewFoto}
        onClose={() => setPreviewFoto(null)}
      />
    </div>
  );
}
