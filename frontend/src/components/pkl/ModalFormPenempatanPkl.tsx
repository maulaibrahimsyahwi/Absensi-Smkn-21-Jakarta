import React from "react";
import { Check, Search } from "lucide-react";
import type { Siswa } from "../../types/auth";
import CustomDatePicker from "../CustomDatePicker";
import CustomDropdown from "../CustomDropdown";
import Button from "../ui/Button";
import Field, { INPUT_CLASS } from "../ui/Field";
import Sheet, { SheetBody, SheetFooter, SheetHeader } from "../ui/Sheet";
import type {
  PenempatanFormState,
  PenempatanPklItem,
  TempatPklItem,
} from "./manajemenPklTypes";

export interface ModalFormPenempatanPklProps {
  isOpen: boolean;
  onClose: () => void;
  editingPenempatan: PenempatanPklItem | null;
  penempatanForm: PenempatanFormState;
  onChangePenempatanForm: React.Dispatch<
    React.SetStateAction<PenempatanFormState>
  >;
  tempatList: TempatPklItem[];
  kelasXiiOptions: string[];
  selectedSiswaIds: number[];
  pickerSearch: string;
  onPickerSearchChange: (value: string) => void;
  pickerKelas: string;
  onPickerKelasChange: (value: string) => void;
  filteredPickerSiswa: Siswa[];
  activePlacementBySiswa: Map<number, string>;
  onToggleSelectSiswa: (id: number) => void;
  onToggleSelectAllFilteredSiswa: () => void;
  savingPenempatan: boolean;
  onSavePenempatan: () => void;
}

export default function ModalFormPenempatanPkl({
  isOpen,
  onClose,
  editingPenempatan,
  penempatanForm,
  onChangePenempatanForm,
  tempatList,
  kelasXiiOptions,
  selectedSiswaIds,
  pickerSearch,
  onPickerSearchChange,
  pickerKelas,
  onPickerKelasChange,
  filteredPickerSiswa,
  activePlacementBySiswa,
  onToggleSelectSiswa,
  onToggleSelectAllFilteredSiswa,
  savingPenempatan,
  onSavePenempatan,
}: ModalFormPenempatanPklProps): React.JSX.Element {
  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      tall={!editingPenempatan}
    >
      <SheetHeader
        title={
          editingPenempatan
            ? `Edit Penempatan · ${editingPenempatan.nama_siswa}`
            : "Tempatkan Siswa Kelas XII ke Mitra PKL"
        }
        subtitle={
          editingPenempatan
            ? `${editingPenempatan.kelas} · TA ${editingPenempatan.tahun_ajaran}`
            : "Pilih mitra DUDI, rentang tanggal PKL, lalu centang satu atau beberapa siswa Kelas XII."
        }
        onClose={onClose}
      />
      <SheetBody className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field label="Perusahaan / Mitra PKL" required>
            <CustomDropdown
              value={penempatanForm.tempat_pkl_id}
              onChange={(v) =>
                onChangePenempatanForm((prev) => ({
                  ...prev,
                  tempat_pkl_id: String(v),
                }))
              }
              placeholder="Pilih Mitra DUDI..."
              options={tempatList.map((t) => ({
                value: String(t.id),
                label: `${t.nama_perusahaan}${!t.is_active ? " [Nonaktif]" : ""}`,
                sublabel: t.kota || t.bidang_usaha || undefined,
              }))}
              className="w-full"
              size="md"
            />
          </Field>

          {editingPenempatan ? (
            <Field label="Status Penempatan" required>
              <CustomDropdown
                value={penempatanForm.status}
                onChange={(v) =>
                  onChangePenempatanForm((prev) => ({
                    ...prev,
                    status: String(v),
                  }))
                }
                options={[
                  { value: "Aktif", label: "Aktif" },
                  { value: "Selesai", label: "Selesai" },
                  { value: "Pindah", label: "Pindah" },
                  { value: "Dibatalkan", label: "Dibatalkan" },
                ]}
                className="w-full"
                size="md"
              />
            </Field>
          ) : (
            <Field label="Tahun Ajaran">
              <input
                type="text"
                value={penempatanForm.tahun_ajaran}
                onChange={(e) =>
                  onChangePenempatanForm((prev) => ({
                    ...prev,
                    tahun_ajaran: e.target.value,
                  }))
                }
                placeholder="2026/2027"
                className={INPUT_CLASS}
              />
            </Field>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field label="Tanggal Mulai PKL" required>
            <CustomDatePicker
              value={penempatanForm.tanggal_mulai}
              onChange={(v) =>
                onChangePenempatanForm((prev) => ({
                  ...prev,
                  tanggal_mulai: v,
                }))
              }
              placeholder="Pilih tanggal mulai..."
              className="w-full"
            />
          </Field>
          <Field label="Tanggal Selesai PKL" required>
            <CustomDatePicker
              value={penempatanForm.tanggal_selesai}
              onChange={(v) =>
                onChangePenempatanForm((prev) => ({
                  ...prev,
                  tanggal_selesai: v,
                }))
              }
              placeholder="Pilih tanggal selesai..."
              className="w-full"
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field label="Guru Pembimbing Sekolah">
            <input
              type="text"
              value={penempatanForm.pembimbing_sekolah}
              onChange={(e) =>
                onChangePenempatanForm((prev) => ({
                  ...prev,
                  pembimbing_sekolah: e.target.value,
                }))
              }
              placeholder="Nama guru pembimbing (opsional)"
              className={INPUT_CLASS}
            />
          </Field>
          <Field label="Pembimbing Lapangan (DUDI)">
            <input
              type="text"
              value={penempatanForm.pembimbing_dudi}
              onChange={(e) =>
                onChangePenempatanForm((prev) => ({
                  ...prev,
                  pembimbing_dudi: e.target.value,
                }))
              }
              placeholder="Nama mentor perusahaan (opsional)"
              className={INPUT_CLASS}
            />
          </Field>
        </div>

        {/* Multi-select Kelas XII Picker (Create Mode Only) */}
        {!editingPenempatan && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Pilih Siswa Kelas XII ({selectedSiswaIds.length} dipilih)
                </p>
                <p className="text-[11px] text-slate-500">
                  Hanya menampilkan siswa aktif tingkat XII. Jika siswa sudah
                  memiliki PKL aktif, status lama otomatis berubah menjadi
                  Pindah.
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleSelectAllFilteredSiswa}
                className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
              >
                Pilih / Batal Semua Terfilter
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-7 relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={(e) => onPickerSearchChange(e.target.value)}
                  placeholder="Cari nama / NIS siswa XII..."
                  className={`${INPUT_CLASS} min-h-9 pl-8 text-xs`}
                />
              </div>
              <div className="sm:col-span-5">
                <CustomDropdown
                  value={pickerKelas}
                  onChange={(v) => onPickerKelasChange(String(v))}
                  options={[
                    { value: "ALL", label: "Semua Kelas XII" },
                    ...kelasXiiOptions.map((k) => ({ value: k, label: k })),
                  ]}
                  className="w-full"
                  size="sm"
                />
              </div>
            </div>

            <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
              {filteredPickerSiswa.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Tidak ada siswa aktif Kelas XII yang cocok.
                </p>
              ) : (
                filteredPickerSiswa.map((s) => {
                  const checked = selectedSiswaIds.includes(s.id);
                  const existingCompany = activePlacementBySiswa.get(s.id);
                  return (
                    <label
                      key={s.id}
                      className={`px-3 py-2.5 flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors ${
                        checked ? "bg-blue-50/70" : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-4 h-4 rounded-md border grid place-items-center shrink-0 transition-colors ${
                            checked
                              ? "bg-blue-600 border-blue-600 text-white"
                              : "bg-white border-slate-300"
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggleSelectSiswa(s.id)}
                          className="sr-only"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">
                            {s.nama}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {s.kelas} · NIS {s.nis}
                            {existingCompany
                              ? ` · Aktif di ${existingCompany}`
                              : ""}
                          </p>
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        )}

        <Field
          label="Catatan Penempatan (Opsional)"
          hint={`${penempatanForm.catatan.length}/250 karakter`}
        >
          <textarea
            rows={2}
            maxLength={250}
            value={penempatanForm.catatan}
            onChange={(e) =>
              onChangePenempatanForm((prev) => ({
                ...prev,
                catatan: e.target.value,
              }))
            }
            placeholder="Catatan tambahan (misal: Gelombang 1, divisi IT Support)..."
            className={`${INPUT_CLASS} py-2.5 resize-none`}
          />
        </Field>
      </SheetBody>
      <SheetFooter>
        <Button variant="outline" onClick={onClose} disabled={savingPenempatan}>
          Batal
        </Button>
        <Button
          variant="primary"
          onClick={onSavePenempatan}
          loading={savingPenempatan}
        >
          {editingPenempatan
            ? "Simpan Perubahan"
            : `Simpan Penempatan (${selectedSiswaIds.length})`}
        </Button>
      </SheetFooter>
    </Sheet>
  );
}
