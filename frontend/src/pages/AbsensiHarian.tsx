import React from "react";
import OfflineQueueModal from "../components/common/OfflineQueueModal";
import BiometricPrivacyModal from "../components/common/BiometricPrivacyModal";
import AbsensiCameraViewport from "../components/presensi/AbsensiCameraViewport";
import AbsensiTopBarAndBanners from "../components/presensi/AbsensiTopBarAndBanners";
import AbsensiResultOverlay from "../components/presensi/AbsensiResultOverlay";
import {
  AbsensiHolidayGate,
  AbsensiAlumniGate,
  AbsensiAlreadyAttendedOverlay,
  AbsensiNotOpenOverlay,
} from "../components/presensi/AbsensiOperationalGates";
import {
  AbsensiGpsWaitingOverlay,
  AbsensiGpsBlockedOverlay,
  AbsensiDisambiguationOverlay,
} from "../components/presensi/AbsensiGpsAndDisambigOverlays";
import { useAbsensiHarian } from "../hooks/useAbsensiHarian";

export default function AbsensiHarian(): React.JSX.Element {
  const {
    user,
    isSiswa,
    webcamRef,
    loading,
    result,
    currentTime,
    countdown,
    attendanceToday,
    isPjjActive,
    isHoliday,
    isSpecialSchoolDay,
    isAttendanceClosed,
    isMedicalExempt,
    showSuratPreview,
    setShowSuratPreview,
    mutedVoice,
    offlineQueueCount,
    showOfflineModal,
    setShowOfflineModal,
    showPrivacyModal,
    setShowPrivacyModal,
    isTimeTampered,
    timeDriftSeconds,
    camError,
    disambig,
    secondFactor,
    setSecondFactor,
    rejectedNotice,
    clearRejectedNotice,
    geoState,
    checkGeofence,
    simulateLocation,
    isGpsWaiting,
    isGpsBlocked,
    isFaceDetected,
    eyeState,
    isLiveVerified,
    isOfflineFallback,
    livenessHint,
    jamBukaLabel,
    jamBatasLabel,
    handleGoBack,
    handleToggleVoice,
    handleCameraError,
    handleOfflineSynced,
    cancelDisambig,
    submitDisambig,
  } = useAbsensiHarian();

  if (isAttendanceClosed) {
    return (
      <AbsensiHolidayGate
        attendanceToday={attendanceToday}
        isHoliday={isHoliday}
        showSuratPreview={showSuratPreview}
        onOpenSuratPreview={() => setShowSuratPreview(true)}
        onCloseSuratPreview={() => setShowSuratPreview(false)}
        onGoBack={handleGoBack}
      />
    );
  }

  // Siswa Alumni: Blokir akses ke presensi harian mandiri
  if (isSiswa && user?.status === "Alumni") {
    return <AbsensiAlumniGate userNama={user?.nama} />;
  }

  return (
    <div className="fixed inset-0 h-dvh w-full select-none overflow-hidden bg-black">
      <AbsensiCameraViewport
        webcamRef={webcamRef}
        camError={camError}
        onCameraError={handleCameraError}
        onGoBack={handleGoBack}
        isFaceDetected={isFaceDetected}
        countdown={countdown}
        loading={loading}
        isLiveVerified={isLiveVerified}
        eyeState={eyeState}
        isOfflineFallback={isOfflineFallback}
        livenessHint={livenessHint}
      />

      <AbsensiTopBarAndBanners
        onGoBack={handleGoBack}
        mutedVoice={mutedVoice}
        onToggleVoice={handleToggleVoice}
        offlineQueueCount={offlineQueueCount}
        onOpenOfflineModal={() => setShowOfflineModal(true)}
        geoSimulated={geoState.simulated}
        geoIsWithinRadius={geoState.isWithinRadius}
        onToggleSimulateLocation={() => {
          if (geoState.simulated) {
            void checkGeofence();
          } else {
            simulateLocation(true);
          }
        }}
        jamBukaLabel={jamBukaLabel}
        jamBatasLabel={jamBatasLabel}
        modeDarurat={Boolean(attendanceToday?.mode_darurat)}
        currentTime={currentTime}
        isTimeTampered={isTimeTampered}
        timeDriftSeconds={timeDriftSeconds}
        rejectedNotice={rejectedNotice}
        onClearRejectedNotice={clearRejectedNotice}
        showMedicalExemptBanner={isMedicalExempt && !result}
        medicalExemptionAlasan={user?.medical_exemption_alasan}
      />

      <AbsensiResultOverlay loading={loading} result={result} />

      {/* Overlay: siswa sudah presensi hari ini */}
      {isSiswa && attendanceToday?.already_attended && !result && (
        <AbsensiAlreadyAttendedOverlay
          userNama={user?.nama}
          userKelas={user?.kelas}
          attendanceToday={attendanceToday}
          isSpecialSchoolDay={isSpecialSchoolDay}
          onGoBack={handleGoBack}
        />
      )}

      {/* Overlay: presensi harian belum dibuka (< 05:00 WIB) */}
      {isSiswa &&
        attendanceToday &&
        attendanceToday.is_presensi_open === false &&
        !attendanceToday.already_attended && (
          <AbsensiNotOpenOverlay
            jamBukaLabel={jamBukaLabel}
            jamBatasLabel={jamBatasLabel}
            currentTime={currentTime}
            onGoBack={handleGoBack}
          />
        )}

      {/* 7A. Menunggu GPS */}
      {!isPjjActive && isGpsWaiting && (
        <AbsensiGpsWaitingOverlay
          onGoBack={handleGoBack}
          onSimulateInside={() => simulateLocation(true)}
        />
      )}

      {/* Faktor kedua: wajah mirip lebih dari satu siswa (kembar) */}
      {disambig && (
        <AbsensiDisambiguationOverlay
          disambig={disambig}
          secondFactor={secondFactor}
          onSecondFactorChange={setSecondFactor}
          loading={loading}
          onCancel={cancelDisambig}
          onSubmit={submitDisambig}
        />
      )}

      {/* 7B. Geofence: di luar area / akses lokasi diperlukan */}
      {!isPjjActive && isGpsBlocked && (
        <AbsensiGpsBlockedOverlay
          geoState={geoState}
          onCheckGeofence={checkGeofence}
          onGoBack={handleGoBack}
          onSimulateInside={() => simulateLocation(true)}
        />
      )}

      {/* Modal Antrean Presensi Offline Buffer */}
      <OfflineQueueModal
        isOpen={showOfflineModal}
        onClose={() => setShowOfflineModal(false)}
        onSynced={handleOfflineSynced}
      />

      {/* Modal Kebijakan Privasi Biometrik */}
      <BiometricPrivacyModal
        isOpen={showPrivacyModal}
        onClose={() => setShowPrivacyModal(false)}
      />
    </div>
  );
}
