import React from "react";
import {
  Building2,
  CheckSquare,
  FileSpreadsheet,
  FileText,
  Loader2,
  Lock,
  Plus,
  Unlock,
  Users,
} from "lucide-react";
import ToastNotification from "../components/common/ToastNotification";
import Button from "../components/ui/Button";
import { BriefcaseDuotoneIcon } from "../components/ui/ThemeIcons";
import ModalImportPklExcel from "../components/pkl/ModalImportPklExcel";
import TabPersetujuanPkl from "../components/pkl/TabPersetujuanPkl";
import TabLogbookPkl from "../components/pkl/TabLogbookPkl";
import TabPenempatanPkl from "../components/pkl/TabPenempatanPkl";
import TabDirektoriPkl from "../components/pkl/TabDirektoriPkl";
import ModalFormTempatPkl from "../components/pkl/ModalFormTempatPkl";
import ModalFormPenempatanPkl from "../components/pkl/ModalFormPenempatanPkl";
import ModalLogbookDanAksiPkl from "../components/pkl/ModalLogbookDanAksiPkl";
import {
  formatDateIndo,
  type ActiveTab,
} from "../components/pkl/manajemenPklTypes";
import { useManajemenPkl } from "../hooks/useManajemenPkl";

export default function ManajemenPkl(): React.JSX.Element {
  const {
    isAdmin,
    activeTab,
    setActiveTab,
    notification,
    setNotification,
    tempatList,
    loadingMaster,
    tanggalFilter,
    setTanggalFilter,
    showAllDates,
    setShowAllDates,
    logbookKelasFilter,
    setLogbookKelasFilter,
    logbookTempatFilter,
    setLogbookTempatFilter,
    logbookSearch,
    setLogbookSearch,
    logbookList,
    belumAbsenList,
    logbookSummary,
    loadingLogbook,
    showBelumList,
    setShowBelumList,
    penempatanStatusFilter,
    handleChangePenempatanStatusFilter,
    penempatanSearch,
    setPenempatanSearch,
    selectedPenempatanIds,
    isImportModalOpen,
    setIsImportModalOpen,
    isBulkFinishConfirmOpen,
    setIsBulkFinishConfirmOpen,
    isBulkExtendModalOpen,
    setIsBulkExtendModalOpen,
    bulkExtendDate,
    setBulkExtendDate,
    bulkProcessing,
    pendaftaranPklDibuka,
    togglingPendaftaran,
    dirSearch,
    setDirSearch,
    dirJurusanFilter,
    setDirJurusanFilter,
    dirTahunFilter,
    setDirTahunFilter,
    expandedTempatIds,
    catatanTarget,
    setCatatanTarget,
    catatanDraft,
    setCatatanDraft,
    savingCatatan,
    lightboxLog,
    setLightboxLog,
    isTempatModalOpen,
    setIsTempatModalOpen,
    editingTempat,
    tempatForm,
    setTempatForm,
    savingTempat,
    isPenempatanModalOpen,
    setIsPenempatanModalOpen,
    editingPenempatan,
    penempatanForm,
    setPenempatanForm,
    selectedSiswaIds,
    pickerSearch,
    setPickerSearch,
    pickerKelas,
    setPickerKelas,
    savingPenempatan,
    deleteTarget,
    setDeleteTarget,
    deleting,
    kelasXiiOptions,
    jurusanOptions,
    tahunAjaranOptions,
    activePlacementBySiswa,
    filteredPenempatan,
    filteredDirektori,
    filteredPickerSiswa,
    aktifPenempatanCount,
    pendingPenempatanList,
    allFilteredPenempatanSelected,
    selectedJurusanTokens,
    fetchMasterData,
    fetchLogbooks,
    openCatatanModal,
    handleSaveCatatan,
    openCreateTempat,
    openEditTempat,
    toggleJurusanChip,
    handleSaveTempat,
    openCreatePenempatan,
    openEditPenempatan,
    handleSavePenempatan,
    handleConfirmDelete,
    toggleExpandTempat,
    toggleSelectSiswa,
    toggleSelectAllFilteredSiswa,
    toggleSelectPenempatan,
    toggleSelectAllPenempatan,
    handleTogglePendaftaranPkl,
    handleBulkUpdatePenempatan,
  } = useManajemenPkl();

  return (
    <div className="w-full min-w-0 max-w-8xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6">
      <ToastNotification
        notification={notification}
        onClose={() => setNotification(null)}
      />

      {/* Framed Page Header */}
      <header className="bg-white rounded-[22px] border border-white/95 shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <BriefcaseDuotoneIcon className="w-7 h-7 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight text-[#172554]">
                Pemantauan &amp; Direktori PKL Kelas XII
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5 max-w-2xl">
                Pantau presensi, logbook harian siswa, penempatan Kelas XII,
                serta referensi tempat magang lintas angkatan.
              </p>
            </div>
          </div>

          {isAdmin && (
            <div className="flex items-center gap-2 flex-wrap w-full xl:w-auto">
              <button
                type="button"
                disabled={togglingPendaftaran}
                onClick={handleTogglePendaftaranPkl}
                title="Klik untuk membuka atau menutup pendaftaran mandiri PKL oleh siswa Kelas XII"
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                  pendaftaranPklDibuka
                    ? "bg-[#E9FBF2] hover:bg-emerald-100 text-emerald-800"
                    : "bg-[#F3F7FF] hover:bg-[#EAF2FF] text-slate-600"
                }`}
              >
                {togglingPendaftaran ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : pendaftaranPklDibuka ? (
                  <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>
                  Pendaftaran Siswa:{" "}
                  {pendaftaranPklDibuka ? "Dibuka" : "Ditutup"}
                </span>
                <span
                  className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                    pendaftaranPklDibuka ? "bg-emerald-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`h-3 w-3 rounded-full bg-white shadow-xs transition-transform ${
                      pendaftaranPklDibuka ? "translate-x-3" : "translate-x-0"
                    }`}
                  />
                </span>
              </button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsImportModalOpen(true)}
                icon={
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                }
              >
                Impor Excel
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={openCreateTempat}
                icon={<Building2 className="w-3.5 h-3.5" />}
              >
                Tambah Mitra
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => openCreatePenempatan()}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Tempatkan Siswa XII
              </Button>
            </div>
          )}
        </div>

        {/* Tab Switcher (Persetujuan PKL Khusus Admin) */}
        <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            {
              key: "logbook" as ActiveTab,
              label: "Logbook & Presensi Harian",
              badge: logbookSummary.sudah_isi,
              highlight: false,
              icon: FileText,
            },
            ...(isAdmin
              ? [
                  {
                    key: "pengajuan" as ActiveTab,
                    label: "Persetujuan PKL",
                    badge: pendingPenempatanList.length,
                    highlight: pendingPenempatanList.length > 0,
                    icon: CheckSquare,
                  },
                ]
              : []),
            {
              key: "penempatan" as ActiveTab,
              label: "Penempatan Kelas XII",
              badge: aktifPenempatanCount,
              highlight: false,
              icon: Users,
            },
            {
              key: "direktori" as ActiveTab,
              label: "Direktori Tempat PKL (Referensi)",
              badge: tempatList.length,
              highlight: false,
              icon: Building2,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? "bg-[#2563EB] text-white shadow-[0_6px_14px_rgba(37,99,235,0.24)]"
                    : "bg-[#F4F8FF] text-[#172554]/80 hover:bg-[#EAF2FF] hover:text-[#2563EB]"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] tabular-nums leading-none ${
                    active
                      ? "bg-white/20 text-white"
                      : tab.highlight
                        ? "bg-amber-100 text-amber-800 font-extrabold"
                        : "bg-white text-[#172554]"
                  }`}
                >
                  {tab.badge}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      {/* TAB 1: LOGBOOK & PRESENSI HARIAN PKL */}
      {activeTab === "logbook" && (
        <TabLogbookPkl
          tanggalFilter={tanggalFilter}
          onTanggalFilterChange={setTanggalFilter}
          showAllDates={showAllDates}
          onToggleShowAllDates={() => setShowAllDates((v) => !v)}
          logbookKelasFilter={logbookKelasFilter}
          onLogbookKelasFilterChange={setLogbookKelasFilter}
          logbookTempatFilter={logbookTempatFilter}
          onLogbookTempatFilterChange={setLogbookTempatFilter}
          logbookSearch={logbookSearch}
          onLogbookSearchChange={setLogbookSearch}
          kelasXiiOptions={kelasXiiOptions}
          tempatList={tempatList}
          logbookList={logbookList}
          belumAbsenList={belumAbsenList}
          logbookSummary={logbookSummary}
          aktifPenempatanCount={aktifPenempatanCount}
          loadingLogbook={loadingLogbook}
          showBelumList={showBelumList}
          onToggleShowBelumList={() => setShowBelumList((v) => !v)}
          onOpenCatatanModal={openCatatanModal}
          onOpenLightbox={setLightboxLog}
        />
      )}

      {/* TAB 1B: PERSETUJUAN PENGAJUAN MANDIRI PKL (KHUSUS ADMINISTRATOR) */}
      {isAdmin && activeTab === "pengajuan" && (
        <TabPersetujuanPkl
          pendingList={pendingPenempatanList}
          loading={loadingMaster}
          formatDateIndo={formatDateIndo}
          onSuccess={(msg) =>
            setNotification({ type: "success", message: msg })
          }
          onError={(msg) => setNotification({ type: "error", message: msg })}
          onUpdated={() => {
            fetchMasterData();
            fetchLogbooks();
          }}
        />
      )}

      {/* TAB 2: PENEMPATAN PKL KELAS XII */}
      {activeTab === "penempatan" && (
        <TabPenempatanPkl
          isAdmin={isAdmin}
          penempatanStatusFilter={penempatanStatusFilter}
          onPenempatanStatusFilterChange={handleChangePenempatanStatusFilter}
          penempatanSearch={penempatanSearch}
          onPenempatanSearchChange={setPenempatanSearch}
          filteredPenempatan={filteredPenempatan}
          loadingMaster={loadingMaster}
          selectedPenempatanIds={selectedPenempatanIds}
          allFilteredPenempatanSelected={allFilteredPenempatanSelected}
          bulkProcessing={bulkProcessing}
          onToggleSelectPenempatan={toggleSelectPenempatan}
          onToggleSelectAllPenempatan={toggleSelectAllPenempatan}
          onOpenBulkFinishConfirm={() => setIsBulkFinishConfirmOpen(true)}
          onOpenBulkExtendModal={() => setIsBulkExtendModalOpen(true)}
          onOpenImportModal={() => setIsImportModalOpen(true)}
          onOpenCreatePenempatan={() => openCreatePenempatan()}
          onOpenEditPenempatan={openEditPenempatan}
          onRequestDeletePenempatan={setDeleteTarget}
        />
      )}

      {/* TAB 3: DIREKTORI TEMPAT PKL (REFERENSI LINTAS ANGKATAN) */}
      {activeTab === "direktori" && (
        <TabDirektoriPkl
          isAdmin={isAdmin}
          dirSearch={dirSearch}
          onDirSearchChange={setDirSearch}
          dirTahunFilter={dirTahunFilter}
          onDirTahunFilterChange={setDirTahunFilter}
          dirJurusanFilter={dirJurusanFilter}
          onDirJurusanFilterChange={setDirJurusanFilter}
          tahunAjaranOptions={tahunAjaranOptions}
          jurusanOptions={jurusanOptions}
          loadingMaster={loadingMaster}
          filteredDirektori={filteredDirektori}
          expandedTempatIds={expandedTempatIds}
          onToggleExpandTempat={toggleExpandTempat}
          onOpenCreateTempat={openCreateTempat}
          onOpenEditTempat={openEditTempat}
          onOpenCreatePenempatanForTempat={(id) => openCreatePenempatan(id)}
          onRequestDeleteTempat={setDeleteTarget}
        />
      )}

      {/* MODALS: CATATAN, LIGHTBOX, HAPUS, & AKSI MASSAL */}
      <ModalLogbookDanAksiPkl
        catatanTarget={catatanTarget}
        catatanDraft={catatanDraft}
        onCatatanDraftChange={setCatatanDraft}
        savingCatatan={savingCatatan}
        onCloseCatatan={() => setCatatanTarget(null)}
        onSaveCatatan={handleSaveCatatan}
        lightboxLog={lightboxLog}
        onCloseLightbox={() => setLightboxLog(null)}
        deleteTarget={deleteTarget}
        deleting={deleting}
        onCloseDelete={() => setDeleteTarget(null)}
        onConfirmDelete={handleConfirmDelete}
        selectedPenempatanCount={selectedPenempatanIds.length}
        isBulkFinishConfirmOpen={isBulkFinishConfirmOpen}
        onCloseBulkFinishConfirm={() => setIsBulkFinishConfirmOpen(false)}
        onConfirmBulkFinish={() => handleBulkUpdatePenempatan("finish")}
        isBulkExtendModalOpen={isBulkExtendModalOpen}
        onCloseBulkExtendModal={() => setIsBulkExtendModalOpen(false)}
        bulkExtendDate={bulkExtendDate}
        onBulkExtendDateChange={setBulkExtendDate}
        onConfirmBulkExtend={() =>
          handleBulkUpdatePenempatan("extend", bulkExtendDate)
        }
        bulkProcessing={bulkProcessing}
      />

      {/* MODAL FORM: TAMBAH / EDIT MITRA DUDI */}
      <ModalFormTempatPkl
        isOpen={isTempatModalOpen}
        onClose={() => setIsTempatModalOpen(false)}
        editingTempat={editingTempat}
        tempatForm={tempatForm}
        onChangeTempatForm={setTempatForm}
        jurusanOptions={jurusanOptions}
        selectedJurusanTokens={selectedJurusanTokens}
        onToggleJurusanChip={toggleJurusanChip}
        savingTempat={savingTempat}
        onSaveTempat={handleSaveTempat}
      />

      {/* MODAL FORM: TAMBAH (BATCH) / EDIT PENEMPATAN SISWA KELAS XII */}
      <ModalFormPenempatanPkl
        isOpen={isPenempatanModalOpen}
        onClose={() => setIsPenempatanModalOpen(false)}
        editingPenempatan={editingPenempatan}
        penempatanForm={penempatanForm}
        onChangePenempatanForm={setPenempatanForm}
        tempatList={tempatList}
        kelasXiiOptions={kelasXiiOptions}
        selectedSiswaIds={selectedSiswaIds}
        pickerSearch={pickerSearch}
        onPickerSearchChange={setPickerSearch}
        pickerKelas={pickerKelas}
        onPickerKelasChange={setPickerKelas}
        filteredPickerSiswa={filteredPickerSiswa}
        activePlacementBySiswa={activePlacementBySiswa}
        onToggleSelectSiswa={toggleSelectSiswa}
        onToggleSelectAllFilteredSiswa={toggleSelectAllFilteredSiswa}
        savingPenempatan={savingPenempatan}
        onSavePenempatan={handleSavePenempatan}
      />

      {/* MODAL IMPOR MASSAL EXCEL PENEMPATAN PKL */}
      <ModalImportPklExcel
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        defaultTahunAjaran={penempatanForm.tahun_ajaran || "2026/2027"}
        onImported={(msg) => {
          setNotification({ type: "success", message: msg });
          fetchMasterData();
          fetchLogbooks();
        }}
        onError={(msg) => setNotification({ type: "error", message: msg })}
      />
    </div>
  );
}
