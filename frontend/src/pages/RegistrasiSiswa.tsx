import React from "react";
import FormTambahSiswa from "../components/registrasi/FormTambahSiswa";
import TabelDaftarSiswa from "../components/registrasi/TabelDaftarSiswa";
import RegistrasiHeaderBar from "../components/registrasi/RegistrasiHeaderBar";
import RegistrasiModalsCluster from "../components/registrasi/RegistrasiModalsCluster";
import ToastNotification from "../components/common/ToastNotification";
import { useRegistrasiSiswa } from "../hooks/useRegistrasiSiswa";
import {
  JURUSAN_SMKN21,
  KELAS_PER_JURUSAN,
  DAFTAR_KELAS_SMKN21,
  KELAS_GROUPS_DROPDOWN,
  getJurusanInfo,
} from "../constants/schoolData";

// Re-export untuk kompatibilitas backward
export {
  JURUSAN_SMKN21,
  KELAS_PER_JURUSAN,
  DAFTAR_KELAS_SMKN21,
  KELAS_GROUPS_DROPDOWN,
  getJurusanInfo,
};

export default function RegistrasiSiswa(): React.JSX.Element {
  const {
    webcamRef,
    siswaList,
    loadingList,
    submitting,
    searchTerm,
    setSearchTerm,
    kelasFilter,
    setKelasFilter,
    statusFilter,
    setStatusFilter,
    view,
    setView,
    selectedIds,
    isAllSelected,
    isSomeSelected,
    toggleSelectAll,
    toggleSelectSiswa,
    clearSelection,
    nis,
    setNis,
    nama,
    setNama,
    kelas,
    setKelas,
    jenisKelamin,
    setJenisKelamin,
    samples,
    currentSlot,
    setCurrentSlot,
    takeSamplePhoto,
    removeSample,
    handleRegister,
    notification,
    setNotification,
    twinPrompt,
    setTwinPrompt,
    confirmTwinRegistration,
    editingSiswa,
    setEditingSiswa,
    deletingSiswa,
    setDeletingSiswa,
    reRecordingSiswa,
    showCancelReRecordModal,
    setShowCancelReRecordModal,
    handleCancelReRecord,
    confirmCancelReRecordAndLeave,
    resettingPasswordSiswa,
    setResettingPasswordSiswa,
    resettingFaceSiswa,
    setResettingFaceSiswa,
    resettingSignatureSiswa,
    setResettingSignatureSiswa,
    resetting2faSiswa,
    setResetting2faSiswa,
    resettingLoading,
    isImportModalOpen,
    setIsImportModalOpen,
    luluskanModalData,
    closeLuluskanModal,
    bulkDeleting,
    setBulkDeleting,
    actionLoading,
    isKenaikanModalOpen,
    setIsKenaikanModalOpen,
    isKelolaKelasOpen,
    setIsKelolaKelasOpen,
    medicalExemptionSiswa,
    setMedicalExemptionSiswa,
    kelasGroupsDropdown,
    totalAktif,
    totalAlumni,
    totalKelasXIIAktif,
    filteredSiswa,
    uniqueKelas,
    handleLuluskanTingkatXII,
    handleLuluskanSelected,
    handleLuluskanSingle,
    confirmLuluskanModal,
    handleAktifkanSingle,
    confirmBulkDelete,
    confirmDeleteSiswa,
    handleToggleKetuaKelas,
    handleUpdateSiswa,
    handleResetPasswordConfirm,
    handleStartReRecord,
    handleResetFaceConfirm,
    handleResetSignatureConfirm,
    handleReset2faConfirm,
    handleImportSuccess,
    handleKenaikanSuccess,
    handleMedicalExemptionSuccess,
    handleKelasUpdated,
  } = useRegistrasiSiswa();

  return (
    <div className="w-full min-w-0 py-5 sm:py-7 px-3.5 sm:px-6 lg:px-8 max-w-8xl mx-auto">
      {/* Toast Notification Seragam */}
      <ToastNotification
        notification={notification}
        onClose={() => setNotification(null)}
      />

      <RegistrasiHeaderBar
        view={view}
        onViewChange={setView}
        filteredCount={filteredSiswa.length}
        isReRecording={Boolean(reRecordingSiswa)}
        onOpenKelolaKelas={() => setIsKelolaKelasOpen(true)}
        onOpenImportDapodik={() => setIsImportModalOpen(true)}
      />

      {/* Main Grid: Form Left, Student Table Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-4">
        {/* Kolom Kiri: Form & Kamera Perekam */}
        <div
          className={`${view === "tambah" ? "block" : "hidden"} lg:col-span-5 lg:block min-w-0`}
        >
          <FormTambahSiswa
            nis={nis}
            setNis={setNis}
            nama={nama}
            setNama={setNama}
            kelas={kelas}
            setKelas={setKelas}
            jenisKelamin={jenisKelamin}
            setJenisKelamin={setJenisKelamin}
            samples={samples}
            currentSlot={currentSlot}
            setCurrentSlot={setCurrentSlot}
            webcamRef={webcamRef}
            takeSamplePhoto={takeSamplePhoto}
            removeSample={removeSample}
            onSubmit={handleRegister}
            submitting={submitting}
            reRecordingSiswa={reRecordingSiswa}
            onCancelReRecord={handleCancelReRecord}
            siswaList={siswaList}
          />
        </div>

        {/* Kolom Kanan: Tabel Siswa & Aksi */}
        <div
          className={`${view === "daftar" ? "block" : "hidden"} lg:col-span-7 lg:block min-w-0`}
        >
          <TabelDaftarSiswa
            siswaList={siswaList}
            filteredSiswa={filteredSiswa}
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            kelasFilter={kelasFilter}
            setKelasFilter={setKelasFilter}
            uniqueKelas={uniqueKelas}
            selectedIds={selectedIds}
            isAllSelected={isAllSelected}
            isSomeSelected={isSomeSelected}
            toggleSelectAll={toggleSelectAll}
            toggleSelectSiswa={toggleSelectSiswa}
            totalAktif={totalAktif}
            totalAlumni={totalAlumni}
            totalKelasXIIAktif={totalKelasXIIAktif}
            onLuluskanTingkatXII={handleLuluskanTingkatXII}
            onKenaikanKelasMassal={() => setIsKenaikanModalOpen(true)}
            onMedicalExemption={(s) => setMedicalExemptionSiswa(s)}
            onLuluskanSelected={handleLuluskanSelected}
            onLuluskanSingle={handleLuluskanSingle}
            onAktifkanSingle={handleAktifkanSingle}
            onToggleKetuaKelas={handleToggleKetuaKelas}
            onReRecord={handleStartReRecord}
            onEdit={(s) => setEditingSiswa(s)}
            onDelete={(s) => setDeletingSiswa(s)}
            onResetPassword={(s) => setResettingPasswordSiswa(s)}
            onResetFace={(s) => setResettingFaceSiswa(s)}
            onResetSignature={(s) => setResettingSignatureSiswa(s)}
            onReset2fa={(s) => setResetting2faSiswa(s)}
            onBulkDelete={() => setBulkDeleting(true)}
            onClearSelection={clearSelection}
            loading={loadingList}
          />
        </div>
      </div>

      <RegistrasiModalsCluster
        siswaList={siswaList}
        kelasGroupsDropdown={kelasGroupsDropdown}
        selectedCount={selectedIds.length}
        totalKelasXIIAktif={totalKelasXIIAktif}
        actionLoading={actionLoading}
        resettingLoading={resettingLoading}
        luluskanModalData={luluskanModalData}
        onCloseLuluskanModal={closeLuluskanModal}
        onConfirmLuluskanModal={confirmLuluskanModal}
        deletingSiswa={deletingSiswa}
        setDeletingSiswa={setDeletingSiswa}
        onConfirmDeleteSiswa={confirmDeleteSiswa}
        bulkDeleting={bulkDeleting}
        onConfirmBulkDelete={confirmBulkDelete}
        onCloseBulkDelete={() => setBulkDeleting(false)}
        editingSiswa={editingSiswa}
        setEditingSiswa={setEditingSiswa}
        onUpdateSiswa={handleUpdateSiswa}
        onReRecord={handleStartReRecord}
        resettingPasswordSiswa={resettingPasswordSiswa}
        setResettingPasswordSiswa={setResettingPasswordSiswa}
        onResetPasswordConfirm={handleResetPasswordConfirm}
        resettingFaceSiswa={resettingFaceSiswa}
        setResettingFaceSiswa={setResettingFaceSiswa}
        onResetFaceConfirm={handleResetFaceConfirm}
        resettingSignatureSiswa={resettingSignatureSiswa}
        setResettingSignatureSiswa={setResettingSignatureSiswa}
        onResetSignatureConfirm={handleResetSignatureConfirm}
        resetting2faSiswa={resetting2faSiswa}
        setResetting2faSiswa={setResetting2faSiswa}
        onReset2faConfirm={handleReset2faConfirm}
        reRecordingSiswa={reRecordingSiswa}
        showCancelReRecordModal={showCancelReRecordModal}
        onCloseCancelReRecordModal={() => setShowCancelReRecordModal(false)}
        onConfirmCancelReRecordAndLeave={confirmCancelReRecordAndLeave}
        twinPrompt={twinPrompt}
        onCloseTwinPrompt={() => setTwinPrompt(null)}
        onConfirmTwinRegistration={confirmTwinRegistration}
        isImportModalOpen={isImportModalOpen}
        onCloseImportModal={() => setIsImportModalOpen(false)}
        onImportSuccess={handleImportSuccess}
        isKenaikanModalOpen={isKenaikanModalOpen}
        onCloseKenaikanModal={() => setIsKenaikanModalOpen(false)}
        onKenaikanSuccess={handleKenaikanSuccess}
        medicalExemptionSiswa={medicalExemptionSiswa}
        onCloseMedicalExemption={() => setMedicalExemptionSiswa(null)}
        onMedicalExemptionSuccess={handleMedicalExemptionSuccess}
        isKelolaKelasOpen={isKelolaKelasOpen}
        onCloseKelolaKelas={() => setIsKelolaKelasOpen(false)}
        onKelasUpdated={handleKelasUpdated}
      />
    </div>
  );
}
