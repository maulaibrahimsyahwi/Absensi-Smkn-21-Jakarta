import React from "react";
import { Check, Clock, Laptop, Lock } from "lucide-react";
import {
  AlpaRoseDuotoneIcon,
  BarChartDuotoneIcon,
  CalendarCheckDuotoneIcon,
  CameraFilledIcon,
  ClockAmberDuotoneIcon,
  IzinPurpleDuotoneIcon,
  SakitBlueDuotoneIcon,
} from "./StudentIcons";
import { AttendanceRing, StatNumber } from "./PortalSiswaPrimitives";
import {
  PORTAL_CARD_SHELL,
  PORTAL_SOLID_BTN,
  type MorningWindowInfo,
  type PresensiTodayStatus,
  type RekapStatistik,
  type WibNowParts,
} from "./portalSiswaTypes";

export interface PortalSiswaAttendanceSectionProps {
  isAlumni: boolean;
  isBiometricRegistered: boolean;
  todayPresensi: PresensiTodayStatus | null;
  stat: RekapStatistik;
  alpaCount: number;
  totalRecordedDays: number;
  attendancePct: number | null;
  semesterLabel: string;
  morningWindow: MorningWindowInfo;
  wibNow: WibNowParts;
  onGoPresensi: () => void;
}

export default function PortalSiswaAttendanceSection({
  isAlumni,
  isBiometricRegistered,
  todayPresensi,
  stat,
  alpaCount,
  totalRecordedDays,
  attendancePct,
  semesterLabel,
  morningWindow,
  wibNow,
  onGoPresensi,
}: PortalSiswaAttendanceSectionProps): React.JSX.Element {
  const attendanceTimeLabel = todayPresensi?.data?.waktu
    ? `Pada ${todayPresensi.data.waktu.slice(0, 5)} WIB`
    : wibNow.dateLabel;

  const statCards = [
    {
      label: "Tepat Waktu",
      value: stat.tepat_waktu,
      icon: CalendarCheckDuotoneIcon,
      cardCls: "bg-[#EEF5FF]",
      colSpan: "",
    },
    {
      label: "Terlambat",
      value: stat.terlambat,
      icon: ClockAmberDuotoneIcon,
      cardCls: "bg-[#FFF7E8]",
      colSpan: "",
    },
    {
      label: "Sakit",
      value: stat.sakit,
      icon: SakitBlueDuotoneIcon,
      cardCls: "bg-[#EDF5FF]",
      colSpan: "",
    },
    {
      label: "Izin",
      value: stat.izin,
      icon: IzinPurpleDuotoneIcon,
      cardCls: "bg-[#F3EEFF]",
      colSpan: "",
    },
    {
      label: "Alpa",
      value: alpaCount,
      icon: AlpaRoseDuotoneIcon,
      cardCls: "bg-[#FFEFF2]",
      colSpan: "col-span-2 sm:col-span-1",
    },
  ];

  return (
    <>
      {/* A. Status Presensi Hari Ini */}
      {!isAlumni && (
        <section
          aria-label="Status Presensi Hari Ini"
          className={`${PORTAL_CARD_SHELL} p-5 sm:p-6 space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <CalendarCheckDuotoneIcon className="w-[22px] h-[22px] shrink-0" />
              <div className="min-w-0">
                <h2 className="text-base sm:text-[17px] font-extrabold tracking-tight text-[#172554] truncate">
                  Status Presensi Hari Ini
                </h2>
                {todayPresensi?.is_pjj && (
                  <p className="text-xs font-semibold text-[#2563EB] flex items-center gap-1 mt-0.5">
                    <Laptop className="w-3.5 h-3.5 shrink-0" />
                    <span>Mode Daring (PJJ) Aktif</span>
                  </p>
                )}
              </div>
            </div>

            {/* Tombol Presensi Wajah khusus Desktop (>= lg); HP & Tablet sudah tersedia di BottomNav */}
            <div className="hidden lg:block shrink-0">
              <button
                type="button"
                onClick={onGoPresensi}
                className={`press ${PORTAL_SOLID_BTN} h-10 ${
                  !isBiometricRegistered ? "opacity-65" : ""
                }`}
              >
                {isBiometricRegistered ? (
                  <CameraFilledIcon className="w-4 h-4 shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {todayPresensi?.is_pjj ? "Presensi PJJ" : "Presensi Wajah"}
                </span>
              </button>
            </div>
          </div>

          {todayPresensi?.already_attended ? (
            <div className="relative overflow-hidden rounded-[18px] bg-gradient-to-r from-[#EEFBF4] via-[#F6FAFF] to-[#ECF3FF] px-5 py-4">
              {/* Aksen Gelombang Lembut di Pojok Kanan Bawah */}
              <svg
                aria-hidden="true"
                viewBox="0 0 240 90"
                className="pointer-events-none absolute right-0 bottom-0 h-20 w-52 select-none opacity-75"
                preserveAspectRatio="none"
              >
                <path
                  d="M35 90 C85 88, 122 52, 168 38 C200 28, 224 12, 240 0 L240 90 Z"
                  fill="#DBEAFE"
                />
              </svg>

              <div className="relative z-10 grid grid-cols-1 sm:grid-cols-[1.15fr_auto_0.9fr_auto_0.75fr] items-center gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="grid h-12 w-12 place-items-center rounded-full bg-[#10B981] text-white shadow-[0_6px_16px_rgba(16,185,129,0.28)] shrink-0">
                    <Check className="w-6 h-6" strokeWidth={2.75} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-lg sm:text-[20px] font-extrabold tracking-tight text-[#10B981] leading-tight">
                      {todayPresensi.data?.status || "Hadir"}
                    </p>
                    <p className="text-xs sm:text-[13px] font-medium text-slate-500 tabular-nums mt-0.5">
                      {attendanceTimeLabel}
                    </p>
                  </div>
                </div>

                <div className="hidden sm:block h-11 w-px bg-[#DCE7F7]" />

                <div className="flex sm:flex-col items-baseline sm:items-center justify-between sm:justify-center gap-1 text-left sm:text-center">
                  <p className="text-xl sm:text-[24px] font-extrabold tabular-nums tracking-tight text-[#172554] leading-none">
                    {stat.total_hadir}/
                    {Math.max(totalRecordedDays, stat.total_hadir || 1)}
                  </p>
                  <p className="text-xs font-medium text-slate-500">
                    Hari Hadir
                  </p>
                </div>

                <div className="hidden sm:block h-11 w-px bg-[#DCE7F7]" />

                <div className="flex items-center sm:justify-center gap-3 shrink-0">
                  <AttendanceRing pct={attendancePct ?? 100} />
                  <div className="sm:hidden">
                    <p className="text-xs font-bold text-[#172554]">
                      Rasio Kehadiran
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {semesterLabel}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-[18px] bg-gradient-to-r from-[#F4F8FF] via-[#F7FAFF] to-[#ECF3FF] px-5 py-4 space-y-3.5">
              <svg
                aria-hidden="true"
                viewBox="0 0 240 90"
                className="pointer-events-none absolute right-0 bottom-0 h-20 w-52 select-none opacity-65"
                preserveAspectRatio="none"
              >
                <path
                  d="M35 90 C85 88, 122 52, 168 38 C200 28, 224 12, 240 0 L240 90 Z"
                  fill="#DBEAFE"
                />
              </svg>

              <div className="relative z-10 grid grid-cols-1 sm:grid-cols-[1.25fr_auto_0.85fr_auto_0.75fr] items-center gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`grid h-12 w-12 place-items-center rounded-full shrink-0 ${
                      todayPresensi?.is_pjj
                        ? "bg-[#2563EB] text-white shadow-[0_6px_16px_rgba(37,99,235,0.24)]"
                        : morningWindow.isPastCutoff
                          ? "bg-rose-100 text-[#F43F5E]"
                          : "bg-amber-100 text-[#F59E0B]"
                    }`}
                  >
                    {todayPresensi?.is_pjj ? (
                      <Laptop className="w-5 h-5" strokeWidth={2.2} />
                    ) : (
                      <Clock className="w-6 h-6" strokeWidth={2.2} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-base sm:text-lg font-extrabold tracking-tight text-[#172554] leading-tight">
                      Belum Presensi
                    </p>
                    <p className="text-xs font-medium text-slate-500 mt-0.5 leading-snug">
                      {todayPresensi?.is_pjj
                        ? todayPresensi.pjj_info ||
                          "Presensi wajah PJJ aktif dari rumah."
                        : morningWindow.headline}
                    </p>
                    {todayPresensi?.mode_darurat && (
                      <p className="text-[11px] text-amber-700 font-semibold mt-0.5">
                        Mode darurat jaringan aktif — toleransi diperpanjang.
                      </p>
                    )}
                  </div>
                </div>

                <div className="hidden sm:block h-11 w-px bg-[#DCE7F7]" />

                <div className="flex sm:flex-col items-baseline sm:items-center justify-between sm:justify-center gap-1 text-left sm:text-center">
                  <p className="text-xl sm:text-[24px] font-extrabold tabular-nums tracking-tight text-[#172554] leading-none">
                    {stat.total_hadir}/{Math.max(totalRecordedDays, 1)}
                  </p>
                  <p className="text-xs font-medium text-slate-500">
                    Hari Hadir
                  </p>
                </div>

                <div className="hidden sm:block h-11 w-px bg-[#DCE7F7]" />

                <div className="flex items-center sm:justify-center gap-3 shrink-0">
                  <AttendanceRing pct={attendancePct ?? 0} />
                  <div className="sm:hidden">
                    <p className="text-xs font-bold text-[#172554]">
                      Rasio Kehadiran
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {semesterLabel}
                    </p>
                  </div>
                </div>
              </div>

              {/* Garis Progres Jendela Presensi Pagi */}
              <div className="relative z-10 space-y-1.5 pt-1 border-t border-[#DCE7F7]/70">
                <div className="h-1.5 rounded-full bg-[#DCE7F7]/80 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      morningWindow.isPastCutoff
                        ? "bg-[#F43F5E]"
                        : "bg-[#2563EB]"
                    }`}
                    style={{ width: `${morningWindow.pct}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>{morningWindow.bukaStr} Dibuka</span>
                  <span className="font-bold text-[#172554]">
                    {wibNow.hhmm} WIB
                  </span>
                  <span>{morningWindow.batasStr} Batas</span>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* B. Kehadiran Semester (5 Kartu Statistik Pastel Tanpa Garis Kaku) */}
      <section
        aria-label={`Kehadiran ${semesterLabel}`}
        className={`${PORTAL_CARD_SHELL} p-5 sm:p-6 space-y-4`}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <BarChartDuotoneIcon className="w-[22px] h-[22px] shrink-0" />
            <h2 className="text-base sm:text-[17px] font-extrabold tracking-tight text-[#172554] truncate">
              Kehadiran {semesterLabel}
            </h2>
          </div>

          {attendancePct !== null && (
            <span className="inline-flex items-center rounded-full bg-[#EEF5FF] px-3.5 py-1.5 text-xs font-bold tabular-nums text-[#2563EB]">
              {attendancePct}% hadir · {totalRecordedDays} hari
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {statCards.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className={`rounded-2xl px-3.5 py-3.5 transition-transform duration-150 hover:-translate-y-0.5 ${item.cardCls} ${item.colSpan}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span className="text-xs font-semibold text-[#172554]/85 truncate">
                    {item.label}
                  </span>
                </div>
                <p className="mt-3 text-[26px] sm:text-[28px] font-extrabold tabular-nums tracking-tight text-[#172554] leading-none">
                  <StatNumber value={item.value} />
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
