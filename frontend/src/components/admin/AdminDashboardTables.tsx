import React from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  ChevronRight,
  ChevronDown,
  Info,
} from "lucide-react";
import {
  BarChartDuotoneIcon,
  LiveFeedDuotoneIcon,
  EmptyQueueIllustration,
} from "../ui/ThemeIcons";

export interface PerTingkatItem {
  tingkat: string;
  kode: string;
  rombel: number;
  total: number;
  tepat: number;
  telat: number;
  izin: number;
  alpa: number;
  belum: number;
}

export interface RecentPresensiItem {
  id: number | string;
  nama: string;
  kelas: string;
  waktu?: string;
  status: string;
  foto_profil?: string | null;
}

export interface AdminDashboardTablesProps {
  loading: boolean;
  perTingkat: PerTingkatItem[];
  totalRombel: number;
  semesterLabel: string;
  onOpenJadwal: () => void;
  filteredFeed: RecentPresensiItem[];
  feedFilter: "semua" | "terlambat";
  onChangeFeedFilter: (next: "semua" | "terlambat") => void;
  pelanggaranBulanIni: number;
}

const AVATAR_TONES = [
  "bg-blue-100 text-blue-700",
  "bg-emerald-100 text-emerald-700",
  "bg-violet-100 text-violet-700",
  "bg-amber-100 text-amber-700",
  "bg-sky-100 text-sky-700",
  "bg-rose-100 text-rose-700",
];

function getAvatarTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_TONES.length;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function getInitials(name: string): string {
  const parts = (name || "S").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

function getStatusBadge(status: string): {
  dot: string;
  pill: string;
  label: string;
} {
  const s = status || "Hadir";
  if (s.includes("Terlambat")) {
    return {
      dot: "bg-amber-500",
      pill: "bg-amber-50 text-amber-700 border-amber-200/70",
      label: s,
    };
  }
  if (s.includes("Sakit") || s.includes("Izin")) {
    return {
      dot: "bg-blue-500",
      pill: "bg-blue-50 text-blue-700 border-blue-200/70",
      label: s,
    };
  }
  if (s.includes("Alpa")) {
    return {
      dot: "bg-rose-500",
      pill: "bg-rose-50 text-rose-700 border-rose-200/70",
      label: s,
    };
  }
  return {
    dot: "bg-emerald-500",
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
    label: s === "Tepat Waktu" ? "Hadir" : s,
  };
}

export default function AdminDashboardTables({
  loading,
  perTingkat,
  totalRombel,
  semesterLabel,
  onOpenJadwal,
  filteredFeed,
  feedFilter,
  onChangeFeedFilter,
  pelanggaranBulanIni,
}: AdminDashboardTablesProps): React.JSX.Element {
  return (
    <div className="flex-1 flex flex-col gap-4 min-w-0">
      {/* 1. Sebaran Kehadiran per Tingkat */}
      <section className="rounded-[22px] border border-white/95 bg-white shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BarChartDuotoneIcon className="w-[22px] h-[22px] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-[15px] sm:text-base font-extrabold text-[#172554] leading-tight truncate">
                Sebaran Kehadiran per Tingkat
              </h2>
              {totalRombel > 0 && (
                <p className="text-[11px] font-medium text-slate-500 tabular-nums mt-0.5">
                  {totalRombel} rombel aktif terdaftar
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenJadwal}
            title="Ubah jadwal & semester aktif"
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-[#EEF5FF] hover:bg-[#DCEAFE] text-xs font-bold text-[#2563EB] transition-colors cursor-pointer"
          >
            <span>Semester {semesterLabel}</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>

        {perTingkat.length === 0 ? (
          <div className="py-9 px-5 text-center text-xs text-slate-500">
            {loading
              ? "Memuat sebaran tingkat kelas..."
              : "Belum ada data siswa aktif yang dikelompokkan per tingkat."}
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards */}
            <div className="sm:hidden divide-y divide-slate-100">
              {perTingkat.map((g) => {
                const hadirCount = g.tepat + g.telat;
                const pct =
                  g.total > 0
                    ? Math.round((hadirCount / g.total) * 1000) / 10
                    : 0;
                return (
                  <div key={g.kode} className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-sm font-bold text-slate-900">
                          {g.tingkat}
                        </span>
                        <span className="text-xs text-slate-500 ml-1.5">
                          · {g.rombel} kelas ({g.total} siswa)
                        </span>
                      </div>
                      <span className="text-xs font-extrabold tabular-nums text-[#2563EB]">
                        {pct.toLocaleString("id-ID", {
                          maximumFractionDigits: 1,
                        })}
                        %
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#E8F0FE] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#3B82F6] transition-all duration-300"
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-4 text-xs tabular-nums pt-0.5">
                      <div>
                        <span className="text-slate-500 block text-[11px]">
                          Tepat
                        </span>
                        <strong className="text-slate-900">{g.tepat}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[11px]">
                          Telat
                        </span>
                        <strong className="text-amber-600">{g.telat}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[11px]">
                          Izin/Sakit
                        </span>
                        <strong className="text-slate-700">{g.izin}</strong>
                      </div>
                      <div className="text-right">
                        <span className="text-slate-500 block text-[11px]">
                          Belum
                        </span>
                        <strong
                          className={
                            g.belum > 0 ? "text-rose-600" : "text-slate-900"
                          }
                        >
                          {g.belum}
                        </strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop & Tablet Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-slate-100 bg-[#F4F7FC] text-[12px] font-semibold text-slate-500">
                    <th className="py-2.5 px-5">Tingkat</th>
                    <th className="py-2.5 px-4">Persentase Kehadiran</th>
                    <th className="py-2.5 px-3 text-right">Tepat Waktu</th>
                    <th className="py-2.5 px-3 text-right">Terlambat</th>
                    <th className="py-2.5 px-3 text-right">Izin/Sakit</th>
                    <th className="py-2.5 px-5 text-right">Belum Hadir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {perTingkat.map((g) => {
                    const hadirCount = g.tepat + g.telat;
                    const pct =
                      g.total > 0
                        ? Math.round((hadirCount / g.total) * 1000) / 10
                        : 0;
                    return (
                      <tr
                        key={g.kode}
                        className="hover:bg-[#F8FBFF] transition-colors duration-150"
                      >
                        <td className="py-3 px-5">
                          <span className="font-bold text-slate-900">
                            {g.tingkat}
                          </span>
                          <span className="block text-[11px] text-slate-400 font-medium">
                            {g.rombel} kelas · {g.total} siswa
                          </span>
                        </td>
                        <td className="py-3 px-4 min-w-[200px]">
                          <div className="flex items-center gap-3">
                            <span className="w-11 text-xs font-bold text-slate-800 shrink-0">
                              {pct.toLocaleString("id-ID", {
                                minimumFractionDigits: pct % 1 === 0 ? 0 : 1,
                                maximumFractionDigits: 1,
                              })}
                              %
                            </span>
                            <div className="flex-1 h-2.5 rounded-full bg-[#E8F0FE] overflow-hidden max-w-[170px]">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#3B82F6] transition-all duration-300"
                                style={{ width: `${Math.min(100, pct)}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-slate-900">
                          {g.tepat}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-amber-600">
                          {g.telat}
                        </td>
                        <td className="py-3 px-3 text-right font-medium text-slate-600">
                          {g.izin}
                        </td>
                        <td
                          className={`py-3 px-5 text-right font-bold ${
                            g.belum > 0 ? "text-rose-600" : "text-slate-700"
                          }`}
                        >
                          {g.belum}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* 2. Aliran Presensi Langsung */}
      <section className="flex-1 flex flex-col rounded-[22px] border border-white/95 bg-white shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100/80 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <LiveFeedDuotoneIcon className="w-[22px] h-[22px] shrink-0" />
            <h2 className="text-[15px] sm:text-base font-extrabold text-[#172554] truncate">
              Aliran Presensi Langsung
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex rounded-full bg-[#EEF5FF] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => onChangeFeedFilter("semua")}
                className={`px-3 py-1 rounded-full font-bold transition-all duration-150 cursor-pointer ${
                  feedFilter === "semua"
                    ? "bg-[#2563EB] text-white shadow-xs"
                    : "text-[#172554]/70 hover:text-[#172554]"
                }`}
              >
                Semua
              </button>
              <button
                type="button"
                onClick={() => onChangeFeedFilter("terlambat")}
                className={`px-3 py-1 rounded-full font-bold transition-all duration-150 cursor-pointer ${
                  feedFilter === "terlambat"
                    ? "bg-[#2563EB] text-white shadow-xs"
                    : "text-[#172554]/70 hover:text-[#172554]"
                }`}
              >
                Terlambat
              </button>
            </div>

            <Link
              to="/dashboard?tab=riwayat_harian"
              title="Buka riwayat presensi lengkap"
              className="grid h-8 w-8 place-items-center rounded-full bg-[#EEF5FF] text-[#2563EB] hover:bg-[#DCEAFE] transition-colors"
            >
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {filteredFeed.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center px-5 py-9 text-center space-y-2.5">
            <EmptyQueueIllustration className="w-16 h-16 select-none pointer-events-none" />
            <p className="text-sm font-bold text-[#172554]">
              {feedFilter === "terlambat"
                ? "Tidak ada siswa terlambat hari ini"
                : "Belum ada presensi hari ini"}
            </p>
            <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
              Scan wajah kehadiran siswa hari ini akan tampil di sini.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-x-auto max-h-[340px] overflow-y-auto no-scrollbar">
            <table className="w-full text-left text-[13px]">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-slate-100 bg-[#F4F7FC] text-[12px] font-semibold text-slate-500">
                  <th className="py-2.5 px-5 w-24">Waktu</th>
                  <th className="py-2.5 px-3">Siswa</th>
                  <th className="py-2.5 px-3 hidden sm:table-cell">Kelas</th>
                  <th className="py-2.5 px-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredFeed.map((item) => {
                  const jam = item.waktu
                    ? item.waktu.split(" ")[1] || item.waktu
                    : "-";
                  const badge = getStatusBadge(item.status);
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-[#F8FBFF] transition-colors duration-150"
                    >
                      <td className="py-2.5 px-5 font-mono text-xs tabular-nums text-slate-500">
                        {jam}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-7 h-7 rounded-full grid place-items-center text-[11px] font-bold shrink-0 overflow-hidden ${getAvatarTone(
                              item.nama || "S",
                            )}`}
                          >
                            {item.foto_profil ? (
                              <img
                                src={item.foto_profil}
                                alt={item.nama}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              getInitials(item.nama)
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate">
                              {item.nama}
                            </p>
                            <p className="text-[11px] text-slate-500 sm:hidden truncate">
                              {item.kelas}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 font-medium hidden sm:table-cell whitespace-nowrap">
                        {item.kelas}
                      </td>
                      <td className="py-2.5 px-5 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.pill}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${badge.dot}`}
                            aria-hidden="true"
                          />
                          {badge.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer Info Row */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-500 tabular-nums">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              {filteredFeed.length} catatan presensi terbaru ·{" "}
              {pelanggaranBulanIni} pelanggaran bulan ini
            </span>
          </span>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1 font-bold text-[#2563EB] hover:text-[#1D4ED8] hover:underline transition-colors"
          >
            <span>Lihat detail</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
