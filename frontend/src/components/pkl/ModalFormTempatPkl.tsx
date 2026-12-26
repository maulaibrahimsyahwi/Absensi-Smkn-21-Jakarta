import React from "react";
import Button from "../ui/Button";
import Field, { INPUT_CLASS } from "../ui/Field";
import Sheet, { SheetBody, SheetFooter, SheetHeader } from "../ui/Sheet";
import type { TempatFormState, TempatPklItem } from "./manajemenPklTypes";

export interface ModalFormTempatPklProps {
  isOpen: boolean;
  onClose: () => void;
  editingTempat: TempatPklItem | null;
  tempatForm: TempatFormState;
  onChangeTempatForm: React.Dispatch<React.SetStateAction<TempatFormState>>;
  jurusanOptions: string[];
  selectedJurusanTokens: string[];
  onToggleJurusanChip: (code: string) => void;
  savingTempat: boolean;
  onSaveTempat: () => void;
}

export default function ModalFormTempatPkl({
  isOpen,
  onClose,
  editingTempat,
  tempatForm,
  onChangeTempatForm,
  jurusanOptions,
  selectedJurusanTokens,
  onToggleJurusanChip,
  savingTempat,
  onSaveTempat,
}: ModalFormTempatPklProps): React.JSX.Element {
  return (
    <Sheet isOpen={isOpen} onClose={onClose} size="lg">
      <SheetHeader
        title={
          editingTempat
            ? "Edit Mitra DUDI / Tempat PKL"
            : "Tambah Mitra DUDI Baru"
        }
        subtitle="Data perusahaan tersimpan permanen di direktori referensi magang SMKN 21 Jakarta."
        onClose={onClose}
      />
      <SheetBody className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field label="Nama Perusahaan / Instansi" required>
            <input
              type="text"
              value={tempatForm.nama_perusahaan}
              onChange={(e) =>
                onChangeTempatForm((prev) => ({
                  ...prev,
                  nama_perusahaan: e.target.value,
                }))
              }
              placeholder="Contoh: PT Telkom Indonesia / Bank DKI"
              className={INPUT_CLASS}
            />
          </Field>
          <Field label="Bidang Usaha">
            <input
              type="text"
              value={tempatForm.bidang_usaha}
              onChange={(e) =>
                onChangeTempatForm((prev) => ({
                  ...prev,
                  bidang_usaha: e.target.value,
                }))
              }
              placeholder="Contoh: Teknologi Informasi, Perbankan, Retail"
              className={INPUT_CLASS}
            />
          </Field>
        </div>

        <Field
          label="Jurusan Terkait (Referensi Penempatan)"
          hint="Pilih cepat atau ketik kode jurusan dipisahkan koma (misal: PPLG, AKL)."
        >
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {jurusanOptions.map((code) => {
                const active = selectedJurusanTokens.includes(code);
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onToggleJurusanChip(code)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {code}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={tempatForm.jurusan_terkait}
              onChange={(e) =>
                onChangeTempatForm((prev) => ({
                  ...prev,
                  jurusan_terkait: e.target.value,
                }))
              }
              placeholder="PPLG, AKL, MPLB, BR"
              className={INPUT_CLASS}
            />
          </div>
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field label="Kota / Wilayah">
            <input
              type="text"
              value={tempatForm.kota}
              onChange={(e) =>
                onChangeTempatForm((prev) => ({
                  ...prev,
                  kota: e.target.value,
                }))
              }
              placeholder="Contoh: Jakarta Utara / Jakarta Pusat"
              className={INPUT_CLASS}
            />
          </Field>
          <Field label="Kontak PIC / HRD">
            <input
              type="text"
              value={tempatForm.kontak_pic}
              onChange={(e) =>
                onChangeTempatForm((prev) => ({
                  ...prev,
                  kontak_pic: e.target.value,
                }))
              }
              placeholder="Nama PIC & No. Telepon / WA"
              className={INPUT_CLASS}
            />
          </Field>
        </div>

        <Field
          label="Alamat Lengkap"
          hint={`${tempatForm.alamat.length}/250 karakter`}
        >
          <textarea
            rows={2}
            maxLength={250}
            value={tempatForm.alamat}
            onChange={(e) =>
              onChangeTempatForm((prev) => ({
                ...prev,
                alamat: e.target.value,
              }))
            }
            placeholder="Alamat jalan, gedung, kecamatan..."
            className={`${INPUT_CLASS} py-2.5 resize-none`}
          />
        </Field>

        <Field
          label="Catatan Referensi (Kuota, Syarat, Ulasan)"
          hint={`${tempatForm.catatan.length}/300 karakter`}
        >
          <textarea
            rows={2}
            maxLength={300}
            value={tempatForm.catatan}
            onChange={(e) =>
              onChangeTempatForm((prev) => ({
                ...prev,
                catatan: e.target.value,
              }))
            }
            placeholder="Contoh: Menerima 4 siswa PPLG/gelombang, dresscode kemeja rapi..."
            className={`${INPUT_CLASS} py-2.5 resize-none`}
          />
        </Field>

        {editingTempat && (
          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={tempatForm.is_active}
              onChange={(e) =>
                onChangeTempatForm((prev) => ({
                  ...prev,
                  is_active: e.target.checked,
                }))
              }
              className="w-4 h-4 rounded accent-blue-600"
            />
            <span className="text-xs font-semibold text-slate-700">
              Mitra aktif menerima penempatan siswa PKL baru
            </span>
          </label>
        )}
      </SheetBody>
      <SheetFooter>
        <Button variant="outline" onClick={onClose} disabled={savingTempat}>
          Batal
        </Button>
        <Button
          variant="primary"
          onClick={onSaveTempat}
          loading={savingTempat}
        >
          {editingTempat ? "Simpan Perubahan" : "Simpan Mitra DUDI"}
        </Button>
      </SheetFooter>
    </Sheet>
  );
}
