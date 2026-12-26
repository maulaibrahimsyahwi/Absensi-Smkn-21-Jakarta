import React from "react";
import {
  UsersDuotoneIcon,
  CheckEmeraldDuotoneIcon,
  ClockAmberDuotoneIcon,
  SakitIzinRoseDuotoneIcon,
  BookOpenDuotoneIcon,
} from "../ui/ThemeIcons";
import { useCountUp } from "../../hooks/useCountUp";
import { useDelayedLoading } from "../../hooks/useDelayedLoading";
import { Skeleton } from "../common/Skeleton";

export interface DashboardStats {
  total_siswa?: number;
  total_tepat_waktu?: number;
  total_terlambat?: number;
  total_sakit?: number;
  total_izin?: number;
  total_perpus?: number;
  [key: string]: unknown;
}

const TONE_STYLE = {
  blue: {
    tile: "bg-[#EEF5FF]",
    Icon: UsersDuotoneIcon,
  },
  emerald: {
    tile: "bg-[#E9FBF2]",
    Icon: CheckEmeraldDuotoneIcon,
  },
  amber: {
    tile: "bg-[#FFF7E8]",
    Icon: ClockAmberDuotoneIcon,
  },
  rose: {
    tile: "bg-[#FFEFF2]",
    Icon: SakitIzinRoseDuotoneIcon,
  },
  indigo: {
    tile: "bg-[#F3EEFF]",
    Icon: BookOpenDuotoneIcon,
  },
} as const;

export function KpiGrid({
  className = "",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`grid w-full min-w-0 max-w-full gap-3.5 ${className}`}>
      {children}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  tone,
  loading = false,
  hint,
  className = "",
  children,
}: {
  label: string;
  value: number;
  tone: keyof typeof TONE_STYLE;
  icon?: React.ReactNode;
  index?: number;
  loading?: boolean;
  hint?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const n = useCountUp(value);
  const showSkeleton = useDelayedLoading(loading, value > 0);
  const style = TONE_STYLE[tone];
  const Icon = style.Icon;

  return (
    <div
      className={`rounded-[20px] ${style.tile} px-4 py-4 shadow-[0_6px_20px_rgba(37,99,235,0.045)] hover:-translate-y-0.5 transition-transform duration-150 min-w-0 overflow-hidden ${className}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Icon className="w-[18px] h-[18px] shrink-0" />
        <span className="text-xs font-bold text-[#172554]/80 truncate">
          {label}
        </span>
      </div>

      {showSkeleton ? (
        <Skeleton className="mt-3 h-7 w-16" />
      ) : (
        <p className="mt-2.5 text-[26px] font-extrabold tabular-nums tracking-tight text-[#172554] leading-none">
          {n.toLocaleString("id-ID")}
        </p>
      )}

      {!showSkeleton && hint && (
        <p className="mt-1.5 text-[11px] font-medium text-slate-500 truncate">
          {hint}
        </p>
      )}
      {!showSkeleton && children}
    </div>
  );
}

interface DashboardKpiCardsProps {
  stats?: DashboardStats;
  isPiket?: boolean;
  loading?: boolean;
}

export default function DashboardKpiCards({
  stats = {},
  isPiket = false,
  loading = false,
}: DashboardKpiCardsProps) {
  const tepat = stats.total_tepat_waktu || 0;
  const telat = stats.total_terlambat || 0;
  const sakit = stats.total_sakit || 0;
  const izin = stats.total_izin || 0;
  const ketepatan =
    tepat + telat > 0 ? Math.round((tepat / (tepat + telat)) * 100) : null;

  return (
    <KpiGrid
      className={
        isPiket
          ? "grid-cols-2 sm:grid-cols-4"
          : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
      }
    >
      <KpiCard
        label="Total siswa"
        value={stats.total_siswa || 0}
        tone="blue"
        loading={loading}
      />

      <KpiCard
        label="Tepat waktu"
        value={tepat}
        tone="emerald"
        loading={loading}
        hint={ketepatan !== null ? `${ketepatan}% dari yang hadir` : undefined}
      />

      <KpiCard label="Terlambat" value={telat} tone="amber" loading={loading} />

      <KpiCard
        label="Sakit dan izin"
        value={sakit + izin}
        tone="rose"
        loading={loading}
      >
        <p className="mt-1 text-xs tabular-nums text-slate-500">
          Sakit {sakit} · Izin {izin}
        </p>
      </KpiCard>

      {!isPiket && (
        <KpiCard
          label="Kunjungan perpus"
          value={stats.total_perpus || 0}
          tone="indigo"
          loading={loading}
          className="col-span-2 sm:col-span-1"
        />
      )}
    </KpiGrid>
  );
}
