import React from "react";
import { Link } from "react-router-dom";
import {
  UsersDuotoneIcon,
  UserPendingAmberDuotoneIcon,
  BiometricEmeraldDuotoneIcon,
  InboxWaitDuotoneIcon,
} from "../ui/ThemeIcons";

export interface AdminKpiCardsProps {
  loading: boolean;
  persentaseKehadiran: number;
  totalHadirToday: number;
  siswaAktif: number;
  belumAbsen: number;
  sakitIzinCount: number;
  persentaseBiometrik: number;
  siswaBiometrik: number;
  izinMenunggu: number;
}

function formatIndoPct(value: number): string {
  return `${value.toLocaleString("id-ID", {
    minimumFractionDigits: value % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 1,
  })}%`;
}

function MiniSparkline({
  color,
  fillId,
  points,
}: {
  color: string;
  fillId: string;
  points: string;
}) {
  return (
    <svg
      viewBox="0 0 110 38"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none shrink-0 w-[64px] sm:w-[72px] xl:w-[56px] 2xl:w-[74px] h-[28px] opacity-90"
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

export default function AdminKpiCards({
  loading,
  persentaseKehadiran,
  totalHadirToday,
  siswaAktif,
  belumAbsen,
  sakitIzinCount,
  persentaseBiometrik,
  siswaBiometrik,
  izinMenunggu,
}: AdminKpiCardsProps): React.JSX.Element {
  const belumPct =
    siswaAktif > 0 ? Math.round((belumAbsen / siswaAktif) * 1000) / 10 : 0;

  const cards = [
    {
      key: "hadir",
      to: "/dashboard?tab=rekap_siswa",
      label: "Kehadiran Hari Ini",
      value: loading ? "–" : formatIndoPct(persentaseKehadiran),
      sub: loading ? "Memuat..." : `${totalHadirToday} / ${siswaAktif} siswa`,
      subTone: "text-emerald-600 font-semibold",
      icon: UsersDuotoneIcon,
      cardBg: "bg-white",
      sparkColor: "#2563EB",
      sparkPoints:
        persentaseKehadiran > 50
          ? "M2 30 C16 28, 24 22, 38 24 C52 26, 62 14, 78 16 C92 18, 98 7, 108 6"
          : "M2 28 C20 27, 36 25, 56 26 C74 27, 92 22, 108 20",
    },
    {
      key: "belum",
      to: "/dashboard?tab=riwayat_harian",
      label: "Belum Presensi",
      value: loading ? "–" : String(belumAbsen),
      sub: loading
        ? "Memuat..."
        : `${formatIndoPct(belumPct)} dari total · ${sakitIzinCount} izin/sakit`,
      subTone: "text-slate-500",
      icon: UserPendingAmberDuotoneIcon,
      cardBg: "bg-white",
      sparkColor: "#F59E0B",
      sparkPoints:
        belumAbsen > 0
          ? "M2 24 C18 28, 30 16, 48 22 C66 28, 78 12, 94 14 C100 15, 104 10, 108 9"
          : "M2 28 C26 28, 54 27, 108 27",
    },
    {
      key: "biometrik",
      to: "/registrasi",
      label: "Cakupan Biometrik",
      value: loading ? "–" : formatIndoPct(persentaseBiometrik),
      sub: loading ? "Memuat..." : `${siswaBiometrik} dari ${siswaAktif} terdaftar`,
      subTone: "text-emerald-600 font-semibold",
      icon: BiometricEmeraldDuotoneIcon,
      cardBg: "bg-white",
      sparkColor: "#10B981",
      sparkPoints:
        persentaseBiometrik >= 50
          ? "M2 29 C18 24, 30 27, 46 20 C62 13, 74 19, 88 12 C98 8, 103 7, 108 6"
          : "M2 29 C22 27, 44 25, 68 23 C86 22, 98 20, 108 18",
    },
    {
      key: "izin",
      to: "/dashboard?tab=verifikasi_izin",
      label: "Izin Menunggu",
      value: loading ? "–" : String(izinMenunggu),
      sub: izinMenunggu > 0 ? "Perlu verifikasi segera" : "Semua terverifikasi",
      subTone: izinMenunggu > 0 ? "text-violet-600 font-semibold" : "text-slate-500",
      icon: InboxWaitDuotoneIcon,
      cardBg: "bg-white",
      sparkColor: "#7C3AED",
      sparkPoints:
        izinMenunggu > 0
          ? "M2 27 C20 29, 32 18, 50 22 C66 26, 78 14, 92 15 C100 16, 104 9, 108 8"
          : "M2 28 C28 28, 58 27, 108 27",
    },
  ];

  return (
    <section
      aria-label="Statistik Kehadiran Hari Ini"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5"
    >
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <Link
            key={c.key}
            to={c.to}
            className={`group relative overflow-hidden rounded-[22px] border border-white/95 ${c.cardBg} p-4 sm:p-5 shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-[0_14px_34px_rgba(37,99,235,0.11)] hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between min-w-0`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Icon className="w-5 h-5 shrink-0 transition-transform duration-200 group-hover:scale-105" />
              <p className="text-xs font-bold text-[#172554]/75 truncate">
                {c.label}
              </p>
            </div>

            <div className="mt-2.5 flex items-end justify-between gap-2 min-w-0">
              <p className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#172554] tabular-nums leading-none truncate">
                {c.value}
              </p>
              <MiniSparkline
                color={c.sparkColor}
                fillId={`kpi-grad-${c.key}`}
                points={c.sparkPoints}
              />
            </div>

            <p
              className={`mt-2.5 pt-2 border-t border-slate-100/90 text-[11px] truncate tabular-nums ${c.subTone}`}
              title={c.sub}
            >
              {c.sub}
            </p>
          </Link>
        );
      })}
    </section>
  );
}
