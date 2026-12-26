import React from "react";
import { ExternalLink, Loader2, Paperclip, Printer } from "lucide-react";
import {
  ClipboardQueueDuotoneIcon,
  EmptyQueueIllustration,
} from "../siswa/StudentIcons";
import {
  PIKET_APPROVE_BTN,
  PIKET_CARD_SHELL,
  PIKET_OUTLINE_BTN,
  extractHHMM,
  type PiketTab,
  type PiketTabOption,
  type QueueEntry,
  type SlipPiketItem,
} from "./portalPiketTypes";

export interface PortalPiketQueueSectionProps {
  activeTab: PiketTab;
  onChangeTab: (tab: PiketTab) => void;
  tabOptions: PiketTabOption[];
  showPiketLoader: boolean;
  totalActionCount: number;
  slipCount: number;
  recentIzin: SlipPiketItem[];
  filteredQueue: QueueEntry[];
  processingKey: string | null;
  onSelectSlip: (slip: SlipPiketItem) => void;
  onVerifikasiIzin: (
    id: number | string,
    aksi: "Disetujui" | "Ditolak",
  ) => void;
  onKonfirmasiPelanggaran: (
    id: number | string,
    tindakan: "setujui" | "tolak",
  ) => void;
}

export default function PortalPiketQueueSection({
  activeTab,
  onChangeTab,
  tabOptions,
  showPiketLoader,
  totalActionCount,
  slipCount,
  recentIzin,
  filteredQueue,
  processingKey,
  onSelectSlip,
  onVerifikasiIzin,
  onKonfirmasiPelanggaran,
}: PortalPiketQueueSectionProps): React.JSX.Element {
  const activeTabMeta =
    tabOptions.find((t) => t.key === activeTab) || tabOptions[0];

  const izinDot = (tipe: string) =>
    tipe === "Izin Masuk" ? "bg-amber-500" : "bg-blue-500";

  const renderTriageBody = (isMobileLayout: boolean) => {
    if (showPiketLoader && totalActionCount === 0 && slipCount === 0) {
      return (
        <div className="px-4 py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Memuat data meja piket...</span>
        </div>
      );
    }

    if (activeTab === "slip") {
      if (!recentIzin || recentIzin.length === 0) {
        return (
          <div className="px-5 py-9 flex flex-col items-center justify-center text-center gap-3">
            <EmptyQueueIllustration className="h-16 w-16 select-none pointer-events-none" />
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-[#172554]">
                Belum ada surat izin hari ini
              </p>
              <p className="text-xs text-slate-500">
                Siswa terlambat atau izin keluar kelas akan tercatat di sini.
              </p>
            </div>
          </div>
        );
      }

      return recentIzin.map((slip) => (
        <div
          key={slip.id}
          className={`px-5 py-3.5 flex ${
            isMobileLayout
              ? "flex-col gap-2.5"
              : "items-center justify-between gap-4"
          } hover:bg-[#F3F7FF]/60 transition-colors`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${izinDot(slip.tipe)}`}
                  aria-hidden
                />
                <span className="text-sm font-bold text-[#172554] truncate">
                  {slip.nama}
                </span>
                <span className="text-xs text-slate-500 shrink-0">
                  {slip.kelas}
                </span>
              </span>
              {slip.created_at && (
                <span className="text-xs text-slate-400 tabular-nums font-mono shrink-0">
                  {extractHHMM(slip.created_at)}
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-slate-600 mt-1 pl-4">
              {slip.tipe}
              {slip.jam_ke ? ` · Jam ke-${slip.jam_ke}` : ""}
            </p>
            {slip.alasan && (
              <p
                className={`text-xs text-slate-500 mt-0.5 pl-4 ${
                  isMobileLayout ? "break-words" : "truncate"
                }`}
              >
                {slip.alasan}
              </p>
            )}
          </div>
          <div className="shrink-0 pl-4 lg:pl-0">
            <button
              type="button"
              onClick={() => onSelectSlip(slip)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full bg-[#EEF5FF] hover:bg-[#DCEAFE] px-3.5 py-1.5 text-xs font-semibold text-[#2563EB] transition-colors cursor-pointer ${
                isMobileLayout ? "w-full py-2" : ""
              }`}
              title="Lihat atau cetak lembar surat izin"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isMobileLayout ? "Lihat / Cetak Slip" : "Slip"}</span>
            </button>
          </div>
        </div>
      ));
    }

    if (filteredQueue.length === 0) {
      return (
        <div className="px-5 py-9 flex flex-col items-center justify-center text-center gap-3">
          <EmptyQueueIllustration className="h-16 w-16 select-none pointer-events-none" />
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-[#172554]">Antrean bersih</p>
            <p className="text-xs text-slate-500">
              Tidak ada berkas yang menunggu tindakan pada kategori ini.
            </p>
          </div>
        </div>
      );
    }

    return filteredQueue.map((item) => {
      const busy = processingKey === item.key;
      return (
        <div
          key={item.key}
          className={`px-5 py-3.5 flex ${
            isMobileLayout
              ? "flex-col gap-3"
              : "items-center justify-between gap-4"
          } hover:bg-[#F3F7FF]/60 transition-colors`}
        >
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${item.dot}`}
                  aria-hidden
                />
                <span className="text-sm font-bold text-[#172554] truncate">
                  {item.nama}
                </span>
                <span className="text-xs text-slate-500 shrink-0">
                  {item.kelas}
                </span>
              </span>
              {item.waktu && (
                <span className="text-xs text-slate-400 tabular-nums font-mono shrink-0">
                  {item.waktu}
                </span>
              )}
            </div>
            <p className="text-xs font-semibold text-[#172554]/85 pl-4">
              {item.label}
            </p>
            <p
              className={`text-xs text-slate-500 pl-4 ${
                isMobileLayout ? "break-words" : "truncate"
              }`}
            >
              {item.detail}
            </p>
            {(item.subDetail || item.attachmentUrl) && (
              <div className="pl-4 flex items-center gap-3 flex-wrap pt-0.5">
                {item.subDetail && !item.attachmentUrl && (
                  <span className="text-xs text-slate-400 italic truncate">
                    {item.subDetail}
                  </span>
                )}
                {item.attachmentUrl && (
                  <a
                    href={item.attachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline"
                  >
                    <Paperclip className="w-3 h-3" />
                    <span>Lihat surat bukti</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </div>

          <div
            className={
              isMobileLayout
                ? "grid grid-cols-2 gap-2 pl-4"
                : "flex items-center gap-2 shrink-0"
            }
          >
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                item.type === "izin"
                  ? onVerifikasiIzin(item.rawId, "Ditolak")
                  : onKonfirmasiPelanggaran(item.rawId, "tolak")
              }
              className={`${PIKET_OUTLINE_BTN} ${isMobileLayout ? "py-2" : ""}`}
            >
              Tolak
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                item.type === "izin"
                  ? onVerifikasiIzin(item.rawId, "Disetujui")
                  : onKonfirmasiPelanggaran(item.rawId, "setujui")
              }
              className={`${PIKET_APPROVE_BTN} ${isMobileLayout ? "py-2" : ""}`}
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                "Setujui"
              )}
            </button>
          </div>
        </div>
      );
    });
  };

  return (
    <section
      aria-label="Antrean Meja Piket"
      className={`${PIKET_CARD_SHELL} overflow-hidden`}
    >
      <div className="px-5 pt-5 pb-4 space-y-3.5 border-b border-slate-100/80">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClipboardQueueDuotoneIcon className="w-[22px] h-[22px] shrink-0" />
            <h2 className="text-base sm:text-[17px] font-extrabold tracking-tight text-[#172554] truncate">
              Antrean Meja Piket
            </h2>
          </div>

          <span className="inline-flex items-center rounded-full bg-[#EEF5FF] px-3 py-1 text-xs font-bold tabular-nums text-[#2563EB] shrink-0">
            {activeTabMeta.count} item
          </span>
        </div>

        {/* Mobile (< lg): 2x2 Selectable Pastel Tiles (ergonomis untuk layar HP) */}
        <div className="grid grid-cols-2 gap-2.5 lg:hidden">
          {tabOptions.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onChangeTab(tab.key)}
                className={`rounded-2xl p-3 text-left transition-all cursor-pointer ${
                  isActive
                    ? "bg-[#EEF5FF] ring-2 ring-[#2563EB]/25"
                    : "bg-[#F7FAFF] hover:bg-[#EEF5FF]/70"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-xs font-bold truncate ${
                      isActive ? "text-[#2563EB]" : "text-[#172554]"
                    }`}
                  >
                    {tab.label}
                  </span>
                  <span className="text-base font-extrabold tabular-nums text-[#172554] leading-none">
                    {tab.count}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5 truncate">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${tab.dot}`}
                    aria-hidden
                  />
                  <span className="truncate">{tab.sub}</span>
                </p>
              </button>
            );
          })}
        </div>

        {/* Desktop (lg+): Soft Pill Tab Selector */}
        <div className="hidden lg:flex items-center gap-2 flex-wrap">
          {tabOptions.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onChangeTab(tab.key)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? "bg-[#2563EB] text-white shadow-[0_6px_14px_rgba(37,99,235,0.24)]"
                    : "bg-[#F4F8FF] text-[#172554]/80 hover:bg-[#EAF2FF] hover:text-[#2563EB]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`tabular-nums px-1.5 py-0.5 rounded-full text-[11px] leading-none ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-white text-[#172554]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="divide-y divide-slate-100/90 lg:hidden">
        {renderTriageBody(true)}
      </div>
      <div className="hidden lg:block divide-y divide-slate-100/90">
        {renderTriageBody(false)}
      </div>
    </section>
  );
}
