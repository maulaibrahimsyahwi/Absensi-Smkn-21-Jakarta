import React from "react";
import {
  ALLOWED_POIN,
  ALLOWED_POIN_PRESTASI,
  getKategoriPelanggaran,
} from "../../data/pelanggaranData";
import type { KategoriCatatanForm } from "./catatPelanggaranTypes";

export interface PelanggaranPoinSelectorProps {
  kategoriForm: KategoriCatatanForm;
  poin: string;
  onSelectPoin: (poin: string) => void;
}

export default function PelanggaranPoinSelector({
  kategoriForm,
  poin,
  onSelectPoin,
}: PelanggaranPoinSelectorProps): React.JSX.Element {
  return (
    <div>
      <div className="mb-1.5 flex h-5 items-center justify-between gap-2">
        <label className="text-xs font-bold text-[#172554]">
          {kategoriForm === "Prestasi"
            ? "Poin Reward Apresiasi"
            : "Bobot Poin Pelanggaran"}{" "}
          <span
            className={
              kategoriForm === "Prestasi" ? "text-emerald-500" : "text-rose-500"
            }
          >
            *
          </span>
        </label>
        {poin && (
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
              kategoriForm === "Prestasi"
                ? "bg-[#E9FBF2] text-emerald-700"
                : "bg-[#FFEFF2] text-rose-700"
            }`}
          >
            Terpilih: {kategoriForm === "Prestasi" ? `+${poin}` : poin} poin
          </span>
        )}
      </div>

      {kategoriForm === "Prestasi" ? (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {ALLOWED_POIN_PRESTASI.map((p) => {
            const isSelected = String(poin) === String(p);
            return (
              <button
                key={p}
                type="button"
                onClick={() => onSelectPoin(String(p))}
                className={`py-2 px-1.5 rounded-xl border text-center transition-all cursor-pointer ${
                  isSelected
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs ring-2 ring-emerald-500/20"
                    : "bg-[#E9FBF2]/70 hover:bg-[#E9FBF2] border-emerald-200/80 text-emerald-800"
                }`}
              >
                <span className="block text-sm font-extrabold tabular-nums leading-tight">
                  +{p}
                </span>
                <span
                  className={`block text-[10px] font-bold mt-0.5 ${
                    isSelected ? "text-white/90" : "opacity-75"
                  }`}
                >
                  Reward
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {ALLOWED_POIN.map((p) => {
            const kat = getKategoriPelanggaran(p);
            const isSelected = String(poin) === String(p);

            let pointStyle = "";
            if (p <= 5) {
              pointStyle = isSelected
                ? "bg-emerald-600 text-white border-emerald-600 shadow-xs ring-2 ring-emerald-500/20"
                : "bg-[#E9FBF2]/70 hover:bg-[#E9FBF2] border-emerald-200/80 text-emerald-800";
            } else if (p <= 25) {
              pointStyle = isSelected
                ? "bg-amber-500 text-white border-amber-500 shadow-xs ring-2 ring-amber-400/20"
                : "bg-[#FFF7E8] hover:bg-amber-100/80 border-amber-200/80 text-amber-800";
            } else if (p <= 50) {
              pointStyle = isSelected
                ? "bg-orange-600 text-white border-orange-600 shadow-xs ring-2 ring-orange-500/20"
                : "bg-orange-50 hover:bg-orange-100/70 border-orange-200/80 text-orange-800";
            } else {
              pointStyle = isSelected
                ? "bg-rose-600 text-white border-rose-600 shadow-xs ring-2 ring-rose-500/20"
                : "bg-[#FFEFF2] hover:bg-rose-100/70 border-rose-200/80 text-rose-800";
            }

            return (
              <button
                key={p}
                type="button"
                onClick={() => onSelectPoin(String(p))}
                className={`py-2 px-1.5 rounded-xl border text-center transition-all cursor-pointer ${pointStyle}`}
              >
                <span className="block text-sm font-extrabold tabular-nums leading-tight">
                  {p}
                </span>
                <span
                  className={`block text-[10px] font-bold mt-0.5 ${
                    isSelected ? "text-white/90" : "opacity-75"
                  }`}
                >
                  {kat.label}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
