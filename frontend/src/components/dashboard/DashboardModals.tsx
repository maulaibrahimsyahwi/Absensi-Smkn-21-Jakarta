import React from "react";
import ConfirmSheet from "../ui/ConfirmSheet";
import SignaturePadModal from "../SignaturePadModal";
import ToastNotification from "../common/ToastNotification";
import SuratLightboxModal from "./modals/SuratLightBoxModal";
import RejectIzinModal from "./modals/RejectIzinModal";
import SlipIzinPiketModal from "../piket/SlipIzinPiketModal";
import ModalExportLaporanSudin from "../admin/ModalExportLaporanSudin";
import type { AksiVerifikasi } from "../../services/izinService";
import type {
  DashboardNotification,
  DeletingIzinState,
} from "./dashboardTypes";

export interface DashboardModalsProps {
  selectedSuratModal: any | null;
  onCloseSuratModal: () => void;
  rejectModalItem: any | null;
  rejectNote: string;
  onRejectNoteChange: (note: string) => void;
  verifyingId: number | null;
  onConfirmReject: (id: number, aksi: AksiVerifikasi, note: string) => void;
  onCloseRejectModal: () => void;
  selectedSlipModal: any | null;
  onCloseSlipModal: () => void;
  deletingIzin: DeletingIzinState | null;
  deleteLoading: boolean;
  onCloseDeleteIzin: () => void;
  onConfirmDeleteIzin: () => void;
  showSigModal: boolean;
  onCloseSigModal: () => void;
  onSaveSignature: (dataUrl: string) => Promise<void>;
  initialSignature?: string | null;
  signerName: string;
  isSudinModalOpen: boolean;
  onCloseSudinModal: () => void;
  notification: DashboardNotification | null;
  onCloseNotification: () => void;
}

export default function DashboardModals({
  selectedSuratModal,
  onCloseSuratModal,
  rejectModalItem,
  rejectNote,
  onRejectNoteChange,
  verifyingId,
  onConfirmReject,
  onCloseRejectModal,
  selectedSlipModal,
  onCloseSlipModal,
  deletingIzin,
  deleteLoading,
  onCloseDeleteIzin,
  onConfirmDeleteIzin,
  showSigModal,
  onCloseSigModal,
  onSaveSignature,
  initialSignature,
  signerName,
  isSudinModalOpen,
  onCloseSudinModal,
  notification,
  onCloseNotification,
}: DashboardModalsProps): React.JSX.Element {
  return (
    <>
      {/* Lightbox foto surat bukti */}
      <SuratLightboxModal
        item={selectedSuratModal}
        onClose={onCloseSuratModal}
      />

      {/* Penolakan dengan catatan guru */}
      <RejectIzinModal
        item={rejectModalItem}
        rejectNote={rejectNote}
        setRejectNote={onRejectNoteChange}
        verifyingId={verifyingId}
        onConfirmReject={(id, note) => onConfirmReject(id, "Ditolak", note)}
        onClose={onCloseRejectModal}
      />

      {/* E-Slip izin meja piket */}
      <SlipIzinPiketModal
        isOpen={Boolean(selectedSlipModal)}
        slipData={selectedSlipModal}
        onClose={onCloseSlipModal}
      />

      {/* Konfirmasi hapus izin piket */}
      <ConfirmSheet
        isOpen={!!deletingIzin}
        onClose={onCloseDeleteIzin}
        onConfirm={onConfirmDeleteIzin}
        loading={deleteLoading}
        title="Hapus Surat Izin Piket?"
        subtitle="Tindakan ini tidak dapat dibatalkan"
        confirmLabel="Ya, Hapus Surat"
        cancelLabel="Batal"
        danger
      >
        <p>
          Apakah Anda yakin ingin menghapus surat izin untuk{" "}
          <strong className="text-slate-900">{deletingIzin?.nama}</strong>?
          Catatan surat izin ini akan dihapus secara permanen dari server.
        </p>
      </ConfirmSheet>

      {/* Tanda tangan guru piket */}
      <SignaturePadModal
        isOpen={showSigModal}
        onClose={onCloseSigModal}
        onSave={onSaveSignature}
        initialSignature={initialSignature}
        title="Tanda Tangan Digital Guru Piket"
        signerName={signerName}
      />

      {/* Ekspor laporan bulanan format Sudin */}
      <ModalExportLaporanSudin
        isOpen={isSudinModalOpen}
        onClose={onCloseSudinModal}
      />

      {/* Toast Terpadu (Desktop: Pojok Kanan Bawah, HP/Tablet: Atas Tengah) */}
      <ToastNotification
        notification={notification}
        onClose={onCloseNotification}
      />
    </>
  );
}
