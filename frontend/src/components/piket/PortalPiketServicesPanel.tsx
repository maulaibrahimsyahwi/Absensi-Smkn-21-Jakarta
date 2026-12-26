import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Loader2, Wifi, WifiOff } from "lucide-react";
import {
  BriefcaseDuotoneIcon,
  CameraDuotoneIcon,
  EditDocBlueDuotoneIcon,
  ShieldWarningAmberDuotoneIcon,
  SignalAlertAmberDuotoneIcon,
  SignalGateEmeraldDuotoneIcon,
  ToolkitDuotoneIcon,
  UsersEmeraldDuotoneIcon,
} from "../siswa/StudentIcons";
import ConfirmSheet from "../ui/ConfirmSheet";
import { PIKET_CARD_SHELL } from "./portalPiketTypes";

export interface PortalPiketServicesPanelProps {
  modeDarurat: boolean;
  toleransiMenit: number;
  effectiveDeadline: string;
  togglingDarurat: boolean;
  showDaruratConfirm: boolean;
  selectedToleransi: number;
  onSelectToleransi: (menit: number) => void;
  onRequestToggleDarurat: () => void;
  onCloseDaruratConfirm: () => void;
  onExecuteToggleDarurat: () => void;
  onQuickChangeToleransi: (menit: number) => void;
  onOpenPresensiManual: () => void;
  onOpenDispensasiMassal: () => void;
  onOpenForceMajeure: () => void;
}

export default function PortalPiketServicesPanel({
  modeDarurat,
  toleransiMenit,
  effectiveDeadline,
  togglingDarurat,
  showDaruratConfirm,
  selectedToleransi,
  onSelectToleransi,
  onRequestToggleDarurat,
  onCloseDaruratConfirm,
  onExecuteToggleDarurat,
  onQuickChangeToleransi,
  onOpenPresensiManual,
  onOpenDispensasiMassal,
  onOpenForceMajeure,
}: PortalPiketServicesPanelProps): React.JSX.Element {
  return (
    <>
      <aside className="lg:col-span-5 space-y-5 min-w-0">
        <section
          aria-label="Penanganan Darurat dan Layanan"
          className={`${PIKET_CARD_SHELL} overflow-hidden`}
        >
          <div className="px-5 py-4 border-b border-slate-100/80 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <ToolkitDuotoneIcon className="w-[22px] h-[22px] shrink-0" />
              <h2 className="text-base sm:text-[17px] font-extrabold tracking-tight text-[#172554] truncate">
                Penanganan Darurat &amp; Layanan
              </h2>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold shrink-0 tabular-nums ${
                modeDarurat
                  ? "bg-[#FFF7E6] text-amber-800"
                  : "bg-[#E9FBF2] text-emerald-700"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  modeDarurat ? "bg-amber-500" : "bg-[#10B981]"
                }`}
              />
              {modeDarurat
                ? `Darurat +${toleransiMenit}m`
                : `${effectiveDeadline} WIB`}
            </span>
          </div>

          <div className="divide-y divide-slate-100/90">
            {/* Kontrol Cepat Mode Darurat Jaringan Gerbang */}
            <div
              className={`px-5 py-3.5 transition-colors ${
                modeDarurat ? "bg-[#FFFBEB]/80" : "bg-[#F8FBFF]/60"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {modeDarurat ? (
                    <SignalAlertAmberDuotoneIcon className="w-6 h-6 shrink-0" />
                  ) : (
                    <SignalGateEmeraldDuotoneIcon className="w-6 h-6 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#172554]">
                      Mode Darurat Jaringan
                    </p>
                    <p className="text-xs text-slate-500 truncate tabular-nums">
                      {modeDarurat
                        ? `Aktif +${toleransiMenit}m · batas ${effectiveDeadline} WIB`
                        : `Normal · batas masuk ${effectiveDeadline} WIB`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={togglingDarurat}
                  onClick={onRequestToggleDarurat}
                  className={`press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 shrink-0 ${
                    modeDarurat
                      ? "bg-white text-rose-600 border border-rose-200 hover:bg-rose-50 shadow-2xs"
                      : "bg-[#EEF5FF] text-[#2563EB] hover:bg-[#DCEAFE]"
                  }`}
                >
                  {togglingDarurat ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : modeDarurat ? (
                    <WifiOff className="w-3.5 h-3.5" />
                  ) : (
                    <Wifi className="w-3.5 h-3.5" />
                  )}
                  <span>{modeDarurat ? "Matikan" : "Aktifkan"}</span>
                </button>
              </div>

              {modeDarurat && (
                <div className="mt-2.5 pl-12 flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-semibold text-amber-800/80">
                    Durasi toleransi:
                  </span>
                  <div className="inline-flex rounded-full bg-white p-0.5 text-xs tabular-nums border border-amber-200/80 shadow-2xs">
                    {[15, 30, 45].map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={togglingDarurat}
                        onClick={() => onQuickChangeToleransi(m)}
                        className={`px-2.5 py-0.5 rounded-full font-bold transition-colors cursor-pointer ${
                          toleransiMenit === m
                            ? "bg-amber-500 text-white"
                            : "text-slate-600 hover:text-[#172554]"
                        }`}
                      >
                        +{m}m
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenPresensiManual}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F3F7FF]/60 transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <EditDocBlueDuotoneIcon className="w-6 h-6 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#172554]">
                    Presensi manual
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    Kamera/HP bermasalah atau dispensasi medis
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#2563EB] group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>

            <button
              type="button"
              onClick={onOpenDispensasiMassal}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F3F7FF]/60 transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <UsersEmeraldDuotoneIcon className="w-6 h-6 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#172554]">
                    Dispensasi massal
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    Delegasi lomba, OSIS, dan kegiatan resmi
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#2563EB] group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>

            <button
              type="button"
              onClick={onOpenForceMajeure}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F3F7FF]/60 transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <ShieldWarningAmberDuotoneIcon className="w-6 h-6 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#172554]">
                    Pemutihan force majeure
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    Hapus status terlambat akibat kendala massal
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#2563EB] group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>

            <Link
              to="/harian"
              className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F3F7FF]/60 transition-colors group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <CameraDuotoneIcon className="w-6 h-6 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#172554]">
                    Absensi kiosk
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    Mode scan wajah langsung di gerbang
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#2563EB] group-hover:translate-x-0.5 transition-all shrink-0" />
            </Link>

            <Link
              to="/manajemen-pkl"
              className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F3F7FF]/60 transition-colors group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <BriefcaseDuotoneIcon className="w-6 h-6 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#172554]">
                    Pantau PKL &amp; logbook
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    Logbook harian &amp; presensi GPS Kelas XII
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#2563EB] group-hover:translate-x-0.5 transition-all shrink-0" />
            </Link>
          </div>
        </section>
      </aside>

      <ConfirmSheet
        isOpen={showDaruratConfirm}
        onClose={onCloseDaruratConfirm}
        onConfirm={onExecuteToggleDarurat}
        loading={togglingDarurat}
        title={
          modeDarurat
            ? "Nonaktifkan Mode Darurat?"
            : "Aktifkan Mode Darurat Jaringan?"
        }
        subtitle={
          modeDarurat
            ? "Jadwal dan toleransi presensi akan kembali normal."
            : "Beri kompensasi waktu toleransi keterlambatan presensi siswa."
        }
        confirmLabel={modeDarurat ? "Ya, Kembalikan Normal" : "Aktifkan"}
        cancelLabel="Batal"
        danger={modeDarurat}
      >
        {modeDarurat ? (
          <p className="text-sm text-slate-600 leading-relaxed">
            Jam masuk dan aturan keterlambatan presensi gerbang sekolah akan
            diberlakukan normal kembali sesuai jadwal operasional.
          </p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-slate-600 leading-relaxed">
              Gunakan saat koneksi internet, WiFi gerbang, atau server
              bermasalah. Pilih toleransi keterlambatan tambahan bagi siswa yang
              presensi:
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[15, 30, 45].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onSelectToleransi(m)}
                  className={`py-2 px-3 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                    selectedToleransi === m
                      ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
                      : "bg-white hover:bg-slate-50 text-slate-700 border-slate-200"
                  }`}
                >
                  +{m} menit
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 bg-slate-50 rounded-md p-2.5 leading-relaxed">
              Siswa yang hadir dalam rentang toleransi ini tidak tercatat
              terlambat dan tidak terkena pengurangan poin kedisiplinan.
            </p>
          </div>
        )}
      </ConfirmSheet>
    </>
  );
}
