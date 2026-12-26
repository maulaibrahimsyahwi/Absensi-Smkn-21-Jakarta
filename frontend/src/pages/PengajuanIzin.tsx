import React from "react";
import { AlertCircle } from "lucide-react";
import { ReportDocDuotoneIcon } from "../components/ui/ThemeIcons";
import SignaturePadModal from "../components/SignaturePadModal";
import {
  PengajuanIzinAlumniGate,
  PengajuanIzinReceiptCard,
} from "../components/izin/PengajuanIzinStates";
import IzinIdentityAndReasonPanel from "../components/izin/IzinIdentityAndReasonPanel";
import IzinEvidenceAndSubmitPanel from "../components/izin/IzinEvidenceAndSubmitPanel";
import { usePengajuanIzinForm } from "../hooks/usePengajuanIzinForm";

export default function PengajuanIzin(): React.JSX.Element {
  const {
    user,
    isSiswa,
    nis,
    checkingNis,
    siswaData,
    nisError,
    handleNisChange,
    jenis,
    setJenis,
    tanggalMulai,
    tanggalSelesai,
    setTanggalSelesai,
    handleTanggalMulaiChange,
    durasiHari,
    alasan,
    setAlasan,
    suratBukti,
    suratPreview,
    suratMeta,
    isDragging,
    cameraInputRef,
    galleryInputRef,
    handleFileChange,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleHapusFoto,
    studentSignature,
    showSigModal,
    setShowSigModal,
    handleSaveSignature,
    handleClearSignature,
    geoLoc,
    ambilLokasiGPS,
    handleSimulasiLokasi,
    checks,
    completedCount,
    isFormComplete,
    loading,
    errorMsg,
    errorRef,
    submittedData,
    handleSubmit,
    handleReset,
    handleGoBack,
    handleGoBackAlumni,
  } = usePengajuanIzinForm();

  // Siswa Alumni: Blokir akses
  if (isSiswa && user?.status === "Alumni") {
    return (
      <PengajuanIzinAlumniGate
        userNama={user?.nama}
        onGoBack={handleGoBackAlumni}
      />
    );
  }

  return (
    <div className="w-full min-w-0 max-w-[1680px] mx-auto py-4 sm:py-5 px-3.5 sm:px-6 lg:px-8 overflow-x-clip">
      {submittedData ? (
        <PengajuanIzinReceiptCard
          submittedData={submittedData}
          onReset={handleReset}
          onGoBack={handleGoBack}
        />
      ) : (
        /* SUBMISSION FORM — FULL KANAN-KIRI DI DESKTOP */
        <div className="space-y-4 sm:space-y-3">
          {/* Header Bar */}
          <div className="bg-white rounded-[22px] border border-white/95 shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] px-5 py-4 sm:px-6 sm:py-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <ReportDocDuotoneIcon className="w-7 h-7 shrink-0" />
              <div className="min-w-0">
                <h1 className="text-base sm:text-xl font-extrabold text-[#172554] leading-tight truncate">
                  Pengajuan Surat Izin / Sakit
                </h1>
                <p className="text-xs text-slate-500 leading-snug mt-0.5">
                  Formulir mandiri untuk siswa dan orang tua murid SMKN 21
                  Jakarta
                </p>
              </div>
            </div>

            {/* Ringkasan kelengkapan di pojok kanan header */}
            <div className="hidden sm:flex items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium">Kelengkapan</span>
              <span
                className={`px-3 py-1 rounded-full font-bold tabular-nums ${
                  isFormComplete
                    ? "bg-[#E9FBF2] text-emerald-700"
                    : "bg-[#EEF5FF] text-[#2563EB]"
                }`}
              >
                {completedCount}/{checks.length}
              </span>
            </div>
          </div>

          {errorMsg && (
            <div
              ref={errorRef}
              className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs sm:text-sm text-rose-700 animate-in fade-in"
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-500" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch"
          >
            {/* KOLOM KIRI (7/12): Identitas Siswa, Jenis, Tanggal & Alasan */}
            <IzinIdentityAndReasonPanel
              isSiswa={isSiswa}
              nis={nis}
              onNisChange={handleNisChange}
              checkingNis={checkingNis}
              siswaData={siswaData}
              nisError={nisError}
              jenis={jenis}
              onJenisChange={setJenis}
              tanggalMulai={tanggalMulai}
              onTanggalMulaiChange={handleTanggalMulaiChange}
              tanggalSelesai={tanggalSelesai}
              onTanggalSelesaiChange={setTanggalSelesai}
              durasiHari={durasiHari}
              alasan={alasan}
              onAlasanChange={setAlasan}
            />

            {/* KOLOM KANAN (5/12): Upload Dropzone 1 Kotak (Maks 3MB), TTD, GPS & Kirim */}
            <IzinEvidenceAndSubmitPanel
              cameraInputRef={cameraInputRef}
              galleryInputRef={galleryInputRef}
              suratBukti={suratBukti}
              suratPreview={suratPreview}
              suratMeta={suratMeta}
              isDragging={isDragging}
              onFileChange={handleFileChange}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onHapusFoto={handleHapusFoto}
              studentSignature={studentSignature}
              onOpenSigModal={() => setShowSigModal(true)}
              onClearSignature={handleClearSignature}
              geoLoc={geoLoc}
              onDetectGps={ambilLokasiGPS}
              onSimulateGps={handleSimulasiLokasi}
              checks={checks}
              isFormComplete={isFormComplete}
              loading={loading}
              siswaData={siswaData}
              alasan={alasan}
              jenis={jenis}
            />
          </form>
        </div>
      )}

      {/* Signature Pad Modal Siswa */}
      <SignaturePadModal
        isOpen={showSigModal}
        onClose={() => setShowSigModal(false)}
        onSave={handleSaveSignature}
        initialSignature={studentSignature}
        title="Tanda Tangan Digital Siswa"
        signerName={siswaData?.nama || user?.nama || "Siswa"}
      />
    </div>
  );
}
