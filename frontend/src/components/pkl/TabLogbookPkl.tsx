import React from "react";
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  MapPin,
  MessageSquare,
  Search,
} from "lucide-react";
import CustomDatePicker from "../CustomDatePicker";
import CustomDropdown from "../CustomDropdown";
import {
  AlpaRoseDuotoneIcon,
  CalendarCheckDuotoneIcon,
  ClockAmberDuotoneIcon,
  ReportDocDuotoneIcon,
  UsersDuotoneIcon,
} from "../ui/ThemeIcons";
import {
  formatDateIndo,
  type BelumAbsenItem,
  type LogbookPklItem,
  type LogbookSummary,
  type TempatPklItem,
} from "./manajemenPklTypes";

export interface TabLogbookPklProps {
  tanggalFilter: string;
  onTanggalFilterChange: (value: string) => void;
  showAllDates: boolean;
  onToggleShowAllDates: () => void;
  logbookKelasFilter: string;
  onLogbookKelasFilterChange: (value: string) => void;
  logbookTempatFilter: string;
  onLogbookTempatFilterChange: (value: string) => void;
  logbookSearch: string;
  onLogbookSearchChange: (value: string) => void;
  kelasXiiOptions: string[];
  tempatList: TempatPklItem[];
  logbookList: LogbookPklItem[];
  belumAbsenList: BelumAbsenItem[];
  logbookSummary: LogbookSummary;
  aktifPenempatanCount: number;
  loadingLogbook: boolean;
  showBelumList: boolean;
  onToggleShowBelumList: () => void;
  onOpenCatatanModal: (log: LogbookPklItem) => void;
  onOpenLightbox: (log: LogbookPklItem) => void;
}

export default function TabLogbookPkl({
  tanggalFilter,
  onTanggalFilterChange,
  showAllDates,
  onToggleShowAllDates,
  logbookKelasFilter,
  onLogbookKelasFilterChange,
  logbookTempatFilter,
  onLogbookTempatFilterChange,
  logbookSearch,
  onLogbookSearchChange,
  kelasXiiOptions,
  tempatList,
  logbookList,
  belumAbsenList,
  logbookSummary,
  aktifPenempatanCount,
  loadingLogbook,
  showBelumList,
  onToggleShowBelumList,
  onOpenCatatanModal,
  onOpenLightbox,
}: TabLogbookPklProps): React.JSX.Element {
  return (
    <div className="space-y-5">
      {/* KPI Strip (5 Ubin Pastel Tanpa Border Selaras Portal Siswa) */}
      <section className="rounded-[22px] border border-white/95 bg-white shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] p-4 sm:p-5">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-2xl bg-[#EEF5FF] p-3.5">
            <div className="flex items-center gap-2 min-w-0">
              <UsersDuotoneIcon className="w-[18px] h-[18px] shrink-0" />
              <p className="text-xs font-semibold text-[#172554]/80 truncate">
                Siswa PKL Aktif
              </p>
            </div>
            <p className="mt-2.5 text-[26px] font-extrabold tabular-nums text-[#172554] leading-none">
              {showAllDates
                ? aktifPenempatanCount
                : logbookSummary.total_aktif_pkl}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">Periode berjalan</p>
          </div>
          <div className="rounded-2xl bg-[#EDF5FF] p-3.5">
            <div className="flex items-center gap-2 min-w-0">
              <ReportDocDuotoneIcon className="w-[18px] h-[18px] shrink-0" />
              <p className="text-xs font-semibold text-[#172554]/80 truncate">
                Sudah Isi Logbook
              </p>
            </div>
            <p className="mt-2.5 text-[26px] font-extrabold tabular-nums text-[#2563EB] leading-none">
              {logbookSummary.sudah_isi}
            </p>
            <p className="text-[11px] text-slate-500 mt-1 truncate">
              {showAllDates ? "Total catatan" : formatDateIndo(tanggalFilter)}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FFEFF2] p-3.5">
            <div className="flex items-center gap-2 min-w-0">
              <AlpaRoseDuotoneIcon className="w-[18px] h-[18px] shrink-0" />
              <p className="text-xs font-semibold text-[#172554]/80 truncate">
                Belum Absen
              </p>
            </div>
            <p
              className={`mt-2.5 text-[26px] font-extrabold tabular-nums leading-none ${
                !showAllDates && logbookSummary.belum_isi > 0
                  ? "text-[#F43F5E]"
                  : "text-[#172554]"
              }`}
            >
              {showAllDates ? "–" : logbookSummary.belum_isi}
            </p>
            <p className="text-[11px] text-slate-500 mt-1 truncate">
              {showAllDates ? "Pilih tanggal spesifik" : "Belum scan & logbook"}
            </p>
          </div>
          <div className="rounded-2xl bg-[#E9FBF2] p-3.5">
            <div className="flex items-center gap-2 min-w-0">
              <CalendarCheckDuotoneIcon className="w-[18px] h-[18px] shrink-0" />
              <p className="text-xs font-semibold text-[#172554]/80 truncate">
                Tepat Waktu (≤15:00)
              </p>
            </div>
            <p className="mt-2.5 text-[26px] font-extrabold tabular-nums text-emerald-700 leading-none">
              {logbookSummary.tepat_waktu}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Batas aman 15:00 WIB
            </p>
          </div>
          <div className="rounded-2xl bg-[#FFF7E8] p-3.5 col-span-2 sm:col-span-1">
            <div className="flex items-center gap-2 min-w-0">
              <ClockAmberDuotoneIcon className="w-[18px] h-[18px] shrink-0" />
              <p className="text-xs font-semibold text-[#172554]/80 truncate">
                Terlambat (&gt;15:00)
              </p>
            </div>
            <p
              className={`mt-2.5 text-[26px] font-extrabold tabular-nums leading-none ${
                logbookSummary.terlambat > 0
                  ? "text-amber-700"
                  : "text-[#172554]"
              }`}
            >
              {logbookSummary.terlambat}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Melewati 15:00 WIB
            </p>
          </div>
        </div>
      </section>

      {/* Filter Toolbar */}
      <section className="rounded-[22px] border border-white/95 bg-white shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] p-4 sm:p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-3 space-y-1">
            <p className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Tanggal Pantauan
            </p>
            <div className="flex items-center gap-1.5">
              <div className="flex-1 min-w-0">
                <CustomDatePicker
                  size="sm"
                  value={tanggalFilter}
                  onChange={onTanggalFilterChange}
                  disabled={showAllDates}
                  placeholder="Pilih tanggal..."
                  className="w-full"
                />
              </div>
              <button
                type="button"
                onClick={onToggleShowAllDates}
                className={`px-3 h-9 rounded-xl border text-xs font-bold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  showAllDates
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                Semua
              </button>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-1">
            <p className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Kelas XII
            </p>
            <CustomDropdown
              value={logbookKelasFilter}
              onChange={(v) => onLogbookKelasFilterChange(String(v))}
              options={[
                { value: "ALL", label: "Semua Kelas" },
                ...kelasXiiOptions.map((k) => ({ value: k, label: k })),
              ]}
              className="w-full"
              size="sm"
            />
          </div>

          <div className="lg:col-span-3 space-y-1">
            <p className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Mitra DUDI / Perusahaan
            </p>
            <CustomDropdown
              value={logbookTempatFilter}
              onChange={(v) => onLogbookTempatFilterChange(String(v))}
              options={[
                { value: "ALL", label: "Semua Perusahaan" },
                ...tempatList.map((t) => ({
                  value: String(t.id),
                  label: t.nama_perusahaan,
                  sublabel: t.kota || undefined,
                })),
              ]}
              className="w-full"
              size="sm"
            />
          </div>

          <div className="lg:col-span-4 space-y-1">
            <label
              htmlFor="logbook-pkl-search"
              className="block text-[11px] font-bold uppercase tracking-wider text-slate-500"
            >
              Cari Siswa / Isi Kegiatan
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="logbook-pkl-search"
                type="text"
                value={logbookSearch}
                onChange={(e) => onLogbookSearchChange(e.target.value)}
                placeholder="Nama, NIS, perusahaan, kegiatan..."
                className="w-full h-9 rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 focus:outline-hidden transition-all"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Alert Card: Siswa PKL Aktif Belum Absen & Logbook */}
      {!showAllDates && belumAbsenList.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/60 shadow-xs overflow-hidden">
          <button
            type="button"
            onClick={onToggleShowBelumList}
            className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-amber-50 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <p className="text-xs sm:text-sm font-bold text-amber-900 truncate">
                {belumAbsenList.length} siswa PKL aktif belum absen &amp;
                mengisi logbook pada {formatDateIndo(tanggalFilter)}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 shrink-0">
              <span>{showBelumList ? "Sembunyikan" : "Lihat daftar"}</span>
              {showBelumList ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>
          {showBelumList && (
            <div className="px-4 sm:px-5 pb-4 pt-1 border-t border-amber-200/70 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {belumAbsenList.map((b) => (
                <div
                  key={b.siswa_id}
                  className="rounded-xl border border-amber-200/80 bg-white px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">
                      {b.nama_siswa}
                    </p>
                    <p className="text-slate-500 truncate">
                      {b.kelas} · {b.nama_perusahaan}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">
                    {b.nis}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Logbook List */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/60">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900">
            Daftar Logbook &amp; Presensi Wajah PKL
          </h2>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            {logbookList.length} catatan
          </span>
        </div>

        {loadingLogbook ? (
          <div className="py-12 px-4 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            <span>Memuat logbook PKL...</span>
          </div>
        ) : logbookList.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-1.5">
            <p className="text-sm font-bold text-slate-900">
              Belum ada catatan logbook PKL
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {showAllDates
                ? "Belum ada siswa Kelas XII yang mengirimkan presensi dan logbook PKL sesuai filter."
                : `Belum ada siswa PKL yang mengirim presensi & logbook pada ${formatDateIndo(tanggalFilter)}.`}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {logbookList.map((lg) => {
              const isLate = (lg.status_kehadiran || "").includes("Terlambat");
              return (
                <article
                  key={lg.id}
                  className="p-4 sm:p-5 hover:bg-slate-50/50 transition-colors space-y-3"
                >
                  {/* Top Row: Identity, Status & Maps */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-extrabold text-slate-900">
                          {lg.nama_siswa}
                        </h3>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold">
                          {lg.kelas}
                        </span>
                        <span className="text-xs font-mono text-slate-400">
                          NIS {lg.nis}
                        </span>
                      </div>
                      <div className="flex items-center gap-x-3 gap-y-1 flex-wrap text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
                          <Building2 className="w-3.5 h-3.5 shrink-0" />
                          {lg.nama_perusahaan}
                          {lg.kota_perusahaan
                            ? ` (${lg.kota_perusahaan})`
                            : ""}
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-500 tabular-nums">
                          <Calendar className="w-3.5 h-3.5 shrink-0" />
                          {formatDateIndo(lg.tanggal)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-500 tabular-nums font-mono">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          {lg.jam_absen} WIB
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border ${
                          isLate
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }`}
                      >
                        {isLate ? (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        {lg.status_kehadiran}
                      </span>
                      {lg.maps_url && (
                        <a
                          href={lg.maps_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-colors"
                          title={
                            lg.accuracy
                              ? `Akurasi GPS ±${Math.round(lg.accuracy)} meter`
                              : "Buka koordinat di Google Maps"
                          }
                        >
                          <MapPin className="w-3.5 h-3.5 text-rose-500" />
                          <span>Peta GPS</span>
                          <ExternalLink className="w-3 h-3 text-slate-400" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Content Body: Kegiatan + Optional Foto */}
                  <div className="flex flex-col sm:flex-row gap-3.5">
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                          Uraian Kegiatan Harian
                        </p>
                        <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                          {lg.kegiatan}
                        </p>
                      </div>

                      {lg.kendala && (
                        <div className="rounded-xl bg-amber-50/70 border border-amber-200/70 px-3 py-2 text-xs text-amber-900">
                          <span className="font-bold">
                            Kendala / Catatan Siswa:{" "}
                          </span>
                          <span>{lg.kendala}</span>
                        </div>
                      )}

                      {lg.catatan_pembimbing && (
                        <div className="rounded-xl bg-blue-50/70 border border-blue-200/70 px-3 py-2 text-xs text-blue-900">
                          <span className="font-bold">
                            Catatan Guru / Pembimbing:{" "}
                          </span>
                          <span>{lg.catatan_pembimbing}</span>
                        </div>
                      )}
                    </div>

                    {lg.foto_kegiatan && (
                      <button
                        type="button"
                        onClick={() => onOpenLightbox(lg)}
                        className="group relative w-full sm:w-36 h-36 sm:h-28 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 cursor-pointer"
                        title="Klik untuk memperbesar foto dokumentasi kegiatan"
                      >
                        <img
                          src={lg.foto_kegiatan}
                          alt={`Dokumentasi PKL ${lg.nama_siswa}`}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          loading="lazy"
                        />
                        <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-lg bg-slate-900/70 text-white text-[10px] font-semibold inline-flex items-center gap-1">
                          <ImageIcon className="w-3 h-3" />
                          Foto
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Footer Action: Catatan Pembimbing (Admin & Piket) */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {lg.latitude !== null && lg.longitude !== null
                        ? `Koordinat: ${lg.latitude.toFixed(5)}, ${lg.longitude.toFixed(5)}${
                            lg.accuracy ? ` (±${Math.round(lg.accuracy)}m)` : ""
                          }`
                        : "Koordinat GPS tidak tersedia"}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenCatatanModal(lg)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-colors cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                      <span>
                        {lg.catatan_pembimbing
                          ? "Ubah Catatan"
                          : "Beri Catatan"}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
