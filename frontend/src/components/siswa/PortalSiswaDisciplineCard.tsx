import React from "react";
import { ChevronRight } from "lucide-react";
import { getKategoriPelanggaran } from "../../data/pelanggaranData";
import type { Pelanggaran } from "../../types/pelanggaran";
import { BookOpenDuotoneIcon, TrophyGoldDuotoneIcon } from "./StudentIcons";
import { PORTAL_CARD_SHELL } from "./portalSiswaTypes";

export interface PortalSiswaDisciplineCardProps {
  pelanggaranList: Pelanggaran[];
  totalPoinPelanggaran: number;
  totalPoinPrestasi: number;
  netPoinKedisiplinan: number;
  statusPembinaanLabel: string;
  onOpenAll: () => void;
  onSelectPelanggaran: (item: Pelanggaran) => void;
}

export default function PortalSiswaDisciplineCard({
  pelanggaranList,
  totalPoinPelanggaran,
  totalPoinPrestasi,
  netPoinKedisiplinan,
  statusPembinaanLabel,
  onOpenAll,
  onSelectPelanggaran,
}: PortalSiswaDisciplineCardProps): React.JSX.Element {
  const spBarWidth = Math.min(100, Math.max(0, netPoinKedisiplinan));
  const spBarColor =
    netPoinKedisiplinan >= 100
      ? "bg-[#F43F5E]"
      : netPoinKedisiplinan >= 50
        ? "bg-[#F43F5E]"
        : netPoinKedisiplinan >= 30
          ? "bg-[#F59E0B]"
          : "bg-[#10B981]";

  const disciplineBannerTone =
    netPoinKedisiplinan >= 50
      ? "bg-[#FFF0F2] text-rose-900"
      : netPoinKedisiplinan >= 30
        ? "bg-[#FFF7E6] text-amber-900"
        : "bg-[#E9FBF2] text-[#172554]";

  const recentPelanggaran = pelanggaranList.slice(0, 2);

  return (
    <section
      id="buku-kedisiplinan"
      aria-label="Buku Saku Kedisiplinan"
      className={`${PORTAL_CARD_SHELL} overflow-hidden scroll-mt-20`}
    >
      <div className="px-5 pt-5 pb-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpenDuotoneIcon className="w-[22px] h-[22px] shrink-0" />
            <h2 className="text-base sm:text-[17px] font-extrabold tracking-tight text-[#172554] truncate">
              Buku Saku Kedisiplinan
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenAll}
            className="inline-flex items-center justify-center rounded-full bg-[#EEF5FF] hover:bg-[#DCEAFE] px-3 py-1.5 text-xs font-semibold text-[#2563EB] transition-colors cursor-pointer shrink-0"
          >
            Lihat semua
          </button>
        </div>

        {/* Skor Poin Bersih */}
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span
              className={`text-3xl sm:text-[36px] font-extrabold tabular-nums tracking-tight leading-none ${
                netPoinKedisiplinan >= 50
                  ? "text-[#F43F5E]"
                  : netPoinKedisiplinan >= 30
                    ? "text-[#F59E0B]"
                    : "text-[#172554]"
              }`}
            >
              {netPoinKedisiplinan}
            </span>
            <span className="text-xs sm:text-sm font-medium text-slate-600">
              Poin Bersih ·{" "}
              <strong className="font-bold text-[#172554]">
                {statusPembinaanLabel}
              </strong>
            </span>
          </div>
          <p className="text-xs font-medium text-slate-500 tabular-nums">
            {totalPoinPelanggaran} Pelanggaran ·{" "}
            <span
              className={
                totalPoinPrestasi > 0 ? "text-emerald-700 font-semibold" : ""
              }
            >
              {totalPoinPrestasi} Prestasi
            </span>
          </p>
        </div>

        {/* Indikator Progres Kedisiplinan */}
        <div className="space-y-1.5">
          <div className="relative h-2 rounded-full bg-[#E8EFFB] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${spBarColor}`}
              style={{
                width: `${Math.max(spBarWidth, netPoinKedisiplinan > 0 ? 8 : 0)}%`,
              }}
            />
          </div>
          <div className="flex justify-between text-[11px] font-medium text-slate-500 tabular-nums">
            <span>0</span>
            <span>30 - SP 1</span>
            <span>50 - SP 2</span>
            <span>100 - SP 3</span>
          </div>
        </div>

        {/* Strip Tingkat Kedisiplinan */}
        <div
          className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs ${disciplineBannerTone}`}
        >
          <TrophyGoldDuotoneIcon className="w-[18px] h-[18px] shrink-0" />
          <span className="leading-snug">
            Status pembinaan:{" "}
            <strong className="font-bold">{statusPembinaanLabel}</strong>
          </span>
        </div>
      </div>

      {/* Catatan Pelanggaran / Prestasi Terbaru */}
      {recentPelanggaran.length > 0 ? (
        <ul className="divide-y divide-slate-100/90 border-t border-slate-100/80">
          {recentPelanggaran.map((item) => {
            const isPrestasi = item.kategori === "Prestasi";
            const kat = getKategoriPelanggaran(item.poin);
            const isPending = item.status_verifikasi === "Menunggu Konfirmasi";
            const isRejected = item.status_verifikasi === "Ditolak";
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectPelanggaran(item)}
                  className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F3F7FF]/60 transition-colors cursor-pointer group"
                >
                  <div className="min-w-0 space-y-0.5 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          isPrestasi ? "bg-[#10B981]" : "bg-[#F43F5E]"
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={`text-xs font-extrabold tabular-nums ${
                          isPrestasi ? "text-emerald-700" : "text-[#172554]"
                        }`}
                      >
                        {isPrestasi ? `${item.poin} Poin` : `${item.poin} Poin`}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {isPrestasi ? "Prestasi" : kat.label}
                      </span>
                      {isPending && (
                        <span className="text-[11px] text-amber-700 font-semibold">
                          · Menunggu
                        </span>
                      )}
                      {isRejected && (
                        <span className="text-[11px] text-rose-600 font-semibold">
                          · Ditolak
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-[#172554] truncate">
                      {item.jenis_pelanggaran}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums truncate">
                      {item.nama_penanggung_jawab} ·{" "}
                      {item.tanggal_waktu_formatted}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#2563EB] group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="border-t border-slate-100/80 py-6 px-5 text-center text-xs text-slate-500">
          Belum ada catatan pelanggaran.
        </div>
      )}
    </section>
  );
}
