import React from "react";
import { Calendar, ExternalLink } from "lucide-react";
import CustomDatePicker from "../CustomDatePicker";
import Button from "../ui/Button";
import ConfirmSheet from "../ui/ConfirmSheet";
import Field, { INPUT_CLASS } from "../ui/Field";
import Sheet, { SheetBody, SheetFooter, SheetHeader } from "../ui/Sheet";
import {
  formatDateIndo,
  type LogbookPklItem,
  type PklDeleteTarget,
} from "./manajemenPklTypes";

export interface ModalLogbookDanAksiPklProps {
  catatanTarget: LogbookPklItem | null;
  catatanDraft: string;
  onCatatanDraftChange: (value: string) => void;
  savingCatatan: boolean;
  onCloseCatatan: () => void;
  onSaveCatatan: () => void;

  lightboxLog: LogbookPklItem | null;
  onCloseLightbox: () => void;

  deleteTarget: PklDeleteTarget | null;
  deleting: boolean;
  onCloseDelete: () => void;
  onConfirmDelete: () => void;

  selectedPenempatanCount: number;
  isBulkFinishConfirmOpen: boolean;
  onCloseBulkFinishConfirm: () => void;
  onConfirmBulkFinish: () => void;

  isBulkExtendModalOpen: boolean;
  onCloseBulkExtendModal: () => void;
  bulkExtendDate: string;
  onBulkExtendDateChange: (value: string) => void;
  onConfirmBulkExtend: () => void;
  bulkProcessing: boolean;
}

export default function ModalLogbookDanAksiPkl({
  catatanTarget,
  catatanDraft,
  onCatatanDraftChange,
  savingCatatan,
  onCloseCatatan,
  onSaveCatatan,
  lightboxLog,
  onCloseLightbox,
  deleteTarget,
  deleting,
  onCloseDelete,
  onConfirmDelete,
  selectedPenempatanCount,
  isBulkFinishConfirmOpen,
  onCloseBulkFinishConfirm,
  onConfirmBulkFinish,
  isBulkExtendModalOpen,
  onCloseBulkExtendModal,
  bulkExtendDate,
  onBulkExtendDateChange,
  onConfirmBulkExtend,
  bulkProcessing,
}: ModalLogbookDanAksiPklProps): React.JSX.Element {
  return (
    <>
      {/* MODAL 1: CATATAN PEMBIMBING / GURU PIKET */}
      <Sheet isOpen={Boolean(catatanTarget)} onClose={onCloseCatatan} size="md">
        <SheetHeader
          title="Catatan Guru / Pembimbing PKL"
          subtitle={
            catatanTarget
              ? `${catatanTarget.nama_siswa} (${catatanTarget.kelas}) · ${formatDateIndo(
                  catatanTarget.tanggal,
                )}`
              : ""
          }
          onClose={onCloseCatatan}
        />
        <SheetBody className="space-y-4">
          {catatanTarget && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
              <p className="font-bold text-slate-700">
                {catatanTarget.nama_perusahaan} · {catatanTarget.jam_absen} WIB
              </p>
              <p className="text-slate-600 line-clamp-4 whitespace-pre-line">
                {catatanTarget.kegiatan}
              </p>
            </div>
          )}
          <Field
            label="Catatan / Tanggapan Pembimbing atau Guru Piket"
            hint={`Kosongkan untuk menghapus catatan sebelumnya · ${catatanDraft.length}/500 karakter`}
          >
            <textarea
              rows={4}
              maxLength={500}
              value={catatanDraft}
              onChange={(e) => onCatatanDraftChange(e.target.value)}
              placeholder="Contoh: Kegiatan sudah sesuai kompetensi, pertahankan kedisiplinan jam hadir..."
              className={`${INPUT_CLASS} py-2.5 resize-none`}
            />
          </Field>
        </SheetBody>
        <SheetFooter>
          <Button
            variant="outline"
            onClick={onCloseCatatan}
            disabled={savingCatatan}
          >
            Batal
          </Button>
          <Button
            variant="primary"
            onClick={onSaveCatatan}
            loading={savingCatatan}
          >
            Simpan Catatan
          </Button>
        </SheetFooter>
      </Sheet>

      {/* MODAL 2: LIGHTBOX FOTO DOKUMENTASI KEGIATAN */}
      <Sheet isOpen={Boolean(lightboxLog)} onClose={onCloseLightbox} size="lg">
        <SheetHeader
          title={
            lightboxLog
              ? `Dokumentasi PKL · ${lightboxLog.nama_siswa}`
              : "Foto Kegiatan"
          }
          subtitle={
            lightboxLog
              ? `${lightboxLog.kelas} · ${lightboxLog.nama_perusahaan} · ${formatDateIndo(
                  lightboxLog.tanggal,
                )} (${lightboxLog.jam_absen} WIB)`
              : ""
          }
          onClose={onCloseLightbox}
        />
        <SheetBody className="space-y-3">
          {lightboxLog?.foto_kegiatan && (
            <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center">
              <img
                src={lightboxLog.foto_kegiatan}
                alt={`Dokumentasi PKL ${lightboxLog.nama_siswa}`}
                className="max-h-[65dvh] w-auto object-contain"
              />
            </div>
          )}
          {lightboxLog && (
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs text-slate-700 whitespace-pre-line">
              {lightboxLog.kegiatan}
            </div>
          )}
        </SheetBody>
        <SheetFooter>
          {lightboxLog?.foto_kegiatan && (
            <a
              href={lightboxLog.foto_kegiatan}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 min-h-11 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-bold text-slate-700"
            >
              <ExternalLink className="w-4 h-4" />
              Buka Penuh
            </a>
          )}
          <Button variant="primary" onClick={onCloseLightbox}>
            Tutup
          </Button>
        </SheetFooter>
      </Sheet>

      {/* MODAL 5: KONFIRMASI HAPUS / NONAKTIFKAN */}
      <ConfirmSheet
        isOpen={Boolean(deleteTarget)}
        onClose={onCloseDelete}
        onConfirm={onConfirmDelete}
        loading={deleting}
        title={
          deleteTarget?.kind === "tempat" && deleteTarget.hasHistory
            ? "Nonaktifkan Mitra DUDI?"
            : "Hapus Data PKL?"
        }
        subtitle={deleteTarget?.label}
        confirmLabel={
          deleteTarget?.kind === "tempat" && deleteTarget.hasHistory
            ? "Ya, Nonaktifkan"
            : "Ya, Hapus"
        }
        danger
      >
        {deleteTarget?.kind === "tempat" && deleteTarget.hasHistory ? (
          <p>
            Mitra <strong>{deleteTarget.label}</strong> sudah memiliki riwayat
            penempatan siswa/alumni. Sistem akan menonaktifkannya (bukan
            menghapus permanen) agar direktori referensi magang angkatan
            sebelumnya tetap tersimpan utuh.
          </p>
        ) : (
          <p>
            Anda yakin ingin menghapus <strong>{deleteTarget?.label}</strong>?{" "}
            {deleteTarget?.kind === "penempatan" &&
              "Seluruh logbook harian yang terkait dengan penempatan ini juga akan ikut dihapus."}
          </p>
        )}
      </ConfirmSheet>

      {/* MODAL 7: KONFIRMASI SELESAIKAN MASSAL */}
      <ConfirmSheet
        isOpen={isBulkFinishConfirmOpen}
        onClose={onCloseBulkFinishConfirm}
        onConfirm={onConfirmBulkFinish}
        loading={bulkProcessing}
        danger={false}
        title="Tandai Penempatan PKL Selesai?"
        subtitle={`${selectedPenempatanCount} penempatan terpilih`}
        confirmLabel={`Ya, Tandai Selesai (${selectedPenempatanCount})`}
      >
        <p>
          Sebanyak <strong>{selectedPenempatanCount} siswa</strong> akan diubah
          status PKL-nya menjadi <strong>Selesai</strong>. Seluruh riwayat
          tempat magang &amp; logbook tetap tersimpan sebagai arsip referensi
          angkatan berikutnya.
        </p>
      </ConfirmSheet>

      {/* MODAL 8: UBAH TANGGAL SELESAI MASSAL */}
      <Sheet
        isOpen={isBulkExtendModalOpen}
        onClose={() => {
          if (!bulkProcessing) onCloseBulkExtendModal();
        }}
        size="sm"
      >
        <SheetHeader
          title="Ubah Tanggal Selesai Massal"
          subtitle={`Berlaku untuk ${selectedPenempatanCount} penempatan terpilih`}
          icon={<Calendar className="w-5 h-5 text-blue-600" />}
          onClose={() => {
            if (!bulkProcessing) onCloseBulkExtendModal();
          }}
        />
        <SheetBody className="space-y-3">
          <Field label="Tanggal Selesai Baru" required>
            <CustomDatePicker
              value={bulkExtendDate}
              onChange={onBulkExtendDateChange}
            />
          </Field>
          <p className="text-xs text-slate-500">
            Seluruh penempatan terpilih akan diperbarui tanggal selesainya
            secara serentak (penempatan dengan tanggal mulai lebih lambat akan
            dilewati otomatis).
          </p>
        </SheetBody>
        <SheetFooter>
          <Button
            variant="outline"
            disabled={bulkProcessing}
            onClick={onCloseBulkExtendModal}
          >
            Batal
          </Button>
          <Button
            variant="primary"
            loading={bulkProcessing}
            onClick={onConfirmBulkExtend}
          >
            Simpan Perubahan ({selectedPenempatanCount})
          </Button>
        </SheetFooter>
      </Sheet>
    </>
  );
}
