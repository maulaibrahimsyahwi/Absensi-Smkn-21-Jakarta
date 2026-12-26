import React from "react";
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import Button from "../ui/Button";
import { INPUT_CLASS } from "../ui/Field";
import {
  formatDateIndo,
  statusPlacementBadge,
  type PenempatanPklItem,
  type PklDeleteTarget,
} from "./manajemenPklTypes";

export interface TabPenempatanPklProps {
  isAdmin: boolean;
  penempatanStatusFilter: string;
  onPenempatanStatusFilterChange: (status: string) => void;
  penempatanSearch: string;
  onPenempatanSearchChange: (value: string) => void;
  filteredPenempatan: PenempatanPklItem[];
  loadingMaster: boolean;
  selectedPenempatanIds: number[];
  allFilteredPenempatanSelected: boolean;
  bulkProcessing: boolean;
  onToggleSelectPenempatan: (id: number) => void;
  onToggleSelectAllPenempatan: () => void;
  onOpenBulkFinishConfirm: () => void;
  onOpenBulkExtendModal: () => void;
  onOpenImportModal: () => void;
  onOpenCreatePenempatan: () => void;
  onOpenEditPenempatan: (p: PenempatanPklItem) => void;
  onRequestDeletePenempatan: (target: PklDeleteTarget) => void;
}

export default function TabPenempatanPkl({
  isAdmin,
  penempatanStatusFilter,
  onPenempatanStatusFilterChange,
  penempatanSearch,
  onPenempatanSearchChange,
  filteredPenempatan,
  loadingMaster,
  selectedPenempatanIds,
  allFilteredPenempatanSelected,
  bulkProcessing,
  onToggleSelectPenempatan,
  onToggleSelectAllPenempatan,
  onOpenBulkFinishConfirm,
  onOpenBulkExtendModal,
  onOpenImportModal,
  onOpenCreatePenempatan,
  onOpenEditPenempatan,
  onRequestDeletePenempatan,
}: TabPenempatanPklProps): React.JSX.Element {
  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {["Aktif", "Menunggu", "Selesai", "Pindah", "Ditolak", "ALL"].map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onPenempatanStatusFilterChange(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    penempatanStatusFilter === st
                      ? "bg-blue-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {st === "ALL" ? "Semua Status" : st}
                </button>
              ),
            )}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto sm:flex-1 sm:max-w-md justify-end">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={penempatanSearch}
                onChange={(e) => onPenempatanSearchChange(e.target.value)}
                placeholder="Cari siswa, kelas, perusahaan..."
                className={`${INPUT_CLASS} min-h-10 pl-9 text-xs`}
              />
            </div>
            {isAdmin && (
              <Button
                variant="primary"
                size="sm"
                onClick={onOpenCreatePenempatan}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Tempatkan
              </Button>
            )}
          </div>
        </div>

        {/* Bilah Aksi Massal Penempatan (Khusus Admin) */}
        {isAdmin && filteredPenempatan.length > 0 && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={onToggleSelectAllPenempatan}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <span
                className={`w-4 h-4 rounded border flex items-center justify-center ${
                  allFilteredPenempatanSelected
                    ? "bg-blue-600 border-blue-600 text-white"
                    : "border-slate-300 bg-white"
                }`}
              >
                {allFilteredPenempatanSelected && <Check className="w-3 h-3" />}
              </span>
              <span>
                Pilih Semua yang Tampil ({filteredPenempatan.length})
              </span>
            </button>

            {selectedPenempatanIds.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-slate-500">
                  {selectedPenempatanIds.length} terpilih:
                </span>
                <button
                  type="button"
                  disabled={bulkProcessing}
                  onClick={onOpenBulkFinishConfirm}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-2xs transition cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    Tandai Selesai Massal ({selectedPenempatanIds.length})
                  </span>
                </button>
                <button
                  type="button"
                  disabled={bulkProcessing}
                  onClick={onOpenBulkExtendModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  <span>Ubah Tanggal Selesai</span>
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Placement List */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900">
            Daftar Penempatan Siswa Kelas XII
          </h2>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            {filteredPenempatan.length} penempatan
          </span>
        </div>

        {loadingMaster ? (
          <div className="py-12 px-4 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            <span>Memuat data penempatan PKL...</span>
          </div>
        ) : filteredPenempatan.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <p className="text-sm font-bold text-slate-900">
              Belum ada data penempatan PKL
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {isAdmin
                ? "Gunakan tombol Impor Excel untuk memasukkan ratusan siswa sekaligus, atau klik Tempatkan Siswa XII."
                : "Belum ada siswa Kelas XII yang terdaftar pada status penempatan ini."}
            </p>
            {isAdmin && (
              <div className="pt-2 flex items-center justify-center gap-2 flex-wrap">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onOpenImportModal}
                  icon={
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  }
                >
                  Impor Excel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={onOpenCreatePenempatan}
                  icon={<Plus className="w-3.5 h-3.5" />}
                >
                  Tempatkan Siswa XII
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredPenempatan.map((p) => {
              const isChecked = selectedPenempatanIds.includes(p.id);
              return (
                <div
                  key={p.id}
                  className={`p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-colors ${
                    isChecked ? "bg-blue-50/40" : "hover:bg-slate-50/60"
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onToggleSelectPenempatan(p.id)}
                        aria-label={`Pilih ${p.nama_siswa}`}
                        className={`mt-1 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition cursor-pointer ${
                          isChecked
                            ? "bg-blue-600 border-blue-600 text-white"
                            : "border-slate-300 bg-white hover:border-blue-400"
                        }`}
                      >
                        {isChecked && <Check className="w-3.5 h-3.5" />}
                      </button>
                    )}
                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900">
                          {p.nama_siswa}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold">
                          {p.kelas}
                        </span>
                        <span className="text-xs font-mono text-slate-400">
                          {p.nis}
                        </span>
                        {p.status_siswa === "Alumni" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold">
                            <GraduationCap className="w-3 h-3" />
                            Alumni
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-x-3 gap-y-1 flex-wrap text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
                          <Building2 className="w-3.5 h-3.5" />
                          {p.nama_perusahaan}
                          {p.kota_perusahaan ? ` · ${p.kota_perusahaan}` : ""}
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-500 tabular-nums">
                          <Calendar className="w-3.5 h-3.5" />
                          {formatDateIndo(p.tanggal_mulai)} s/d{" "}
                          {formatDateIndo(p.tanggal_selesai)}
                        </span>
                        <span className="text-slate-400 font-semibold">
                          TA {p.tahun_ajaran}
                        </span>
                      </div>

                      {(p.pembimbing_sekolah || p.pembimbing_dudi) && (
                        <p className="text-xs text-slate-500">
                          {p.pembimbing_sekolah
                            ? `Pembimbing Sekolah: ${p.pembimbing_sekolah}`
                            : ""}
                          {p.pembimbing_sekolah && p.pembimbing_dudi
                            ? " · "
                            : ""}
                          {p.pembimbing_dudi
                            ? `Pembimbing DUDI: ${p.pembimbing_dudi}`
                            : ""}
                        </p>
                      )}

                      {p.disetujui_oleh && (
                        <p className="text-[11px] text-slate-400">
                          {p.status === "Ditolak"
                            ? `Ditolak oleh ${p.disetujui_oleh}${p.alasan_penolakan ? `: ${p.alasan_penolakan}` : ""}`
                            : `Disetujui / ditetapkan oleh ${p.disetujui_oleh}`}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pl-8 lg:pl-0">
                    {p.surat_penerimaan && (
                      <a
                        href={p.surat_penerimaan}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition"
                        title="Lihat lampiran surat penerimaan PKL"
                      >
                        <FileText className="w-3 h-3" />
                        <span>Surat</span>
                      </a>
                    )}
                    <span
                      className={`px-2.5 py-1 rounded-xl text-xs font-bold border ${statusPlacementBadge(
                        p.status,
                      )}`}
                    >
                      {p.status}
                    </span>
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenEditPenempatan(p)}
                          className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-blue-600 transition-colors cursor-pointer"
                          title="Edit penempatan"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onRequestDeletePenempatan({
                              kind: "penempatan",
                              id: p.id,
                              label: `${p.nama_siswa} di ${p.nama_perusahaan}`,
                            })
                          }
                          className="p-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer"
                          title="Hapus penempatan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
