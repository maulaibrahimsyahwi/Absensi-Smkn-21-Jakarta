import React, { useId, useRef } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { getKategoriPelanggaran } from "../../data/pelanggaranData";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import FloatingPanel from "../ui/FloatingPanel";
import Sheet, { SheetBody, SheetHeader } from "../ui/Sheet";
import type {
  KategoriCatatanForm,
  PelanggaranMasterOption,
} from "./catatPelanggaranTypes";

export interface PelanggaranViolationPickerProps {
  kategoriForm: KategoriCatatanForm;
  jenisPelanggaran: string;
  violationSearch: string;
  onViolationSearchChange: (value: string) => void;
  filteredViolations: PelanggaranMasterOption[];
  isOpen: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  onSelect: (item: PelanggaranMasterOption) => void;
}

export default function PelanggaranViolationPicker({
  kategoriForm,
  jenisPelanggaran,
  violationSearch,
  onViolationSearchChange,
  filteredViolations,
  isOpen,
  onToggleOpen,
  onClose,
  onSelect,
}: PelanggaranViolationPickerProps): React.JSX.Element {
  const isTouchOrSmallScreen = useMediaQuery("(max-width: 1023px)");
  const sheetTitleId = useId();
  const violationTriggerRef = useRef<HTMLButtonElement | null>(null);

  // Komponen Isi Pilihan Pelanggaran (digunakan di Sheet mobile & Dropdown desktop)
  const violationPickerContent = (
    <div className="space-y-3">
      {/* Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          placeholder={
            kategoriForm === "Prestasi"
              ? "Cari nama prestasi / kejuaraan..."
              : "Cari jenis pelanggaran (contoh: seragam, terlambat, rokok)..."
          }
          value={violationSearch}
          onChange={(e) => onViolationSearchChange(e.target.value)}
          className="w-full text-xs sm:text-sm pl-10 pr-9 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium"
          autoFocus
        />
        {violationSearch && (
          <button
            type="button"
            onClick={() => onViolationSearchChange("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded-md cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* List Hasil Filter */}
      <div className="overflow-y-auto divide-y divide-slate-100 max-h-60 sm:max-h-72 pr-1">
        {filteredViolations.map((item) => {
          const kat = getKategoriPelanggaran(item.poin_default);
          const isSelected = jenisPelanggaran === item.nama;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item)}
              className={`w-full text-left p-3 rounded-xl transition-all flex items-center justify-between gap-3 cursor-pointer text-xs sm:text-sm my-0.5 ${
                isSelected
                  ? kategoriForm === "Prestasi"
                    ? "bg-emerald-50 text-emerald-950 font-bold ring-1 ring-emerald-300"
                    : "bg-rose-50 text-rose-950 font-bold ring-1 ring-rose-300"
                  : "hover:bg-slate-50 text-slate-800 font-medium"
              }`}
            >
              <span className="leading-snug flex-1">{item.nama}</span>
              <span
                className={`text-xs font-extrabold px-2.5 py-1 rounded-lg border shrink-0 ${
                  kategoriForm === "Prestasi"
                    ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                    : kat.badge
                }`}
              >
                {kategoriForm === "Prestasi"
                  ? `+${item.poin_default} Reward`
                  : `${item.poin_default} Poin`}
              </span>
            </button>
          );
        })}

        {filteredViolations.length === 0 && (
          <div className="text-center py-8 text-slate-400 text-xs">
            Tidak ada butir {kategoriForm.toLowerCase()} yang sesuai kata kunci.
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative">
      <div className="mb-1.5 flex h-5 items-center">
        <label className="text-xs font-bold text-[#172554]">
          {kategoriForm === "Prestasi"
            ? "Bentuk Prestasi / Penghargaan"
            : "Jenis Pelanggaran"}{" "}
          <span
            className={
              kategoriForm === "Prestasi" ? "text-emerald-500" : "text-rose-500"
            }
          >
            *
          </span>
        </label>
      </div>

      <button
        ref={violationTriggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={onToggleOpen}
        className={`w-full text-left text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border focus:outline-none focus:ring-2 ${
          isOpen
            ? kategoriForm === "Prestasi"
              ? "border-emerald-500 ring-2 ring-emerald-500/20"
              : "border-blue-500 ring-2 ring-blue-500/20"
            : "border-slate-200"
        } ${
          kategoriForm === "Prestasi"
            ? "focus:ring-emerald-500/20 focus:border-emerald-500"
            : "focus:ring-blue-500/20 focus:border-blue-500"
        } bg-white flex items-center justify-between cursor-pointer shadow-2xs hover:bg-slate-50/50 transition-colors min-h-11`}
      >
        <span
          className={
            jenisPelanggaran
              ? "font-semibold text-[#172554] truncate pr-2"
              : "text-slate-400 font-medium"
          }
        >
          {jenisPelanggaran ||
            (kategoriForm === "Prestasi"
              ? "Pilih salah satu prestasi atau penghargaan..."
              : "Pilih salah satu butir pelanggaran...")}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
            isOpen ? "rotate-180 text-slate-700" : ""
          }`}
        />
      </button>

      {isTouchOrSmallScreen ? (
        <Sheet
          isOpen={isOpen}
          onClose={onClose}
          size="md"
          labelledBy={sheetTitleId}
        >
          <SheetHeader
            id={sheetTitleId}
            title={
              kategoriForm === "Prestasi"
                ? "Pilih Bentuk Prestasi"
                : "Pilih Jenis Pelanggaran"
            }
            onClose={onClose}
          />
          <SheetBody className="p-4 sm:p-5">{violationPickerContent}</SheetBody>
        </Sheet>
      ) : (
        <FloatingPanel
          anchorRef={violationTriggerRef}
          open={isOpen}
          onClose={onClose}
          width="anchor"
          maxHeight={390}
          align="left"
          className="overflow-hidden!"
        >
          <div className="p-3">{violationPickerContent}</div>
        </FloatingPanel>
      )}
    </div>
  );
}
