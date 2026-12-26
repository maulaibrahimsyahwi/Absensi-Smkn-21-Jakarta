import React from "react";
import { Link } from "react-router-dom";
import {
  BarChartDuotoneIcon,
  ClipboardAlertRoseDuotoneIcon,
  ClockAmberDuotoneIcon,
  InboxWaitDuotoneIcon,
  SlipTicketDuotoneIcon,
} from "../siswa/StudentIcons";
import { PIKET_CARD_SHELL, type SummaryDataPiket } from "./portalPiketTypes";

function PiketMiniSparkline({
  color,
  fillId,
  points,
}: {
  color: string;
  fillId: string;
  points: string;
}): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 110 38"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none shrink-0 w-[62px] sm:w-[68px] h-[26px] opacity-90"
    >
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={`${points} L110 38 L0 38 Z`} fill={`url(#${fillId})`} />
      <path
        d={points}
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface PortalPiketSummarySectionProps {
  summaryData: SummaryDataPiket;
  izinCount: number;
  catatanCount: number;
}

export default function PortalPiketSummarySection({
  summaryData,
  izinCount,
  catatanCount,
}: PortalPiketSummarySectionProps): React.JSX.Element {
  const summaryTiles = [
    {
      label: "Terlambat",
      value: summaryData.total_terlambat_hari_ini,
      to: "/dashboard?tab=riwayat_harian",
      bg: "bg-[#FFF7E8]",
      icon: ClockAmberDuotoneIcon,
      sparkColor: "#F59E0B",
      sparkId: "piket-spark-terlambat",
      points:
        summaryData.total_terlambat_hari_ini > 0
          ? "M2 28 C18 22, 30 27, 46 18 C62 10, 76 20, 92 12 C100 9, 104 8, 108 6"
          : "M2 27 C20 26, 38 22, 58 25 C76 28, 92 24, 108 25",
      valueCls: "text-[#172554]",
    },
    {
      label: "Slip Terbit",
      value: summaryData.total_izin_hari_ini,
      to: "/piket",
      bg: "bg-[#EEF5FF]",
      icon: SlipTicketDuotoneIcon,
      sparkColor: "#2563EB",
      sparkId: "piket-spark-slip",
      points:
        summaryData.total_izin_hari_ini > 0
          ? "M2 30 C16 26, 28 20, 44 23 C60 26, 74 13, 90 15 C98 16, 103 9, 108 7"
          : "M2 28 C22 25, 42 27, 64 24 C82 22, 96 25, 108 24",
      valueCls: "text-[#172554]",
    },
    {
      label: "Izin Tunggu",
      value: izinCount,
      to: "/dashboard?tab=verifikasi_izin",
      bg: "bg-[#F3EEFF]",
      icon: InboxWaitDuotoneIcon,
      sparkColor: "#7C3AED",
      sparkId: "piket-spark-izin",
      points:
        izinCount > 0
          ? "M2 27 C18 29, 32 17, 50 22 C66 26, 78 13, 92 15 C100 16, 104 9, 108 8"
          : "M2 27 C24 24, 46 28, 68 24 C86 21, 98 25, 108 24",
      valueCls: izinCount > 0 ? "text-amber-700" : "text-[#172554]",
    },
    {
      label: "Konfirmasi",
      value: catatanCount,
      to: "/dashboard?tab=pelanggaran_siswa",
      bg: "bg-[#FFEFF2]",
      icon: ClipboardAlertRoseDuotoneIcon,
      sparkColor: catatanCount > 0 ? "#F43F5E" : "#10B981",
      sparkId: "piket-spark-konfirmasi",
      points:
        catatanCount > 0
          ? "M2 29 C18 23, 30 26, 48 17 C64 10, 78 19, 92 12 C100 8, 104 9, 108 6"
          : "M2 28 C20 26, 40 22, 60 25 C78 27, 94 22, 108 23",
      valueCls: "text-[#172554]",
    },
  ];

  return (
    <section
      aria-label="Ringkasan Hari Ini"
      className={`${PIKET_CARD_SHELL} p-5 sm:p-6 space-y-4`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <BarChartDuotoneIcon className="w-[22px] h-[22px] shrink-0" />
          <h2 className="text-base sm:text-[17px] font-extrabold tracking-tight text-[#172554] truncate">
            Ringkasan Hari Ini
          </h2>
        </div>

        <Link
          to="/dashboard?tab=verifikasi_izin"
          className="inline-flex items-center justify-center rounded-full bg-[#EEF5FF] hover:bg-[#DCEAFE] px-3 py-1.5 text-xs font-semibold text-[#2563EB] transition-colors shrink-0"
        >
          Buka rekap
        </Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {summaryTiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <Link
              key={tile.label}
              to={tile.to}
              className={`group rounded-2xl px-3.5 py-3.5 transition-transform duration-150 hover:-translate-y-0.5 flex flex-col justify-between min-w-0 ${tile.bg}`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span className="text-xs font-semibold text-[#172554]/85 truncate">
                  {tile.label}
                </span>
              </div>
              <div className="mt-3 flex items-end justify-between gap-1.5 min-w-0">
                <p
                  className={`text-[26px] sm:text-[28px] font-extrabold tabular-nums tracking-tight leading-none ${tile.valueCls}`}
                >
                  {tile.value}
                </p>
                <PiketMiniSparkline
                  color={tile.sparkColor}
                  fillId={tile.sparkId}
                  points={tile.points}
                />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
