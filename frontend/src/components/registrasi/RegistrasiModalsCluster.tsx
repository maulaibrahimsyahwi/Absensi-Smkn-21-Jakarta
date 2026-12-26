import React from "react";
import ConfirmSheet from "../ui/ConfirmSheet";
import EditSiswaModal from "./EditSiswaModal";
import DeleteSiswaModal from "./DeleteSiswaModal";
import LuluskanModal from "./LuluskanModal";
import ResetSiswaModals from "./ResetSiswaModals";
import ModalImportDapodik from "./ModalImportDapodik";
import KenaikanKelasModal from "./KenaikanKelasModal";
import MedicalExemptionModal from "./MedicalExemptionModal";
import ModalKelolaKelas from "../admin/ModalKelolaKelas";
import type { Siswa } from "../../types/auth";
import type {
  LuluskanModalState,
  TwinPromptState,
} from "./registrasiSiswaTypes";

export interface RegistrasiModalsClusterProps {
  siswaList: Siswa[];
  kelasGroupsDropdown: any[];
  selectedCount: number;
  totalKelasXIIAktif: number;
  actionLoading: boolean;
  resettingLoading: boolean;
  luluskanModalData: LuluskanModalState;
  onCloseLuluskanModal: () => void;
  onConfirmLuluskanModal: () => void;
  deletingSiswa: Siswa | null;
  setDeletingSiswa: (s: Siswa | null) => void;
  onConfirmDeleteSiswa: () => void;
  bulkDeleting: boolean;
  onConfirmBulkDelete: () => void;
  onCloseBulkDelete: () => void;
  editingSiswa: Siswa | null;
  setEditingSiswa: (s: Siswa | null) => void;
  onUpdateSiswa: (e: React.FormEvent) => void;
  onReRecord: (s: Siswa) => void;
  resettingPasswordSiswa: Siswa | null;
  setResettingPasswordSiswa: (s: Siswa | null) => void;
  onResetPasswordConfirm: () => void;
  resettingFaceSiswa: Siswa | null;
  setResettingFaceSiswa: (s: Siswa | null) => void;
  onResetFaceConfirm: (thenReRecord?: boolean) => void;
  resettingSignatureSiswa: Siswa | null;
  setResettingSignatureSiswa: (s: Siswa | null) => void;
  onResetSignatureConfirm: () => void;
  resetting2faSiswa: Siswa | null;
  setResetting2faSiswa: (s: Siswa | null) => void;
  onReset2faConfirm: () => void;
  reRecordingSiswa: Siswa | null;
  showCancelReRecordModal: boolean;
  onCloseCancelReRecordModal: () => void;
  onConfirmCancelReRecordAndLeave: () => void;
  twinPrompt: TwinPromptState | null;
  onCloseTwinPrompt: () => void;
  onConfirmTwinRegistration: () => void;
  isImportModalOpen: boolean;
  onCloseImportModal: () => void;
  onImportSuccess: () => void;
  isKenaikanModalOpen: boolean;
  onCloseKenaikanModal: () => void;
  onKenaikanSuccess: (msg: string) => void;
  medicalExemptionSiswa: Siswa | null;
  onCloseMedicalExemption: () => void;
  onMedicalExemptionSuccess: (msg: string) => void;
  isKelolaKelasOpen: boolean;
  onCloseKelolaKelas: () => void;
  onKelasUpdated: (msg?: string) => void;
}

export default function RegistrasiModalsCluster({
  siswaList,
  kelasGroupsDropdown,
  selectedCount,
  totalKelasXIIAktif,
  actionLoading,
  resettingLoading,
  luluskanModalData,
  onCloseLuluskanModal,
  onConfirmLuluskanModal,
  deletingSiswa,
  setDeletingSiswa,
  onConfirmDeleteSiswa,
  bulkDeleting,
  onConfirmBulkDelete,
  onCloseBulkDelete,
  editingSiswa,
  setEditingSiswa,
  onUpdateSiswa,
  onReRecord,
  resettingPasswordSiswa,
  setResettingPasswordSiswa,
  onResetPasswordConfirm,
  resettingFaceSiswa,
  setResettingFaceSiswa,
  onResetFaceConfirm,
  resettingSignatureSiswa,
  setResettingSignatureSiswa,
  onResetSignatureConfirm,
  resetting2faSiswa,
  setResetting2faSiswa,
  onReset2faConfirm,
  reRecordingSiswa,
  showCancelReRecordModal,
  onCloseCancelReRecordModal,
  onConfirmCancelReRecordAndLeave,
  twinPrompt,
  onCloseTwinPrompt,
  onConfirmTwinRegistration,
  isImportModalOpen,
  onCloseImportModal,
  onImportSuccess,
  isKenaikanModalOpen,
  onCloseKenaikanModal,
  onKenaikanSuccess,
  medicalExemptionSiswa,
  onCloseMedicalExemption,
  onMedicalExemptionSuccess,
  isKelolaKelasOpen,
  onCloseKelolaKelas,
  onKelasUpdated,
}: RegistrasiModalsClusterProps): React.JSX.Element {
  return (
    <>
      {/* Modal Luluskan Siswa (Tingkat XII / Terpilih / Satuan) */}
      <LuluskanModal
        isOpen={luluskanModalData.isOpen}
        onClose={onCloseLuluskanModal}
        onConfirm={onConfirmLuluskanModal}
        type={luluskanModalData.type}
        targetSiswa={luluskanModalData.targetSiswa}
        selectedCount={selectedCount}
        totalKelasXII={totalKelasXIIAktif}
        loading={actionLoading}
      />

      {/* Modal Hapus Siswa (Single & Bulk) */}
      <DeleteSiswaModal
        deletingSiswa={deletingSiswa}
        setDeletingSiswa={setDeletingSiswa}
        confirmDeleteSiswa={onConfirmDeleteSiswa}
        isBulk={bulkDeleting}
        selectedCount={selectedCount}
        confirmBulkDelete={onConfirmBulkDelete}
        onCloseBulk={onCloseBulkDelete}
        loading={actionLoading}
      />

      {/* Modal Edit Siswa */}
      <EditSiswaModal
        editingSiswa={editingSiswa}
        setEditingSiswa={setEditingSiswa}
        handleUpdateSiswa={onUpdateSiswa}
        groups={kelasGroupsDropdown}
        siswaList={siswaList}
        onReRecord={onReRecord}
      />

      {/* Modal Konfirmasi Reset Password, Wajah, TTD, dan 2FA Siswa */}
      <ResetSiswaModals
        resettingPasswordSiswa={resettingPasswordSiswa}
        setResettingPasswordSiswa={setResettingPasswordSiswa}
        handleResetPasswordConfirm={onResetPasswordConfirm}
        resettingFaceSiswa={resettingFaceSiswa}
        setResettingFaceSiswa={setResettingFaceSiswa}
        handleResetFaceConfirm={onResetFaceConfirm}
        resettingSignatureSiswa={resettingSignatureSiswa}
        setResettingSignatureSiswa={setResettingSignatureSiswa}
        handleResetSignatureConfirm={onResetSignatureConfirm}
        resetting2faSiswa={resetting2faSiswa}
        setResetting2faSiswa={setResetting2faSiswa}
        handleReset2faConfirm={onReset2faConfirm}
        loading={resettingLoading}
      />

      {/* Modal Konfirmasi Batal Rekam Ulang Wajah */}
      <ConfirmSheet
        isOpen={showCancelReRecordModal}
        onClose={onCloseCancelReRecordModal}
        onConfirm={onConfirmCancelReRecordAndLeave}
        title="Batalkan Rekam Ulang Wajah?"
        confirmLabel="Batalkan & Keluar"
        cancelLabel="Lanjutkan Rekam"
        danger={true}
      >
        <p className="text-slate-700 text-sm leading-relaxed">
          Anda sedang dalam proses merekam ulang wajah untuk siswa{" "}
          <strong className="text-slate-900 font-semibold">
            {reRecordingSiswa?.nama}
          </strong>{" "}
          ({reRecordingSiswa?.kelas}). Apakah Anda ingin tetap melanjutkan rekam
          foto wajah, atau batalkan tanpa mengubah foto wajah siswa?
        </p>
      </ConfirmSheet>

      {/* Konfirmasi saudara kembar saat wajah mirip siswa lain */}
      <ConfirmSheet
        isOpen={twinPrompt !== null}
        onClose={onCloseTwinPrompt}
        onConfirm={onConfirmTwinRegistration}
        title="Wajah mirip siswa lain"
        confirmLabel="Ya, daftarkan sebagai kembar"
        cancelLabel="Batal"
      >
        <div className="space-y-3 text-sm leading-relaxed text-slate-700">
          <p>
            Wajah pada foto sangat mirip dengan{" "}
            <strong className="font-semibold text-slate-900">
              {twinPrompt?.conflict.nama}
            </strong>{" "}
            (NIS {twinPrompt?.conflict.nis}, {twinPrompt?.conflict.kelas}),
            kemiripan {Math.round((twinPrompt?.conflict.similarity ?? 0) * 100)}
            %.
          </p>
          <p>
            Jika keduanya saudara kembar, tautkan sebagai kembar. Saat presensi
            di kiosk, siswa kembar akan diminta memasukkan 3 digit terakhir NIS.
            Bila bukan kembar, batalkan lalu periksa apakah foto yang diambil
            benar milik siswa ini.
          </p>
        </div>
      </ConfirmSheet>

      {/* Modal Import Data Siswa Dapodik */}
      <ModalImportDapodik
        isOpen={isImportModalOpen}
        onClose={onCloseImportModal}
        onSuccess={onImportSuccess}
        existingSiswaList={siswaList}
      />

      {/* Modal Kenaikan Kelas Massal */}
      <KenaikanKelasModal
        isOpen={isKenaikanModalOpen}
        onClose={onCloseKenaikanModal}
        onSuccess={onKenaikanSuccess}
        siswaList={siswaList}
      />

      {/* Modal Dispensasi Medis Biometrik Wajah */}
      <MedicalExemptionModal
        isOpen={Boolean(medicalExemptionSiswa)}
        targetSiswa={medicalExemptionSiswa}
        onClose={onCloseMedicalExemption}
        onSuccess={onMedicalExemptionSuccess}
      />

      {/* Modal Kelola Daftar Kelas & Jurusan (Tambah / Ubah / Hapus) */}
      <ModalKelolaKelas
        isOpen={isKelolaKelasOpen}
        onClose={onCloseKelolaKelas}
        onUpdated={onKelasUpdated}
      />
    </>
  );
}
