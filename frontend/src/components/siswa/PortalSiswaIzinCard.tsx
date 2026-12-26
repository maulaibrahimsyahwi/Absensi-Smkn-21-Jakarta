import React from "react";
import { Plus } from "lucide-react";
import { BarChartDuotoneIcon, EmptyIzinIllustration } from "./StudentIcons";
import { PORTAL_CARD_SHELL, type PengajuanIzinItem } from "./portalSiswaTypes";

export interface PortalSiswaIzinCardProps {
  riwayatPengajuan?: PengajuanIzinItem[];
  isAlumni: boolean;
  onGoIzin: () => void;
}

export default function PortalSiswaIzinCard({
  riwayatPengajuan,
  isAlumni,
  onGoIzin,
}: PortalSiswaIzinCardProps): React.JSX.Element {
  return (
    <section
      aria-label="Riwayat Pengajuan Izin"
      className={`${PORTAL_CARD_SHELL} overflow-hidden`}
    >
      <div className="px-5 py-4 border-b border-slate-100/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <BarChartDuotoneIcon className="w-5 h-5 shrink-0" />
          <h2 className="text-base sm:text-[17px] font-extrabold tracking-tight text-[#172554] truncate">
            Riwayat Pengajuan Izin
          </h2>
        </div>

        {!isAlumni && (
          <button
            type="button"
            onClick={onGoIzin}
            className="inline-flex items-center justify-center gap-1 rounded-full bg-[#EEF5FF] hover:bg-[#DCEAFE] px-3 py-1.5 text-xs font-semibold text-[#2563EB] transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.25} />
            <span>Ajukan baru</span>
          </button>
        )}
      </div>

      {riwayatPengajuan && riwayatPengajuan.length > 0 ? (
        <ul className="divide-y divide-slate-100/80 lg:max-h-[240px] lg:overflow-y-auto no-scrollbar">
          {riwayatPengajuan.map((item) => {
            const statusPill =
              item.status_pengajuan === "Disetujui"
                ? "bg-emerald-50 text-emerald-700"
                : item.status_pengajuan === "Ditolak"
                  ? "bg-rose-50 text-rose-700"
                  : "bg-amber-50 text-amber-700";
            return (
              <li
                key={item.id}
                className="px-5 py-3.5 flex items-start justify-between gap-3 hover:bg-[#F3F7FF]/50 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 flex-wrap text-xs sm:text-sm">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#172554]">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          item.jenis === "Sakit"
                            ? "bg-sky-500"
                            : "bg-violet-500"
                        }`}
                        aria-hidden="true"
                      />
                      {item.jenis}
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {item.tanggal_mulai} s/d {item.tanggal_selesai}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-slate-600 break-words line-clamp-2">
                    {item.alasan}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusPill}`}
                  >
                    {item.status_pengajuan}
                  </span>
                  {item.catatan_guru && (
                    <p className="text-[11px] text-slate-400 mt-1 max-w-[140px] truncate">
                      &ldquo;{item.catatan_guru}&rdquo;
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="py-7 px-5 flex flex-col items-center justify-center text-center gap-3">
          <EmptyIzinIllustration className="h-16 w-16 select-none pointer-events-none" />
          <p className="text-xs sm:text-[13.5px] font-medium text-[#1E3A5F]/75">
            Belum ada riwayat pengajuan izin.
          </p>
        </div>
      )}
    </section>
  );
}
