import React from "react";
import { BarChartDuotoneIcon, ReportDocDuotoneIcon } from "../ui/ThemeIcons";
import CustomDropdown, { DropdownOption } from "../CustomDropdown";
import ExportMenu, { EXPORT_FORMATS, ExportOption } from "../ui/ExportMenu";
import SegmentedControl, { SegmentedOption } from "../ui/SegmentedControl";

interface DashboardPeriodFilterProps {
  periodeMode: "bulan" | "tahun" | string;
  setPeriodeMode: (mode: "bulan" | "tahun") => void;
  selectedBulan: number;
  setSelectedBulan: (bulan: number) => void;
  selectedTahun: number;
  setSelectedTahun: (tahun: number) => void;
  bulanDropdownOptions: DropdownOption[];
  tahunDropdownOptions: DropdownOption[];
  namaBulanTerpilih: string;
  onExport: (format: "pdf" | "xlsx" | "xls" | "csv") => void;
  onOpenSudin?: () => void;
  isPiket?: boolean;
  backTarget?: string;
  loading?: boolean;
  onRefresh?: () => void;
  isAdmin?: boolean;
}

const EXPORT_LIST: readonly ExportOption<"pdf" | "xlsx" | "xls" | "csv">[] = [
  EXPORT_FORMATS.pdf,
  EXPORT_FORMATS.xlsx,
  EXPORT_FORMATS.xls,
  EXPORT_FORMATS.csv,
];

const MODE_OPTIONS: SegmentedOption<"bulan" | "tahun">[] = [
  { value: "bulan", label: "Bulan" },
  { value: "tahun", label: "Tahun" },
];

const outlineBtn =
  "inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full bg-[#EEF5FF] hover:bg-[#DCEAFE] px-4 text-xs sm:text-sm font-bold text-[#2563EB] transition-colors cursor-pointer sm:w-auto min-w-0";

export default function DashboardPeriodFilter({
  periodeMode,
  setPeriodeMode,
  selectedBulan,
  setSelectedBulan,
  selectedTahun,
  setSelectedTahun,
  bulanDropdownOptions,
  tahunDropdownOptions,
  namaBulanTerpilih,
  onExport,
  onOpenSudin,
  isPiket = false,
}: DashboardPeriodFilterProps) {
  const currentMode = periodeMode === "tahun" ? "tahun" : "bulan";
  const periodText =
    currentMode === "bulan"
      ? `${namaBulanTerpilih} ${selectedTahun}`
      : `Tahun ${selectedTahun}`;
  const hasExtraAction = Boolean(onOpenSudin);

  return (
    <div className="bg-white rounded-[22px] border border-white/95 shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden min-w-0">
      {/* Judul + aksi */}
      <div className="p-5 sm:p-6 flex w-full min-w-0 max-w-full flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <BarChartDuotoneIcon className="w-7 h-7 shrink-0" />
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-extrabold leading-tight tracking-tight text-[#172554] sm:text-2xl break-words">
              {isPiket ? "Rekapitulasi Piket" : "Rekapitulasi Presensi Siswa"}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              {isPiket
                ? "Presensi, verifikasi izin, dan kedisiplinan siswa SMKN 21 Jakarta"
                : "Kehadiran, perpustakaan, dan ketertiban siswa SMKN 21 Jakarta"}
            </p>
          </div>
        </div>

        <div
          className={`${
            hasExtraAction ? "grid grid-cols-2" : "flex"
          } w-full min-w-0 gap-2 sm:flex sm:w-auto sm:items-center`}
        >
          {onOpenSudin && (
            <button
              type="button"
              onClick={onOpenSudin}
              className={outlineBtn}
              title="Laporan Bulanan Format Suku Dinas Pendidikan"
            >
              <ReportDocDuotoneIcon className="h-4 w-4 shrink-0" />
              <span className="truncate">Format Sudin</span>
            </button>
          )}

          <ExportMenu<"pdf" | "xlsx" | "xls" | "csv">
            title="Unduh Rekap Laporan"
            subtitle={`Periode: ${periodText}`}
            options={EXPORT_LIST}
            onSelect={onExport}
            className="w-full min-w-0 sm:w-auto"
          />
        </div>
      </div>

      {/* Periode waktu */}
      <div className="flex w-full min-w-0 max-w-full flex-col items-stretch justify-between gap-2.5 border-t border-slate-100/80 bg-[#F4F8FF] px-4 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-6">
        <SegmentedControl
          value={currentMode}
          onChange={(m) => setPeriodeMode(m)}
          options={MODE_OPTIONS}
          ariaLabel="Pilih mode periode waktu"
          className="w-full sm:w-44 shrink-0"
        />

        <div
          className={`grid ${
            currentMode === "bulan" ? "grid-cols-2" : "grid-cols-1"
          } w-full min-w-0 gap-2 sm:flex sm:w-auto sm:items-center sm:gap-2.5`}
        >
          {currentMode === "bulan" && (
            <CustomDropdown
              value={selectedBulan}
              onChange={(val) => setSelectedBulan(Number(val))}
              options={bulanDropdownOptions}
              size="sm"
              className="w-full min-w-0 sm:w-auto sm:min-w-[130px] sm:flex-none"
            />
          )}

          <CustomDropdown
            value={selectedTahun}
            onChange={(val) => setSelectedTahun(Number(val))}
            options={tahunDropdownOptions}
            size="sm"
            className="w-full min-w-0 sm:w-auto sm:min-w-[110px] sm:flex-none"
          />
        </div>
      </div>
    </div>
  );
}
