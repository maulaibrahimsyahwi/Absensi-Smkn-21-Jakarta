import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ClipboardCheck, Building2 } from "lucide-react";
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
  "inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 sm:px-3 text-xs sm:text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer sm:w-auto min-w-0";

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
  backTarget,
}: DashboardPeriodFilterProps) {
  const currentMode = periodeMode === "tahun" ? "tahun" : "bulan";
  const periodText =
    currentMode === "bulan"
      ? `${namaBulanTerpilih} ${selectedTahun}`
      : `Tahun ${selectedTahun}`;
  const hasExtraAction = isPiket || Boolean(onOpenSudin);

  return (
    <>
      {/* Judul + aksi */}
      <div className="flex w-full min-w-0 max-w-full flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to={backTarget || (isPiket ? "/portal-piket" : "/portal-admin")}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50"
            title="Kembali ke Beranda Portal"
            aria-label="Kembali ke Beranda Portal"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-semibold leading-tight tracking-tight text-slate-900 sm:text-xl truncate">
              {isPiket ? "Rekapitulasi piket" : "Rekapitulasi presensi siswa"}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 truncate">
              {isPiket
                ? "Presensi dan kedisiplinan siswa SMKN 21"
                : "Kehadiran, perpustakaan, dan ketertiban siswa SMKN 21"}
            </p>
          </div>
        </div>

        <div
          className={`${
            hasExtraAction ? "grid grid-cols-2" : "flex"
          } w-full min-w-0 gap-2 sm:flex sm:w-auto sm:items-center`}
        >
          {isPiket && (
            <Link to="/piket" className={outlineBtn}>
              <ClipboardCheck className="h-4 w-4 shrink-0 text-slate-500" />
              <span className="truncate">Meja piket</span>
            </Link>
          )}

          {onOpenSudin && (
            <button
              type="button"
              onClick={onOpenSudin}
              className={outlineBtn}
              title="Laporan Bulanan Format Suku Dinas Pendidikan"
            >
              <Building2 className="h-4 w-4 shrink-0 text-slate-500" />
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
      <div className="flex w-full min-w-0 max-w-full flex-col items-stretch justify-between gap-2.5 border-y border-slate-200 py-3 sm:flex-row sm:items-center sm:gap-4">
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
              className="w-full min-w-0 sm:w-auto sm:min-w-[130px] sm:flex-none"
            />
          )}

          <CustomDropdown
            value={selectedTahun}
            onChange={(val) => setSelectedTahun(Number(val))}
            options={tahunDropdownOptions}
            className="w-full min-w-0 sm:w-auto sm:min-w-[110px] sm:flex-none"
          />
        </div>
      </div>
    </>
  );
}
