import React from "react";
import { FileSpreadsheet, Download } from "lucide-react";
import {
  UsersDuotoneIcon,
  LayersClassDuotoneIcon,
} from "../ui/ThemeIcons";
import SegmentedControl from "../ui/SegmentedControl";
import { downloadDapodikTemplate } from "../../utils/dapodikUtils";
import type { RegistrasiViewMode } from "./registrasiSiswaTypes";

export interface RegistrasiHeaderBarProps {
  view: RegistrasiViewMode;
  onViewChange: (val: RegistrasiViewMode) => void;
  filteredCount: number;
  isReRecording: boolean;
  onOpenKelolaKelas: () => void;
  onOpenImportDapodik: () => void;
}

export default function RegistrasiHeaderBar({
  view,
  onViewChange,
  filteredCount,
  isReRecording,
  onOpenKelolaKelas,
  onOpenImportDapodik,
}: RegistrasiHeaderBarProps): React.JSX.Element {
  return (
    <>
      {/* Header (Selaras Kartu Mengambang Tema SMKN 21) */}
      <div className="bg-white rounded-[22px] border border-white/95 shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] p-5 sm:p-6 flex flex-col xl:flex-row xl:items-center justify-between gap-3.5 mb-5">
        <div className="flex items-center gap-3 min-w-0">
          <UsersDuotoneIcon className="w-7 h-7 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-extrabold text-[#172554] tracking-tight leading-snug break-words">
              Pendaftaran Siswa / Siswi SMKN 21
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Mengelola data dan biometrik wajah siswa/siswi SMKN 21 Jakarta
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full xl:w-auto xl:shrink-0">
          <button
            type="button"
            onClick={onOpenKelolaKelas}
            className="press inline-flex items-center justify-center gap-1.5 h-9 min-w-0 px-3.5 text-xs sm:text-[13px] font-bold rounded-full bg-[#EEF5FF] text-[#2563EB] hover:bg-[#DCEAFE] transition-all cursor-pointer"
            title="Tambah, ubah nama, atau hapus kelas & jurusan"
          >
            <LayersClassDuotoneIcon className="w-4 h-4 shrink-0" />
            <span className="truncate">Kelola Kelas</span>
          </button>

          <button
            type="button"
            onClick={downloadDapodikTemplate}
            className="press inline-flex items-center justify-center gap-1.5 h-9 min-w-0 px-3.5 text-xs sm:text-[13px] font-bold rounded-full bg-white border border-slate-200/90 text-[#172554] hover:bg-[#F3F7FF] hover:border-blue-200 transition-all shadow-[0_2px_8px_rgba(37,99,235,0.05)] cursor-pointer"
            title="Unduh template format Excel Dapodik"
          >
            <Download className="w-4 h-4 text-[#2563EB] shrink-0" />
            <span className="truncate">Template</span>
          </button>

          <button
            type="button"
            onClick={onOpenImportDapodik}
            className="press col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 h-9 min-w-0 px-4 text-xs sm:text-[13px] font-bold rounded-full bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white shadow-[0_8px_20px_rgba(37,99,235,0.26)] transition-all cursor-pointer"
            title="Import data siswa dari Excel / CSV Dapodik"
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span className="truncate">Import Dapodik</span>
          </button>
        </div>
      </div>

      {/* Mobile Tab Switcher */}
      <div className="mb-4 lg:hidden">
        <SegmentedControl
          value={view}
          onChange={(val) => onViewChange(val as RegistrasiViewMode)}
          options={[
            {
              value: "daftar",
              label: `Daftar Siswa (${filteredCount})`,
            },
            {
              value: "tambah",
              label: isReRecording ? "Rekam Ulang" : "Tambah Siswa",
            },
          ]}
        />
      </div>
    </>
  );
}
