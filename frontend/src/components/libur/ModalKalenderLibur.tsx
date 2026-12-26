import React, { useState, useEffect } from "react";
import { X } from "lucide-react";
import Sheet from "../ui/Sheet";
import ModalPreviewSuratEdaran from "./ModalPreviewSuratEdaran";
import StatusHariIniBanner from "./subcomponents/StatusHariIniBanner";
import NotificationBanner from "./subcomponents/NotificationBanner";
import TabDaftarKalender from "./subcomponents/TabDaftarKalender";
import TabImportJadwal from "./subcomponents/TabImportJadwal";
import TabFormJadwal from "./subcomponents/TabFormJadwal";
import ModalKonfirmasiHapus from "./subcomponents/ModalKonfirmasiHapus";
import ModalOverrideHariIni from "./subcomponents/ModalOverrideHariIni";
import { useKalenderLibur } from "./hooks/useKalenderLibur";
import { useHolidayForm } from "./hooks/useHolidayForm";
import { useHolidayImport } from "./hooks/useHolidayImport";
import type {
  ModalKalenderLiburProps,
  TabType,
  HolidayEvent,
  HolidayPreviewData,
} from "./types";

export default function ModalKalenderLibur({
  isOpen,
  onClose,
  onRefreshStatus,
  initialTab = "daftar",
  embedded = false,
}: ModalKalenderLiburProps): React.JSX.Element | null {
  const [activeTab, setActiveTab] = useState<TabType>(
    (initialTab as TabType) || "daftar"
  );

  // Sub-dialog state
  const [deletingItem, setDeletingItem] = useState<HolidayEvent | null>(null);
  const [showOverrideModal, setShowOverrideModal] = useState<boolean>(false);
  const [overrideAction, setOverrideAction] = useState<"libur" | "masuk_khusus">("libur");
  const [previewSuratModal, setPreviewSuratModal] = useState<HolidayPreviewData | null>(null);

  // 1. Hook data & sinkronisasi kalender libur
  const {
    liburList,
    statusToday,
    isLoading,
    isSubmitting: isSubmittingOverride,
    notification,
    selectedTahun,
    calendarMonth,
    setSelectedTahun,
    setCalendarMonth,
    setNotification,
    fetchAllData,
    deleteHoliday,
    quickOverrideToday,
  } = useKalenderLibur({
    isOpen,
    onRefreshStatus,
  });

  // 2. Hook pengelolaan form (tambah / edit agenda)
  const {
    formData,
    editingId,
    isSubmitting: isSubmittingForm,
    isUploadingSurat,
    resetForm,
    updateFormField,
    setFormDateRange,
    initEditForm,
    initNewForm,
    handleSelectAttachment,
    handleRemoveAttachment,
    submitForm,
  } = useHolidayForm({
    onSuccess: () => setActiveTab("daftar"),
    onRefreshData: fetchAllData,
    onRefreshStatus,
    setNotification,
  });

  // 3. Hook impor file (Excel / CSV)
  const {
    importFileObj,
    isImporting,
    importStats,
    isDragOver,
    handleFileSelect,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    executeImport,
    resetImportState,
  } = useHolidayImport({
    onRefreshData: fetchAllData,
    onRefreshStatus,
    setNotification,
  });

  // Sinkronisasi tab saat modal dibuka kembali
  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab((initialTab as TabType) || "daftar");
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const tabs: { id: TabType; label: string; count?: number }[] = [
    { id: "daftar", label: "Daftar libur", count: liburList.length },
    { id: "import_file", label: "Import jadwal" },
    { id: "tambah", label: editingId ? "Edit jadwal" : "Tambah jadwal" },
  ];

  const handleTabChange = (tabId: TabType) => {
    if (tabId === "daftar") {
      setActiveTab("daftar");
      resetForm();
    } else if (tabId === "tambah") {
      setActiveTab("tambah");
      if (!editingId) resetForm();
    } else {
      setActiveTab(tabId);
    }
  };

  const handleTriggerOverride = (action: "libur" | "masuk_khusus") => {
    setOverrideAction(action);
    setShowOverrideModal(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    const isSuccess = await deleteHoliday(deletingItem);
    if (isSuccess) {
      setDeletingItem(null);
    }
  };

  const innerContent = (
    <>
      {!embedded && (
        <div className="px-5 py-4 border-b border-slate-100 bg-white flex items-start justify-between gap-4 shrink-0 select-none">
          <div className="min-w-0">
            <h2
              id="modal-libur-title"
              className="text-base font-bold tracking-tight text-slate-900"
            >
              Kalender Akademik
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Kelola libur semester, tanggal merah, dan agenda khusus sekolah
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            title="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Banner Status Operasional Hari Ini */}
      <StatusHariIniBanner
        statusToday={statusToday}
        onTriggerOverride={handleTriggerOverride}
      />

      {/* Banner Notifikasi Feedback */}
      <NotificationBanner
        notification={notification}
        onClose={() => setNotification(null)}
      />

      {/* Tab Navigasi */}
      <div className="px-5 sm:px-6 border-b border-slate-200 flex items-center gap-5 shrink-0 overflow-x-auto bg-white">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => handleTabChange(tab.id)}
            className={`py-3 -mb-px text-sm font-semibold border-b-2 whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === tab.id
                ? "border-[#2563EB] text-[#2563EB]"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === "number" && (
              <span
                className={`text-xs tabular-nums px-1.5 py-0.5 rounded-md ${
                  activeTab === tab.id
                    ? "bg-[#EAF2FF] text-[#2563EB]"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Konten Tab Aktif */}
      <div
        className={
          embedded
            ? "px-5 sm:px-6 py-5"
            : "flex-1 overflow-y-auto px-5 py-5"
        }
      >
        {activeTab === "daftar" && (
          <TabDaftarKalender
            isLoading={isLoading}
            events={liburList}
            selectedYear={selectedTahun}
            selectedMonth={calendarMonth}
            onSelectYear={setSelectedTahun}
            onSelectMonth={setCalendarMonth}
            onAddNewHoliday={(prefilledDate) => {
              initNewForm(prefilledDate);
              setActiveTab("tambah");
            }}
            onEditEvent={(item) => {
              initEditForm(item);
              setActiveTab("tambah");
            }}
            onDeleteEvent={(item) => setDeletingItem(item)}
            onPreviewSurat={(item) => setPreviewSuratModal(item)}
          />
        )}

        {activeTab === "import_file" && (
          <TabImportJadwal
            importFileObj={importFileObj}
            isImporting={isImporting}
            isDragOver={isDragOver}
            importStats={importStats}
            onFileSelect={handleFileSelect}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onSubmitImport={executeImport}
          />
        )}

        {activeTab === "tambah" && (
          <TabFormJadwal
            formData={formData}
            editingId={editingId}
            isSubmitting={isSubmittingForm}
            isUploadingSurat={isUploadingSurat}
            onFieldChange={updateFormField}
            onDateRangeChange={setFormDateRange}
            onAttachmentSelected={handleSelectAttachment}
            onAttachmentRemoved={handleRemoveAttachment}
            onPreviewAttachment={() =>
              setPreviewSuratModal({
                nama: formData.nama || "Surat Edaran",
                lampiran_surat: formData.lampiranUrl,
                nama_file_surat: formData.lampiranNamaFile,
              })
            }
            onCancel={() => {
              resetForm();
              setActiveTab("daftar");
            }}
            onSubmit={submitForm}
          />
        )}
      </div>
    </>
  );

  return (
    <>
      {embedded ? (
        <section
          aria-label="Kalender Akademik dan Hari Libur"
          className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col animate-in fade-in duration-200"
        >
          {innerContent}
        </section>
      ) : (
        <Sheet
          isOpen={isOpen}
          onClose={onClose}
          labelledBy="modal-libur-title"
          size="xl"
          tall
        >
          {innerContent}
        </Sheet>
      )}

      {/* Sub-modal: Konfirmasi Hapus Agenda */}
      <ModalKonfirmasiHapus
        isOpen={Boolean(deletingItem)}
        item={deletingItem}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* Sub-modal: Override Operasional Hari Ini */}
      <ModalOverrideHariIni
        isOpen={showOverrideModal}
        action={overrideAction}
        onClose={() => setShowOverrideModal(false)}
        onSubmit={async (payload) => {
          const isSuccess = await quickOverrideToday({
            action: overrideAction,
            ...payload,
          });
          if (isSuccess) {
            setShowOverrideModal(false);
          }
        }}
        isSubmitting={isSubmittingOverride}
      />

      {/* Sub-modal: Pratinjau Dokumen Lampiran */}
      <ModalPreviewSuratEdaran
        isOpen={Boolean(previewSuratModal)}
        onClose={() => setPreviewSuratModal(null)}
        suratData={previewSuratModal}
      />
    </>
  );
}
