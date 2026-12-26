import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Clock,
  Eye,
  Search,
  Users,
  UserCheck,
  CalendarDays,
  BookOpen,
  FileSpreadsheet,
  FileText,
  Loader2,
} from "lucide-react";
import rekapService from "../../services/rekapService";
import { useRealtimeSubscription } from "../../services/realtimeService";
import CustomDropdown from "../CustomDropdown";
import type { PresensiPerpusRecord } from "../../types/presensi";
import { BULAN_OPTIONS, type PerpusStatistikData } from "./perpusConstants";

interface PerpusStatistikPanelProps {
  /** Mode tertanam di Dashboard Admin (sinkron dengan filter periode eksternal) */
  embedded?: boolean;
  periodeMode?: "bulan" | "tahun" | string;
  selectedBulan?: number;
  selectedTahun?: number;
  /** Tampilkan tabel riwayat periode di bawah statistik (untuk halaman statistik akun perpustakaan) */
  showHistoryTable?: boolean;
  onOpenSignature?: (visitId: number) => void;
}

export default function PerpusStatistikPanel({
  embedded = false,
  periodeMode: extMode,
  selectedBulan: extBulan,
  selectedTahun: extTahun,
  showHistoryTable = false,
  onOpenSignature,
}: PerpusStatistikPanelProps) {
  const now = useMemo(() => new Date(), []);
  const [localMode, setLocalMode] = useState<"bulan" | "tahun">("bulan");
  const [localBulan, setLocalBulan] = useState<number>(now.getMonth() + 1);
  const [localTahun, setLocalTahun] = useState<number>(now.getFullYear());

  const activeMode: "bulan" | "tahun" =
    embedded && (extMode === "bulan" || extMode === "tahun")
      ? extMode
      : localMode;
  const activeBulan = embedded && extBulan ? extBulan : localBulan;
  const activeTahun = embedded && extTahun ? extTahun : localTahun;

  const [stats, setStats] = useState<PerpusStatistikData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredBarKey, setHoveredBarKey] = useState<string | null>(null);

  // Riwayat periode untuk mode standalone (akun perpustakaan)
  const [historyRows, setHistoryRows] = useState<PresensiPerpusRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<
    "ALL" | "anggota" | "tamu"
  >("ALL");
  const [historySearch, setHistorySearch] = useState("");
  const [exportingFormat, setExportingFormat] = useState<
    "xlsx" | "pdf" | null
  >(null);

  const handleExportReport = async (format: "xlsx" | "pdf") => {
    if (!stats || exportingFormat) return;
    setExportingFormat(format);
    try {
      let visitsForExport = historyRows;
      if (!showHistoryTable || visitsForExport.length === 0) {
        const params: Record<string, string | number> = { tahun: activeTahun };
        if (activeMode === "bulan") {
          params.bulan = activeBulan;
        }
        const res = await rekapService.getPerpus<
          PresensiPerpusRecord[] | { items: PresensiPerpusRecord[] }
        >(params);
        visitsForExport = Array.isArray(res) ? res : res?.items || [];
      }
      const { exportPerpusStatistikExcel, exportPerpusStatistikPdf } =
        await import("../../utils/exportPerpusStatistik");
      if (format === "xlsx") {
        await exportPerpusStatistikExcel(stats, visitsForExport);
      } else {
        await exportPerpusStatistikPdf(stats, visitsForExport);
      }
    } catch (err) {
      console.error("Gagal mengekspor laporan statistik perpustakaan:", err);
      setError("Gagal mengunduh berkas laporan. Silakan coba kembali.");
    } finally {
      setExportingFormat(null);
    }
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string | number> = {
        mode: activeMode,
        tahun: activeTahun,
      };
      if (activeMode === "bulan") {
        params.bulan = activeBulan;
      }
      const res =
        await rekapService.getPerpusStatistik<PerpusStatistikData>(params);
      setStats(res);
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          "Gagal memuat statistik kunjungan perpustakaan.",
      );
    } finally {
      setLoading(false);
    }
  }, [activeMode, activeBulan, activeTahun]);

  const fetchHistory = useCallback(async () => {
    if (!showHistoryTable) return;
    setHistoryLoading(true);
    try {
      const params: Record<string, string | number> = { tahun: activeTahun };
      if (activeMode === "bulan") {
        params.bulan = activeBulan;
      }
      const res = await rekapService.getPerpus<
        PresensiPerpusRecord[] | { items: PresensiPerpusRecord[] }
      >(params);
      const list = Array.isArray(res) ? res : res?.items || [];
      setHistoryRows(list);
    } catch {
      setHistoryRows([]);
    } finally {
      setHistoryLoading(false);
    }
  }, [showHistoryTable, activeMode, activeBulan, activeTahun]);

  useEffect(() => {
    fetchData();
    fetchHistory();
  }, [fetchData, fetchHistory]);

  useRealtimeSubscription(["presensi"], () => {
    fetchData();
    fetchHistory();
  });

  const yearOptions = useMemo(() => {
    const years =
      stats?.available_years && stats.available_years.length > 0
        ? stats.available_years
        : [now.getFullYear(), now.getFullYear() - 1, now.getFullYear() - 2];
    return years.map((y) => ({ value: String(y), label: String(y) }));
  }, [stats?.available_years, now]);

  const maxTren = useMemo(() => {
    if (!stats?.tren?.length) return 1;
    return Math.max(1, ...stats.tren.map((t) => t.total));
  }, [stats?.tren]);

  const maxJam = useMemo(() => {
    if (!stats?.jam_sibuk?.length) return 1;
    return Math.max(1, ...stats.jam_sibuk.map((j) => j.jumlah));
  }, [stats?.jam_sibuk]);

  const peakJam = useMemo(() => {
    if (!stats?.jam_sibuk?.length) return null;
    const sorted = [...stats.jam_sibuk].sort((a, b) => b.jumlah - a.jumlah);
    return sorted[0]?.jumlah > 0 ? sorted[0] : null;
  }, [stats?.jam_sibuk]);

  const hoveredItem = useMemo(() => {
    if (!hoveredBarKey || !stats?.tren) return null;
    return stats.tren.find((t) => t.key === hoveredBarKey) || null;
  }, [hoveredBarKey, stats?.tren]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return historyRows.filter((row) => {
      const isTamu = row.tipe_pengunjung === "tamu" || row.siswa_id == null;
      if (historyFilter === "tamu" && !isTamu) return false;
      if (historyFilter === "anggota" && isTamu) return false;
      if (!q) return true;
      return (
        row.nama?.toLowerCase().includes(q) ||
        row.kelas?.toLowerCase().includes(q) ||
        row.status_instansi?.toLowerCase().includes(q) ||
        row.keperluan?.toLowerCase().includes(q) ||
        row.nis?.toLowerCase().includes(q)
      );
    });
  }, [historyRows, historyFilter, historySearch]);

  const r = stats?.ringkasan;

  return (
    <div className={embedded ? "space-y-4" : "space-y-5"}>
      {/* Header & Filter Periode (hanya saat standalone di /perpus) */}
      {!embedded && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-white rounded-2xl border border-slate-200/90 px-4 py-3.5 sm:px-5">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Statistik Kehadiran Perpustakaan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ringkasan kunjungan Anggota Sekolah & Tamu Sekolah ·{" "}
              <span className="font-medium text-slate-700">
                {stats?.periode?.label || "Memuat periode..."}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              {(
                [
                  { id: "bulan", label: "Bulanan" },
                  { id: "tahun", label: "Tahunan" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLocalMode(tab.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    localMode === tab.id
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {localMode === "bulan" && (
              <div className="w-36">
                <CustomDropdown
                  options={BULAN_OPTIONS}
                  value={String(localBulan)}
                  onChange={(val) => setLocalBulan(Number(val))}
                  placeholder="Pilih Bulan"
                  size="sm"
                />
              </div>
            )}

            <div className="w-28">
              <CustomDropdown
                options={yearOptions}
                value={String(localTahun)}
                onChange={(val) => setLocalTahun(Number(val))}
                placeholder="Tahun"
                size="sm"
              />
            </div>

            <div className="flex items-center gap-1.5 pl-0 sm:pl-1">
              <button
                type="button"
                disabled={!stats || Boolean(exportingFormat)}
                onClick={() => handleExportReport("xlsx")}
                className="inline-flex h-9 items-center gap-1.5 px-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                title="Ekspor Laporan Statistik ke Excel (.xlsx)"
              >
                {exportingFormat === "xlsx" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                ) : (
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                )}
                <span>Excel</span>
              </button>
              <button
                type="button"
                disabled={!stats || Boolean(exportingFormat)}
                onClick={() => handleExportReport("pdf")}
                className="inline-flex h-9 items-center gap-1.5 px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                title="Ekspor Laporan Statistik ke PDF (.pdf)"
              >
                {exportingFormat === "pdf" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-rose-600" />
                )}
                <span>PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tombol Ekspor Laporan Statistik saat mode tertanam di Dashboard Admin */}
      {embedded && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-slate-500">
            Ringkasan Statistik Perpustakaan ·{" "}
            <span className="font-semibold text-slate-700">
              {stats?.periode?.label || "Memuat..."}
            </span>
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!stats || Boolean(exportingFormat)}
              onClick={() => handleExportReport("xlsx")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-200 bg-white hover:bg-emerald-50 text-emerald-800 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
              title="Unduh Laporan Statistik Perpustakaan (.xlsx)"
            >
              {exportingFormat === "xlsx" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              )}
              <span>Laporan Excel</span>
            </button>
            <button
              type="button"
              disabled={!stats || Boolean(exportingFormat)}
              onClick={() => handleExportReport("pdf")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-800 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
              title="Unduh Laporan Statistik Perpustakaan (.pdf)"
            >
              {exportingFormat === "pdf" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-rose-600" />
              )}
              <span>Laporan PDF</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* 1. Ringkasan 4 KPI Utama */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Kunjungan</span>
            <BookOpen className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {loading && !r ? "—" : (r?.total_kunjungan ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {stats?.periode?.label || "Periode terpilih"} ·{" "}
            <span className="font-medium text-slate-700 tabular-nums">
              {r?.rata_rata_harian ?? 0}/hari aktif
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Anggota Sekolah</span>
            <Users className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <p className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {loading && !r ? "—" : (r?.total_anggota ?? 0)}
            </p>
            {r && r.total_kunjungan > 0 && (
              <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                {r.persen_anggota}%
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            <span className="font-medium text-slate-700 tabular-nums">
              {r?.pengunjung_unik_anggota ?? 0}
            </span>{" "}
            siswa unik berkunjung
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Tamu Sekolah</span>
            <UserCheck className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <p className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {loading && !r ? "—" : (r?.total_tamu ?? 0)}
            </p>
            {r && r.total_kunjungan > 0 && (
              <span className="text-xs font-semibold text-blue-700 tabular-nums">
                {r.persen_tamu}%
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Buku tamu digital bertanda tangan
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Hari Ini (WIB)</span>
            <CalendarDays className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {loading && !r ? "—" : (r?.hari_ini_total ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {r?.hari_ini_anggota ?? 0} Anggota · {r?.hari_ini_tamu ?? 0} Tamu
          </p>
        </div>
      </div>

      {/* 2. Grafik Tren Kunjungan + Distribusi Jam Sibuk */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Tren Harian / Bulanan */}
        <div className="xl:col-span-8 rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-slate-400" />
                <span>
                  Tren Kunjungan {activeMode === "bulan" ? "Harian" : "Bulanan"}
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {hoveredItem ? (
                  <span className="text-slate-700 font-medium tabular-nums">
                    {hoveredItem.full_label}:{" "}
                    <strong className="text-emerald-700">
                      {hoveredItem.anggota} Anggota
                    </strong>{" "}
                    ·{" "}
                    <strong className="text-blue-700">
                      {hoveredItem.tamu} Tamu
                    </strong>{" "}
                    (Total {hoveredItem.total})
                  </span>
                ) : (
                  <span>
                    Arahkan kursor untuk rincian tanggal · {r?.hari_aktif ?? 0}{" "}
                    hari aktif
                  </span>
                )}
              </p>
            </div>

            <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                Anggota
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-500" />
                Tamu
              </span>
            </div>
          </div>

          <div className="pt-5 overflow-x-auto">
            {loading && !stats ? (
              <div className="h-44 flex items-center justify-center text-xs text-slate-400">
                Memuat grafik tren kunjungan...
              </div>
            ) : !stats?.tren?.length ? (
              <div className="h-44 flex items-center justify-center text-xs text-slate-400">
                Belum ada data kunjungan pada periode ini.
              </div>
            ) : (
              <div
                className={`h-44 flex items-end gap-1 sm:gap-1.5 ${
                  activeMode === "bulan" ? "min-w-[540px]" : "min-w-[360px]"
                }`}
              >
                {stats.tren.map((item) => {
                  const totalPct =
                    item.total > 0
                      ? Math.max(8, Math.round((item.total / maxTren) * 100))
                      : 0;
                  const anggotaPct =
                    item.total > 0
                      ? Math.round((item.anggota / item.total) * 100)
                      : 0;
                  const tamuPct =
                    item.total > 0 ? Math.max(0, 100 - anggotaPct) : 0;
                  const isHovered = hoveredBarKey === item.key;

                  return (
                    <button
                      key={item.key}
                      type="button"
                      onMouseEnter={() => setHoveredBarKey(item.key)}
                      onMouseLeave={() => setHoveredBarKey(null)}
                      onFocus={() => setHoveredBarKey(item.key)}
                      onClick={() =>
                        setHoveredBarKey(isHovered ? null : item.key)
                      }
                      title={`${item.full_label}: ${item.anggota} Anggota, ${item.tamu} Tamu`}
                      className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group cursor-pointer focus:outline-none"
                    >
                      <span
                        className={`text-[10px] font-semibold tabular-nums transition-opacity ${
                          item.total > 0 &&
                          (isHovered || activeMode === "tahun")
                            ? "opacity-100 text-slate-700"
                            : "opacity-0 group-hover:opacity-100 text-slate-500"
                        }`}
                      >
                        {item.total > 0 ? item.total : ""}
                      </span>

                      <div className="w-full flex-1 flex items-end justify-center">
                        {item.total > 0 ? (
                          <div
                            style={{ height: `${totalPct}%` }}
                            className={`w-full max-w-[26px] rounded-t-md overflow-hidden flex flex-col justify-end transition-all ${
                              isHovered
                                ? "ring-2 ring-slate-900/15 brightness-95"
                                : ""
                            }`}
                          >
                            {item.tamu > 0 && (
                              <div
                                style={{ height: `${tamuPct}%` }}
                                className="w-full bg-blue-500 min-h-[3px]"
                              />
                            )}
                            {item.anggota > 0 && (
                              <div
                                style={{ height: `${anggotaPct}%` }}
                                className="w-full bg-emerald-500 min-h-[3px]"
                              />
                            )}
                          </div>
                        ) : (
                          <div className="w-full max-w-[26px] h-[3px] rounded-full bg-slate-100" />
                        )}
                      </div>

                      <span
                        className={`text-[10px] tabular-nums ${
                          isHovered
                            ? "font-bold text-slate-900"
                            : "text-slate-400"
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Jam Sibuk Perpustakaan */}
        <div className="xl:col-span-4 rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 flex flex-col justify-between">
          <div className="pb-3 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span>Distribusi Jam Kunjungan</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {peakJam ? (
                <>
                  Puncak kunjungan pukul{" "}
                  <strong className="text-slate-800">
                    {peakJam.jam} WIB
                  </strong>{" "}
                </>
              ) : (
                "Sebaran kunjungan pukul 07:00 – 15:00 WIB"
              )}
            </p>
          </div>

          <div className="pt-3 space-y-2">
            {(stats?.jam_sibuk || []).map((slot) => {
              const widthPct =
                slot.jumlah > 0
                  ? Math.max(6, Math.round((slot.jumlah / maxJam) * 100))
                  : 0;
              return (
                <div
                  key={slot.jam}
                  className="grid grid-cols-[44px_1fr_32px] items-center gap-2.5 text-xs"
                >
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {slot.jam}
                  </span>
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    {slot.jumlah > 0 && (
                      <div
                        style={{ width: `${widthPct}%` }}
                        className="h-full rounded-full bg-slate-800 transition-all duration-300"
                      />
                    )}
                  </div>
                  <span className="text-right font-semibold text-slate-700 tabular-nums">
                    {slot.jumlah}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Breakdown 3 Kolom: Kelas Teraktif, Keperluan Terbanyak, Asal Instansi Tamu */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Kelas Teraktif */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h3 className="text-sm font-bold text-slate-900">
              Kelas Paling Aktif
            </h3>
            <span className="text-[11px] text-slate-400">Anggota</span>
          </div>
          {!stats?.kelas_teraktif?.length ? (
            <p className="text-xs text-slate-400 py-4 text-center">
              Belum ada kunjungan kelas pada periode ini.
            </p>
          ) : (
            <div className="space-y-2.5">
              {stats.kelas_teraktif.map((row) => (
                <div key={row.kelas} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 truncate">
                      {row.kelas}
                    </span>
                    <span className="text-slate-600 tabular-nums shrink-0">
                      <strong className="text-slate-900">{row.jumlah}</strong>{" "}
                      <span className="text-slate-400">({row.persen}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      style={{ width: `${Math.max(4, row.persen)}%` }}
                      className="h-full rounded-full bg-emerald-500"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Keperluan / Tujuan Terbanyak */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h3 className="text-sm font-bold text-slate-900">
              Tujuan / Keperluan
            </h3>
            <span className="text-[11px] text-slate-400">Semua</span>
          </div>
          {!stats?.keperluan_terbanyak?.length ? (
            <p className="text-xs text-slate-400 py-4 text-center">
              Belum ada data keperluan pada periode ini.
            </p>
          ) : (
            <div className="space-y-2.5">
              {stats.keperluan_terbanyak.map((row) => (
                <div key={row.keperluan} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800 truncate">
                      {row.keperluan}
                    </span>
                    <span className="text-slate-600 tabular-nums shrink-0">
                      <strong className="text-slate-900">{row.jumlah}</strong>{" "}
                      <span className="text-slate-400">({row.persen}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      style={{ width: `${Math.max(4, row.persen)}%` }}
                      className="h-full rounded-full bg-slate-700"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Asal Instansi / Kategori Tamu */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h3 className="text-sm font-bold text-slate-900">
              Kategori Tamu Sekolah
            </h3>
            <span className="text-[11px] text-slate-400">Tamu</span>
          </div>
          {!stats?.instansi_tamu?.length ? (
            <p className="text-xs text-slate-400 py-4 text-center">
              Belum ada kunjungan tamu pada periode ini.
            </p>
          ) : (
            <div className="space-y-2.5">
              {stats.instansi_tamu.map((row) => (
                <div key={row.instansi} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800 truncate">
                      {row.instansi}
                    </span>
                    <span className="text-slate-600 tabular-nums shrink-0">
                      <strong className="text-slate-900">{row.jumlah}</strong>{" "}
                      <span className="text-slate-400">({row.persen}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      style={{ width: `${Math.max(4, row.persen)}%` }}
                      className="h-full rounded-full bg-blue-500"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 4. Riwayat Kunjungan Periode (khusus halaman Statistik pada /perpus agar akun Perpustakaan bisa cek riwayat bulanan/tahunan) */}
      {showHistoryTable && (
        <div className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 sm:px-5 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Riwayat Kunjungan ({filteredHistory.length})
              </h3>
              <p className="text-xs text-slate-500">
                Daftar kunjungan pada periode {stats?.periode?.label || "-"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                {(
                  [
                    { id: "ALL", label: "Semua" },
                    { id: "anggota", label: "Anggota" },
                    { id: "tamu", label: "Tamu" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setHistoryFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      historyFilter === opt.id
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Cari nama, kelas, instansi..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
            {historyLoading ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Memuat riwayat kunjungan...
              </div>
            ) : filteredHistory.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Tidak ada kunjungan yang sesuai filter pada periode ini.
              </div>
            ) : (
              <table className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50 text-xs font-semibold text-slate-500 uppercase tracking-wider shadow-[0_1px_0_0_rgb(226,232,240)]">
                  <tr>
                    <th className="px-4 sm:px-5 py-3">Waktu</th>
                    <th className="px-4 sm:px-5 py-3">Pengunjung</th>
                    <th className="px-4 sm:px-5 py-3">Kelas / Instansi</th>
                    <th className="px-4 sm:px-5 py-3">Tujuan</th>
                    <th className="px-4 sm:px-5 py-3 text-right">TTD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredHistory.slice(0, 100).map((row) => {
                    const isTamu =
                      row.tipe_pengunjung === "tamu" || row.siswa_id == null;
                    return (
                      <tr
                        key={row.id}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="px-4 sm:px-5 py-2.5 whitespace-nowrap font-mono text-xs text-slate-500 tabular-nums">
                          {row.waktu}
                        </td>
                        <td className="px-4 sm:px-5 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-900">
                              {row.nama}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-md border ${
                                isTamu
                                  ? "bg-blue-50 text-blue-700 border-blue-200/80"
                                  : "bg-emerald-50 text-emerald-700 border-emerald-200/80"
                              }`}
                            >
                              {isTamu ? "Tamu" : "Anggota"}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 sm:px-5 py-2.5 text-slate-700">
                          {isTamu
                            ? row.status_instansi || row.kelas
                            : row.kelas}
                        </td>
                        <td className="px-4 sm:px-5 py-2.5 text-slate-700">
                          {row.keperluan}
                        </td>
                        <td className="px-4 sm:px-5 py-2.5 text-right whitespace-nowrap">
                          {row.has_signature && onOpenSignature ? (
                            <button
                              type="button"
                              onClick={() => onOpenSignature(row.id)}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                                isTamu
                                  ? "bg-purple-50 hover:bg-purple-100 text-[#7B52E6] border-purple-200/80"
                                  : "bg-blue-50 hover:bg-blue-100 text-[#1769E8] border-blue-200/80"
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>TTD</span>
                            </button>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
