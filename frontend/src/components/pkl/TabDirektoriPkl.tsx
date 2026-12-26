import React from "react";
import {
  ChevronDown,
  ChevronUp,
  GraduationCap,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserCheck,
} from "lucide-react";
import CustomDropdown from "../CustomDropdown";
import Button from "../ui/Button";
import { INPUT_CLASS } from "../ui/Field";
import {
  formatDateIndo,
  statusPlacementBadge,
  type FilteredDirektoriItem,
  type PklDeleteTarget,
  type TempatPklItem,
} from "./manajemenPklTypes";

export interface TabDirektoriPklProps {
  isAdmin: boolean;
  dirSearch: string;
  onDirSearchChange: (value: string) => void;
  dirTahunFilter: string;
  onDirTahunFilterChange: (value: string) => void;
  dirJurusanFilter: string;
  onDirJurusanFilterChange: (value: string) => void;
  tahunAjaranOptions: string[];
  jurusanOptions: string[];
  loadingMaster: boolean;
  filteredDirektori: FilteredDirektoriItem[];
  expandedTempatIds: number[];
  onToggleExpandTempat: (id: number) => void;
  onOpenCreateTempat: () => void;
  onOpenEditTempat: (tempat: TempatPklItem) => void;
  onOpenCreatePenempatanForTempat: (tempatId: number) => void;
  onRequestDeleteTempat: (target: PklDeleteTarget) => void;
}

export default function TabDirektoriPkl({
  isAdmin,
  dirSearch,
  onDirSearchChange,
  dirTahunFilter,
  onDirTahunFilterChange,
  dirJurusanFilter,
  onDirJurusanFilterChange,
  tahunAjaranOptions,
  jurusanOptions,
  loadingMaster,
  filteredDirektori,
  expandedTempatIds,
  onToggleExpandTempat,
  onOpenCreateTempat,
  onOpenEditTempat,
  onOpenCreatePenempatanForTempat,
  onRequestDeleteTempat,
}: TabDirektoriPklProps): React.JSX.Element {
  return (
    <div className="space-y-5">
      {/* Info Callout */}
      <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-blue-600 text-white grid place-items-center shrink-0">
          <GraduationCap className="w-5 h-5" />
        </div>
        <div className="min-w-0 space-y-0.5">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900">
            Direktori Referensi Tempat Magang Lintas Angkatan
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Seluruh riwayat penempatan siswa maupun alumni tetap tersimpan di
            setiap mitra DUDI. Gunakan filter jurusan dan tahun ajaran untuk
            melihat riwayat tempat magang kakak kelas sebagai bahan referensi
            penempatan angkatan berikutnya.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={dirSearch}
              onChange={(e) => onDirSearchChange(e.target.value)}
              placeholder="Cari nama perusahaan, bidang usaha, kota, atau nama alumni/siswa..."
              className={`${INPUT_CLASS} min-h-10 pl-9 text-xs`}
            />
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <CustomDropdown
              value={dirTahunFilter}
              onChange={(v) => onDirTahunFilterChange(String(v))}
              options={[
                { value: "ALL", label: "Semua Angkatan / TA" },
                ...tahunAjaranOptions.map((ta) => ({
                  value: ta,
                  label: `TA ${ta}`,
                })),
              ]}
              className="min-w-[180px]"
              size="sm"
            />
            {isAdmin && (
              <Button
                variant="primary"
                size="sm"
                onClick={onOpenCreateTempat}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Tambah Mitra
              </Button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-100">
          <button
            type="button"
            onClick={() => onDirJurusanFilterChange("ALL")}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              dirJurusanFilter === "ALL"
                ? "bg-blue-600 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Semua
          </button>
          {jurusanOptions.map((j) => (
            <button
              key={j}
              type="button"
              onClick={() => onDirJurusanFilterChange(j)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                dirJurusanFilter === j
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {j}
            </button>
          ))}
        </div>
      </section>

      {/* Directory Cards */}
      {loadingMaster ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          <span>Memuat direktori mitra DUDI...</span>
        </div>
      ) : filteredDirektori.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-12 px-4 text-center space-y-2">
          <p className="text-sm font-bold text-slate-900">
            Belum ada mitra DUDI yang sesuai filter
          </p>
          <p className="text-xs text-slate-500">
            Tambahkan instansi / perusahaan mitra PKL untuk membangun bank
            referensi magang sekolah.
          </p>
          {isAdmin && (
            <div className="pt-2">
              <Button
                variant="primary"
                size="sm"
                onClick={onOpenCreateTempat}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Tambah Mitra DUDI
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredDirektori.map((t) => {
            const isExpanded = expandedTempatIds.includes(t.id);
            const jurusanChips = (t.jurusan_terkait || "")
              .split(/[,;/]+/)
              .map((x) => x.trim())
              .filter(Boolean);

            return (
              <article
                key={t.id}
                className={`rounded-2xl border bg-white shadow-xs overflow-hidden transition-colors ${
                  t.is_active
                    ? "border-slate-200"
                    : "border-slate-200 bg-slate-50/50"
                }`}
              >
                <div className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-extrabold text-slate-900">
                          {t.nama_perusahaan}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                            t.is_active
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-slate-100 text-slate-500 border-slate-200"
                          }`}
                        >
                          {t.is_active ? "Mitra Aktif" : "Arsip / Nonaktif"}
                        </span>
                        {jurusanChips.map((j) => (
                          <span
                            key={j}
                            className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100 text-[11px] font-bold"
                          >
                            {j}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center gap-x-3 gap-y-1 flex-wrap text-xs text-slate-600">
                        {t.bidang_usaha && (
                          <span className="font-semibold text-slate-700">
                            {t.bidang_usaha}
                          </span>
                        )}
                        {(t.alamat || t.kota) && (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                            {[t.alamat, t.kota].filter(Boolean).join(", ")}
                          </span>
                        )}
                        {t.kontak_pic && (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Phone className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                            PIC: {t.kontak_pic}
                          </span>
                        )}
                      </div>

                      {t.catatan && (
                        <p className="text-xs text-slate-500 leading-relaxed pt-0.5">
                          {t.catatan}
                        </p>
                      )}
                    </div>

                    {isAdmin && (
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                        {t.is_active && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              onOpenCreatePenempatanForTempat(t.id)
                            }
                            icon={
                              <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                            }
                          >
                            Tempatkan
                          </Button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenEditTempat(t)}
                          className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-blue-600 transition-colors cursor-pointer"
                          title="Edit mitra DUDI"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onRequestDeleteTempat({
                              kind: "tempat",
                              id: t.id,
                              label: t.nama_perusahaan,
                              hasHistory: t.total_riwayat > 0,
                            })
                          }
                          className="p-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer"
                          title={
                            t.total_riwayat > 0
                              ? "Nonaktifkan mitra (arsip riwayat tetap aman)"
                              : "Hapus mitra DUDI"
                          }
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Reference Stats Strip + Expand Button */}
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="font-bold text-slate-800 tabular-nums">
                        {t.filteredRiwayat.length} siswa pernah magang
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-semibold text-emerald-700 tabular-nums">
                        {t.aktif_count} sedang PKL aktif
                      </span>
                      {t.tahun_ajaran_list.length > 0 && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-500">
                            Angkatan: {t.tahun_ajaran_list.join(", ")}
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleExpandTempat(t.id)}
                      className="inline-flex items-center gap-1.5 font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      <span>
                        {isExpanded
                          ? "Sembunyikan riwayat siswa"
                          : "Lihat riwayat siswa & alumni"}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expanded Reference History Table */}
                {isExpanded && (
                  <div className="border-t border-slate-100 bg-slate-50/70 px-4 sm:px-5 py-3.5">
                    {t.filteredRiwayat.length === 0 ? (
                      <p className="text-xs text-slate-500 py-2">
                        Belum ada riwayat penempatan siswa pada mitra ini.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="text-slate-500 border-b border-slate-200/80">
                              <th className="py-2 pr-3 font-bold">
                                Nama Siswa
                              </th>
                              <th className="py-2 px-3 font-bold">
                                Kelas Saat PKL
                              </th>
                              <th className="py-2 px-3 font-bold">
                                Tahun Ajaran
                              </th>
                              <th className="py-2 px-3 font-bold">Periode</th>
                              <th className="py-2 pl-3 font-bold text-right">
                                Status
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/60">
                            {t.filteredRiwayat.map((r) => (
                              <tr key={r.penempatan_id}>
                                <td className="py-2.5 pr-3">
                                  <p className="font-bold text-slate-900">
                                    {r.nama_siswa}
                                    {r.status_siswa === "Alumni" && (
                                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[10px] font-bold">
                                        Alumni
                                      </span>
                                    )}
                                  </p>
                                  <p className="font-mono text-[11px] text-slate-400">
                                    NIS {r.nis}
                                  </p>
                                </td>
                                <td className="py-2.5 px-3 font-semibold text-slate-700">
                                  {r.kelas}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums text-slate-600">
                                  {r.tahun_ajaran}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums text-slate-600 whitespace-nowrap">
                                  {formatDateIndo(r.tanggal_mulai)} –{" "}
                                  {formatDateIndo(r.tanggal_selesai)}
                                </td>
                                <td className="py-2.5 pl-3 text-right">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-lg text-[11px] font-bold border ${statusPlacementBadge(
                                      r.status,
                                    )}`}
                                  >
                                    {r.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
