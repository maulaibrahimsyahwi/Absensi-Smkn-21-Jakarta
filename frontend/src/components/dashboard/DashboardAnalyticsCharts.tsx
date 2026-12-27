import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import {
  BarChartDuotoneIcon,
  UsersDuotoneIcon,
  BookOpenDuotoneIcon,
} from "../ui/ThemeIcons";
import type { DashboardStats } from "./DashboardKpiCards";
import type { RekapSiswaItem } from "./tabs/RekapSiswaTab";
import type { PresensiHarianItem } from "./tabs/PresensiHarianTab";

interface DashboardAnalyticsChartsProps {
  stats?: DashboardStats;
  siswaList?: RekapSiswaItem[];
  riwayatHarian?: PresensiHarianItem[];
  periodeLabel?: string;
  isPiket?: boolean;
  loading?: boolean;
}

const MONTH_SHORT_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

function extractDateKey(waktu?: string): string | null {
  if (!waktu) return null;
  const isoMatch = waktu.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const dmyMatch = waktu.match(/(\d{2})[/-](\d{2})[/-](\d{4})/);
  if (dmyMatch) return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
  return null;
}

function formatDateShort(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const day = Number.parseInt(parts[2], 10);
  const mon = Number.parseInt(parts[1], 10) - 1;
  return `${day} ${MONTH_SHORT_ID[mon] || parts[1]}`;
}

function extractTingkat(kelas: string): string {
  const m = kelas.trim().match(/^(XII|XI|X)\b/i);
  return m ? m[1].toUpperCase() : "Lainnya";
}

const CLASSES_PER_PAGE = 4;

export default function DashboardAnalyticsCharts({
  stats = {},
  siswaList = [],
  riwayatHarian = [],
  periodeLabel = "",
  isPiket = false,
  loading = false,
}: DashboardAnalyticsChartsProps): React.JSX.Element {
  const [isExpanded, setIsExpanded] = useState(true);
  const [chartMode, setChartMode] = useState<"tren" | "kelas">("tren");
  const [tingkatFilter, setTingkatFilter] = useState<string>("ALL");
  const [classPage, setClassPage] = useState<number>(1);
  const [hoveredSegment, setHoveredSegment] = useState<string | null>(null);
  const [hoveredBarDate, setHoveredBarDate] = useState<string | null>(null);

  const totalSiswa = Number(stats.total_siswa || 0);
  const totalPerpus = Number(stats.total_perpus || 0);
  const tepat = Number(stats.total_tepat_waktu || 0);
  const telat = Number(stats.total_terlambat || 0);
  const sakit = Number(stats.total_sakit || 0);
  const izin = Number(stats.total_izin || 0);
  const totalTercatat = tepat + telat + sakit + izin;
  const totalHadir = tepat + telat;
  const ketepatanPct =
    totalHadir > 0 ? Math.round((tepat / totalHadir) * 100) : 0;

  // Segmen Donut Komposisi Kehadiran
  const segments = useMemo(() => {
    const raw = [
      {
        key: "tepat",
        label: "Tepat Waktu",
        value: tepat,
        color: "#10B981",
        softBg: "bg-[#E9FBF2]",
        textCls: "text-emerald-700",
      },
      {
        key: "telat",
        label: "Terlambat",
        value: telat,
        color: "#F59E0B",
        softBg: "bg-[#FFF7E8]",
        textCls: "text-amber-700",
      },
      {
        key: "sakit",
        label: "Sakit",
        value: sakit,
        color: "#3B82F6",
        softBg: "bg-[#EEF5FF]",
        textCls: "text-[#2563EB]",
      },
      {
        key: "izin",
        label: "Izin",
        value: izin,
        color: "#8B5CF6",
        softBg: "bg-[#F3EEFF]",
        textCls: "text-violet-700",
      },
    ];
    const r = 46;
    const circumference = 2 * Math.PI * r;
    let offset = 0;
    return raw.map((item) => {
      const pct = totalTercatat > 0 ? (item.value / totalTercatat) * 100 : 0;
      const dashLen =
        totalTercatat > 0 ? (item.value / totalTercatat) * circumference : 0;
      const startOffset = offset;
      offset += dashLen;
      return {
        ...item,
        pct,
        dashLen,
        startOffset,
        circumference,
      };
    });
  }, [tepat, telat, sakit, izin, totalTercatat]);

  const activeSegment = hoveredSegment
    ? segments.find((s) => s.key === hoveredSegment) || null
    : null;

  // Agregasi Tren Harian dari riwayatHarian (hingga 12 tanggal aktif terakhir)
  const dailyTrend = useMemo(() => {
    const map = new Map<
      string,
      {
        date: string;
        tepat: number;
        telat: number;
        lain: number;
        total: number;
      }
    >();
    for (const row of riwayatHarian) {
      const key = extractDateKey(row.waktu);
      if (!key) continue;
      let bucket = map.get(key);
      if (!bucket) {
        bucket = { date: key, tepat: 0, telat: 0, lain: 0, total: 0 };
        map.set(key, bucket);
      }
      const st = (row.status || "").toLowerCase();
      if (st.includes("terlambat")) {
        bucket.telat += 1;
      } else if (st.includes("sakit") || st.includes("izin")) {
        bucket.lain += 1;
      } else {
        bucket.tepat += 1;
      }
      bucket.total += 1;
    }
    const sorted = Array.from(map.values()).sort((a, b) =>
      a.date.localeCompare(b.date),
    );
    return sorted.slice(-12);
  }, [riwayatHarian]);

  const maxDailyTotal = useMemo(
    () => Math.max(1, ...dailyTrend.map((d) => d.total)),
    [dailyTrend],
  );

  // Agregasi Per Kelas dari siswaList
  const classBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        kelas: string;
        tingkat: string;
        siswaCount: number;
        tepat: number;
        telat: number;
        sakitIzin: number;
        total: number;
        ketepatanPct: number;
      }
    >();
    for (const s of siswaList) {
      const k = s.kelas || "Tanpa Kelas";
      let bucket = map.get(k);
      if (!bucket) {
        bucket = {
          kelas: k,
          tingkat: extractTingkat(k),
          siswaCount: 0,
          tepat: 0,
          telat: 0,
          sakitIzin: 0,
          total: 0,
          ketepatanPct: 0,
        };
        map.set(k, bucket);
      }
      bucket.siswaCount += 1;
      bucket.tepat += Number(s.tepat_waktu || 0);
      bucket.telat += Number(s.terlambat || 0);
      bucket.sakitIzin += Number(s.sakit || 0) + Number(s.izin || 0);
    }
    return Array.from(map.values())
      .map((b) => {
        const hadir = b.tepat + b.telat;
        const total = hadir + b.sakitIzin;
        return {
          ...b,
          total,
          ketepatanPct: hadir > 0 ? Math.round((b.tepat / hadir) * 100) : 0,
        };
      })
      .sort((a, b) => a.kelas.localeCompare(b.kelas));
  }, [siswaList]);

  const availableTingkat = useMemo(() => {
    const order = ["X", "XI", "XII"];
    const present = new Set(classBreakdown.map((c) => c.tingkat));
    return order.filter((t) => present.has(t));
  }, [classBreakdown]);

  const visibleClasses = useMemo(() => {
    if (tingkatFilter === "ALL") return classBreakdown;
    return classBreakdown.filter((c) => c.tingkat === tingkatFilter);
  }, [classBreakdown, tingkatFilter]);

  const totalClassPages = Math.max(
    1,
    Math.ceil(visibleClasses.length / CLASSES_PER_PAGE),
  );
  const safeClassPage = Math.min(classPage, totalClassPages);
  const paginatedClasses = useMemo(() => {
    const start = (safeClassPage - 1) * CLASSES_PER_PAGE;
    return visibleClasses.slice(start, start + CLASSES_PER_PAGE);
  }, [visibleClasses, safeClassPage]);

  const handleSelectTingkat = (nextTingkat: string) => {
    setTingkatFilter(nextTingkat);
    setClassPage(1);
  };

  const activeBar =
    dailyTrend.find((d) => d.date === hoveredBarDate) ||
    dailyTrend[dailyTrend.length - 1] ||
    null;

  return (
    <section
      aria-label="Visualisasi data kehadiran"
      className="rounded-[22px] border border-white/95 bg-white shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden"
    >
      {/* Header Terpadu + Ringkasan Total Siswa & Kunjungan Perpus + Tombol Perkecil (Arrow Down) */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5 ${
          isExpanded ? "border-b border-slate-100/80" : ""
        }`}
      >
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer focus:outline-none"
        >
          <BarChartDuotoneIcon className="w-5 h-5 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-[15px] font-extrabold tracking-tight text-[#172554] group-hover:text-[#2563EB] transition-colors truncate">
              Visualisasi Kehadiran
            </h2>
            {periodeLabel && (
              <p className="text-[11px] font-medium text-slate-500 truncate">
                Periode {periodeLabel}
              </p>
            )}
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {!isExpanded && totalTercatat > 0 && (
            <div className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#E9FBF2] px-3 py-1.5 text-xs font-bold text-emerald-700 tabular-nums">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span>{ketepatanPct}% Tepat Waktu</span>
            </div>
          )}

          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF5FF] px-3 py-1.5 text-xs font-bold text-[#172554] tabular-nums">
            <UsersDuotoneIcon className="w-4 h-4 shrink-0" />
            <span className="text-[#172554]/70 font-semibold">Siswa</span>
            <span className="text-[#2563EB]">
              {loading ? "–" : totalSiswa.toLocaleString("id-ID")}
            </span>
          </div>

          {!isPiket && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F3EEFF] px-3 py-1.5 text-xs font-bold text-[#172554] tabular-nums">
              <BookOpenDuotoneIcon className="w-4 h-4 shrink-0" />
              <span className="text-[#172554]/70 font-semibold">Perpus</span>
              <span className="text-violet-700">
                {loading ? "–" : totalPerpus.toLocaleString("id-ID")}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-expanded={isExpanded}
            aria-label={
              isExpanded
                ? "Perkecil visualisasi kehadiran"
                : "Tampilkan visualisasi kehadiran"
            }
            title={
              isExpanded
                ? "Perkecil visualisasi kehadiran"
                : "Tampilkan visualisasi kehadiran"
            }
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE7FB] bg-[#F5F9FF] text-[#172554] hover:bg-[#EAF2FF] hover:text-[#2563EB] transition-colors cursor-pointer shrink-0"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${
                isExpanded ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>
      </div>

      {isExpanded && (
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-100/90">
        {/* KIRI (5/12): Donut Komposisi Kehadiran + 4 Kartu Statistik Pastel */}
        <div className="lg:col-span-5 p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Komposisi Kehadiran
            </p>
            <span className="text-[11px] font-bold tabular-nums text-[#2563EB] bg-[#EEF5FF] px-2.5 py-0.5 rounded-full">
              {totalTercatat.toLocaleString("id-ID")} catatan
            </span>
          </div>

          <div className="flex-1 flex flex-col sm:flex-row items-center gap-5">
            {/* SVG Donut Ring */}
            <div className="relative h-32 w-32 shrink-0 flex items-center justify-center">
              <svg
                viewBox="0 0 120 120"
                className="h-full w-full -rotate-90"
                role="img"
                aria-label={`Komposisi kehadiran: ${ketepatanPct}% tepat waktu`}
              >
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke="#EEF4FC"
                  strokeWidth="14"
                />
                {totalTercatat > 0 &&
                  segments.map((seg) =>
                    seg.value > 0 ? (
                      <circle
                        key={seg.key}
                        cx="60"
                        cy="60"
                        r="46"
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={hoveredSegment === seg.key ? 16 : 14}
                        strokeDasharray={`${seg.dashLen} ${seg.circumference - seg.dashLen}`}
                        strokeDashoffset={-seg.startOffset}
                        onMouseEnter={() => setHoveredSegment(seg.key)}
                        onMouseLeave={() => setHoveredSegment(null)}
                        className="transition-all duration-200 cursor-pointer"
                      />
                    ) : null,
                  )}
              </svg>

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                <span className="text-xl font-extrabold tabular-nums text-[#172554] leading-none">
                  {loading
                    ? "–"
                    : activeSegment
                      ? `${Math.round(activeSegment.pct)}%`
                      : `${ketepatanPct}%`}
                </span>
                <span className="mt-1 text-[10px] font-bold text-slate-500 leading-tight truncate max-w-[82px]">
                  {activeSegment ? activeSegment.label : "Tepat Waktu"}
                </span>
              </div>
            </div>

            {/* 4 Kartu Statistik Pastel Interaktif */}
            <div className="grid grid-cols-2 gap-2.5 flex-1 w-full">
              {segments.map((seg) => {
                const isActive = hoveredSegment === seg.key;
                return (
                  <button
                    key={seg.key}
                    type="button"
                    onMouseEnter={() => setHoveredSegment(seg.key)}
                    onMouseLeave={() => setHoveredSegment(null)}
                    className={`rounded-2xl px-3.5 py-2.5 text-left transition-all cursor-default ${seg.softBg} ${
                      isActive
                        ? "ring-2 ring-[#2563EB]/25 -translate-y-0.5"
                        : ""
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="text-[11px] font-bold text-[#172554]/80 truncate">
                        {seg.label}
                      </span>
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-1">
                      <span className="text-lg font-extrabold tabular-nums text-[#172554]">
                        {loading ? "–" : seg.value.toLocaleString("id-ID")}
                      </span>
                      <span
                        className={`text-[10px] font-bold tabular-nums ${seg.textCls}`}
                      >
                        {Math.round(seg.pct)}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* KANAN (7/12): Tren Harian / Perbandingan Per Kelas */}
        <div className="lg:col-span-7 p-4 sm:p-5 flex flex-col gap-3.5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                {chartMode === "tren"
                  ? "Tren Kehadiran Harian"
                  : "Perbandingan Per Kelas"}
              </p>
              {chartMode === "tren" && activeBar && (
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#F5F9FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#172554] tabular-nums">
                  <span>{formatDateShort(activeBar.date)}:</span>
                  <strong className="text-emerald-600">
                    {activeBar.tepat} tepat
                  </strong>
                  <span className="text-slate-300">·</span>
                  <strong className="text-amber-600">
                    {activeBar.telat} telat
                  </strong>
                </span>
              )}
            </div>

            <div className="inline-flex rounded-full bg-[#EAF2FF]/80 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setChartMode("tren")}
                className={`px-3 py-1 rounded-full font-bold transition-all cursor-pointer ${
                  chartMode === "tren"
                    ? "bg-[#2563EB] text-white shadow-xs"
                    : "text-[#172554]/70 hover:text-[#172554]"
                }`}
              >
                Tren Harian
              </button>
              <button
                type="button"
                onClick={() => setChartMode("kelas")}
                className={`px-3 py-1 rounded-full font-bold transition-all cursor-pointer ${
                  chartMode === "kelas"
                    ? "bg-[#2563EB] text-white shadow-xs"
                    : "text-[#172554]/70 hover:text-[#172554]"
                }`}
              >
                Per Kelas
              </button>
            </div>
          </div>

          {chartMode === "tren" ? (
            dailyTrend.length === 0 ? (
              <div className="flex-1 min-h-[156px] flex flex-col items-center justify-center rounded-2xl bg-[#F6F9FF] px-4 py-6 text-center">
                <p className="text-xs font-bold text-[#172554]">
                  Belum ada tren presensi pada periode ini
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Grafik batang otomatis terisi saat catatan presensi harian
                  tersedia.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {/* Info ringkas mobile untuk bar terpilih */}
                {activeBar && (
                  <div className="sm:hidden flex items-center justify-between rounded-xl bg-[#F5F9FF] px-3 py-1.5 text-[11px] tabular-nums">
                    <span className="font-bold text-[#172554]">
                      {formatDateShort(activeBar.date)}
                    </span>
                    <span className="text-slate-600">
                      <strong className="text-emerald-600">
                        {activeBar.tepat}
                      </strong>{" "}
                      tepat ·{" "}
                      <strong className="text-amber-600">
                        {activeBar.telat}
                      </strong>{" "}
                      telat
                    </span>
                  </div>
                )}

                {/* Grafik Batang Vertikal Bertumpuk */}
                <div className="relative h-[156px] rounded-2xl bg-[#F6F9FF]/80 px-3 pt-4 pb-2 flex items-end justify-between gap-1.5 sm:gap-2.5 overflow-x-auto">
                  {dailyTrend.map((d) => {
                    const totalPct = Math.max(
                      8,
                      Math.round((d.total / maxDailyTotal) * 100),
                    );
                    const tepatH =
                      d.total > 0 ? Math.round((d.tepat / d.total) * 100) : 0;
                    const telatH =
                      d.total > 0 ? Math.round((d.telat / d.total) * 100) : 0;
                    const lainH = Math.max(0, 100 - tepatH - telatH);
                    const isSelected = activeBar?.date === d.date;

                    return (
                      <button
                        key={d.date}
                        type="button"
                        onMouseEnter={() => setHoveredBarDate(d.date)}
                        onFocus={() => setHoveredBarDate(d.date)}
                        onClick={() => setHoveredBarDate(d.date)}
                        title={`${formatDateShort(d.date)}: ${d.tepat} tepat waktu, ${d.telat} terlambat, ${d.lain} sakit/izin`}
                        className="group flex-1 min-w-[26px] max-w-[44px] h-full flex flex-col items-center justify-end gap-1.5 cursor-pointer focus:outline-none"
                      >
                        <span
                          className={`text-[10px] font-extrabold tabular-nums transition-opacity ${
                            isSelected
                              ? "text-[#172554] opacity-100"
                              : "text-slate-400 opacity-75 group-hover:opacity-100"
                          }`}
                        >
                          {d.total}
                        </span>
                        <div className="w-full flex-1 flex items-end justify-center">
                          <div
                            style={{ height: `${totalPct}%` }}
                            className={`w-full max-w-[26px] rounded-t-lg overflow-hidden flex flex-col-reverse transition-all duration-200 ${
                              isSelected
                                ? "ring-2 ring-[#2563EB]/35 scale-[1.03]"
                                : "opacity-85 group-hover:opacity-100"
                            }`}
                          >
                            {tepatH > 0 && (
                              <div
                                style={{ height: `${tepatH}%` }}
                                className="w-full bg-[#10B981]"
                              />
                            )}
                            {telatH > 0 && (
                              <div
                                style={{ height: `${telatH}%` }}
                                className="w-full bg-[#F59E0B]"
                              />
                            )}
                            {lainH > 0 && (
                              <div
                                style={{ height: `${lainH}%` }}
                                className="w-full bg-[#3B82F6]"
                              />
                            )}
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-bold tabular-nums whitespace-nowrap ${
                            isSelected ? "text-[#2563EB]" : "text-slate-500"
                          }`}
                        >
                          {formatDateShort(d.date)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )
          ) : classBreakdown.length === 0 ? (
            <div className="flex-1 min-h-[156px] flex flex-col items-center justify-center rounded-2xl bg-[#F6F9FF] px-4 py-6 text-center">
              <p className="text-xs font-bold text-[#172554]">
                Belum ada data rekap per kelas
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Baris Filter Tingkat + Paginasi Ringkas agar tinggi selalu selaras dengan Komposisi Kehadiran */}
              {(availableTingkat.length > 1 || totalClassPages > 1) && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {availableTingkat.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSelectTingkat("ALL")}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                            tingkatFilter === "ALL"
                              ? "bg-[#172554] text-white"
                              : "bg-[#F4F8FF] text-[#172554]/75 hover:bg-[#EAF2FF]"
                          }`}
                        >
                          Semua ({classBreakdown.length})
                        </button>
                        {availableTingkat.map((t) => {
                          const count = classBreakdown.filter(
                            (c) => c.tingkat === t,
                          ).length;
                          return (
                            <button
                              key={t}
                              type="button"
                              onClick={() => handleSelectTingkat(t)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                                tingkatFilter === t
                                  ? "bg-[#2563EB] text-white"
                                  : "bg-[#F4F8FF] text-[#172554]/75 hover:bg-[#EAF2FF]"
                              }`}
                            >
                              {t} ({count})
                            </button>
                          );
                        })}
                      </>
                    )}
                  </div>

                  {totalClassPages > 1 && (
                    <div className="inline-flex items-center gap-1 shrink-0 rounded-full bg-[#F4F8FF] px-1.5 py-0.5 text-[11px] font-bold text-[#172554] tabular-nums">
                      <button
                        type="button"
                        onClick={() =>
                          setClassPage((p) => Math.max(1, p - 1))
                        }
                        disabled={safeClassPage <= 1}
                        aria-label="Halaman kelas sebelumnya"
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full hover:bg-[#DCEAFE] disabled:opacity-35 disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <span className="px-1">
                        {safeClassPage}/{totalClassPages}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setClassPage((p) => Math.min(totalClassPages, p + 1))
                        }
                        disabled={safeClassPage >= totalClassPages}
                        aria-label="Halaman kelas berikutnya"
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full hover:bg-[#DCEAFE] disabled:opacity-35 disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Grid 2x2 Seimbang Tanpa Inner Scrollbar (4 kelas per halaman) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3.5 gap-y-2.5">
                {paginatedClasses.map((cls) => {
                  const tepatPct =
                    cls.total > 0 ? (cls.tepat / cls.total) * 100 : 0;
                  const telatPct =
                    cls.total > 0 ? (cls.telat / cls.total) * 100 : 0;
                  const siPct =
                    cls.total > 0 ? (cls.sakitIzin / cls.total) * 100 : 0;

                  return (
                    <div
                      key={cls.kelas}
                      className="rounded-xl bg-[#F6F9FF]/90 px-3 py-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-bold text-[#172554] truncate">
                            {cls.kelas}
                          </span>
                          <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                            · {cls.siswaCount}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] tabular-nums shrink-0">
                          <span className="text-emerald-600 font-bold">
                            {cls.tepat}
                          </span>
                          {cls.telat > 0 && (
                            <span className="text-amber-600 font-semibold">
                              +{cls.telat}t
                            </span>
                          )}
                          <span className="font-extrabold text-[#172554] min-w-[30px] text-right">
                            {cls.ketepatanPct}%
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#DCE8FB] overflow-hidden flex">
                        {tepatPct > 0 && (
                          <div
                            style={{ width: `${tepatPct}%` }}
                            className="h-full bg-[#10B981] transition-all duration-300"
                          />
                        )}
                        {telatPct > 0 && (
                          <div
                            style={{ width: `${telatPct}%` }}
                            className="h-full bg-[#F59E0B] transition-all duration-300"
                          />
                        )}
                        {siPct > 0 && (
                          <div
                            style={{ width: `${siPct}%` }}
                            className="h-full bg-[#3B82F6] transition-all duration-300"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
      )}
    </section>
  );
}
