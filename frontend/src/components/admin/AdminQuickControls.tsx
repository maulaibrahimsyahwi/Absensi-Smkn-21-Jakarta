import React from "react";
import { AlertTriangle, XCircle } from "lucide-react";
import {
  ToolkitDuotoneIcon,
  LaptopPjjDuotoneIcon,
  CalendarCheckDuotoneIcon,
  LayersClassDuotoneIcon,
  DatabaseBackupDuotoneIcon,
  CheckEmeraldDuotoneIcon,
  BiometricEmeraldDuotoneIcon,
} from "../ui/ThemeIcons";
import { IdleTimeoutOption } from "../../utils/idleTimeout";

export interface HealthSummaryInfo {
  status: string;
  dbStatus: string;
  dbLatencyMs: number | null;
  aiStatus: string;
  checkedAt?: string;
}

export interface AdminQuickControlsProps {
  isPjjActive: boolean;
  jadwalText: string;
  totalRombel: number;
  healthInfo: HealthSummaryInfo | null;
  idleTimeoutMinutes: IdleTimeoutOption;
  onOpenPjj: () => void;
  onOpenJadwal: () => void;
  onOpenKelas: () => void;
  onOpenBackup: () => void;
  onOpenStorage: () => void;
  onOpenIdleSecurity: () => void;
}

export default function AdminQuickControls({
  isPjjActive,
  jadwalText,
  totalRombel,
  healthInfo,
  idleTimeoutMinutes,
  onOpenPjj,
  onOpenJadwal,
  onOpenKelas,
  onOpenBackup,
  onOpenStorage,
  onOpenIdleSecurity,
}: AdminQuickControlsProps): React.JSX.Element {
  const dbHealthy = healthInfo?.dbStatus === "connected";
  const dbChecked = Boolean(healthInfo);
  const aiReady = healthInfo?.aiStatus === "ready";
  const overallState: "normal" | "warning" | "critical" = !dbChecked
    ? "normal"
    : !dbHealthy
      ? "critical"
      : !aiReady
        ? "warning"
        : "normal";

  return (
    <div className="flex-1 flex flex-col gap-4 min-w-0">
      {/* Status & Kontrol Cepat Card */}
      <section className="flex-1 flex flex-col rounded-[22px] border border-white/95 bg-white shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100/80 flex items-center gap-2.5">
          <h2 className="text-[15px] sm:text-base font-extrabold text-[#172554]">
            Status &amp; Kontrol Cepat
          </h2>
        </div>

        <div className="flex-1 flex flex-col divide-y divide-slate-100/90 text-xs">
          {/* 1. Mode Daring (PJJ) */}
          <div className="flex-1 px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F3F7FF]/50 transition-colors">
            <div className="flex items-center gap-3 min-w-0">
              <LaptopPjjDuotoneIcon className="w-6 h-6 shrink-0" />
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[#172554] truncate">
                  Mode Daring (PJJ)
                </p>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {isPjjActive
                    ? "Mode daring aktif hari ini"
                    : "Seluruh kelas PTM normal"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenPjj}
              aria-label="Atur Mode Daring PJJ"
              title="Buka pengaturan Mode PJJ"
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer ${
                isPjjActive ? "bg-[#2563EB]" : "bg-slate-200 hover:bg-slate-300"
              }`}
            >
              <span
                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
                  isPjjActive ? "translate-x-[22px]" : "translate-x-[3px]"
                }`}
              />
            </button>
          </div>

          {/* 2. Jadwal & Semester */}
          <div className="flex-1 px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F3F7FF]/50 transition-colors">
            <div className="flex items-center gap-3 min-w-0">
              <CalendarCheckDuotoneIcon className="w-6 h-6 shrink-0" />
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[#172554] truncate">
                  Jadwal &amp; Semester
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums truncate mt-0.5">
                  {jadwalText}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenJadwal}
              className="px-3 py-1.5 rounded-full bg-[#EEF5FF] hover:bg-[#DCEAFE] text-[#2563EB] font-bold transition-colors cursor-pointer shrink-0"
            >
              Atur
            </button>
          </div>

          {/* 3. Kelas & Jurusan */}
          <div className="flex-1 px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F3F7FF]/50 transition-colors">
            <div className="flex items-center gap-3 min-w-0">
              <LayersClassDuotoneIcon className="w-6 h-6 shrink-0" />
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[#172554] truncate">
                  Kelas &amp; Jurusan
                </p>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {totalRombel > 0
                    ? `${totalRombel} rombel aktif terdaftar`
                    : "Kelola rombel & jurusan"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenKelas}
              className="px-3 py-1.5 rounded-full bg-[#EEF5FF] hover:bg-[#DCEAFE] text-[#2563EB] font-bold transition-colors cursor-pointer shrink-0"
            >
              Kelola
            </button>
          </div>

          {/* 4. Pemeliharaan Data */}
          <div className="flex-1 px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 hover:bg-[#F3F7FF]/50 transition-colors">
            <div className="flex items-center gap-3 min-w-0">
              <DatabaseBackupDuotoneIcon className="w-6 h-6 shrink-0" />
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[#172554] truncate">
                  Pemeliharaan Data
                </p>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  Backup basis data &amp; log
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              <button
                type="button"
                onClick={onOpenBackup}
                className="px-3 py-1.5 rounded-full bg-[#EEF5FF] hover:bg-[#DCEAFE] text-[#2563EB] font-bold transition-colors cursor-pointer"
              >
                Backup
              </button>
              <button
                type="button"
                onClick={onOpenStorage}
                className="px-3 py-1.5 rounded-full bg-[#F3F7FF] hover:bg-[#EAF2FF] text-[#172554] font-semibold transition-colors cursor-pointer"
              >
                Storage
              </button>
            </div>
          </div>

          {/* 5. Status Database */}
          <div className="flex-1 px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {!dbChecked || dbHealthy ? (
                <CheckEmeraldDuotoneIcon className="w-6 h-6 shrink-0" />
              ) : (
                <span className="grid h-6 w-6 place-items-center rounded-full bg-rose-100 text-rose-600 shrink-0">
                  <XCircle className="w-4 h-4" />
                </span>
              )}
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[#172554] truncate">
                  Status Database
                </p>
                <p
                  className={`text-[11px] font-semibold tabular-nums truncate mt-0.5 ${
                    !dbChecked
                      ? "text-slate-400"
                      : dbHealthy
                        ? "text-emerald-600"
                        : "text-rose-600"
                  }`}
                >
                  {!dbChecked
                    ? "Memeriksa koneksi..."
                    : dbHealthy
                      ? `Sehat${healthInfo?.dbLatencyMs !== null && healthInfo?.dbLatencyMs !== undefined ? ` · ${healthInfo.dbLatencyMs}ms` : ""}`
                      : "Gangguan koneksi"}
                </p>
              </div>
            </div>
            <svg
              viewBox="0 0 72 24"
              fill="none"
              aria-hidden="true"
              className="w-[68px] h-6 shrink-0"
            >
              <path
                d="M2 18 C12 18, 16 12, 26 14 C36 16, 44 8, 54 10 C62 12, 66 5, 70 5"
                stroke={!dbChecked || dbHealthy ? "#10B981" : "#EF4444"}
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>

          {/* 6. AI Wajah */}
          <div className="flex-1 px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <BiometricEmeraldDuotoneIcon className="w-6 h-6 shrink-0" />
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[#172554] truncate">
                  Pengenalan Wajah
                </p>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {!dbChecked
                    ? "Memeriksa model..."
                    : aiReady
                      ? "Siap digunakan"
                      : "Mode terbatas"}
                </p>
              </div>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                !dbChecked
                  ? "bg-slate-100 text-slate-500"
                  : aiReady
                    ? "bg-[#E9FBF2] text-emerald-700"
                    : "bg-[#FFF7E6] text-amber-800"
              }`}
            >
              {!dbChecked ? "Cek..." : aiReady ? "Aktif" : "Terbatas"}
            </span>
          </div>
        </div>
      </section>

      {/* Bottom System Health Banner Card */}
      <section
        aria-label="Status Kesehatan Sistem"
        className={`rounded-[22px] border border-white/95 p-4 shadow-[0_10px_28px_rgba(37,99,235,0.06),0_1px_2px_rgba(15,23,42,0.03)] flex items-center gap-3.5 ${
          overallState === "critical"
            ? "bg-gradient-to-r from-[#FFF1F3] to-[#FFE4E8]"
            : overallState === "warning"
              ? "bg-gradient-to-r from-[#FFF8EB] to-[#FEF3C7]/70"
              : "bg-gradient-to-r from-[#EEFBF4] via-[#F6FAFF] to-[#ECF3FF]"
        }`}
      >
        {overallState === "critical" ? (
          <span className="w-10 h-10 rounded-full grid place-items-center bg-[#F43F5E] text-white shrink-0">
            <XCircle className="w-5 h-5" />
          </span>
        ) : overallState === "warning" ? (
          <span className="w-10 h-10 rounded-full grid place-items-center bg-[#F59E0B] text-white shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </span>
        ) : (
          <CheckEmeraldDuotoneIcon className="w-10 h-10 shrink-0" />
        )}

        <div className="min-w-0">
          <p className="text-sm font-extrabold text-[#172554] leading-tight">
            {overallState === "critical"
              ? "Gangguan Koneksi Sistem"
              : overallState === "warning"
                ? "Layanan Berjalan Terbatas"
                : "Sistem Berjalan Normal"}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums truncate">
            {healthInfo?.checkedAt
              ? `Terakhir diperbarui: ${healthInfo.checkedAt}`
              : "Memantau kesehatan layanan..."}
          </p>
        </div>
      </section>
    </div>
  );
}
