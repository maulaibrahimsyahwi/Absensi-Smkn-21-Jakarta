import React from "react";
import { useCountUp } from "../../hooks/useCountUp";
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

// Warna semantik hanya muncul sebagai titik kecil di samping label.
const DOT = {
  blue: "bg-blue-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  indigo: "bg-indigo-500",
} as const;

/**
 * Pembungkus grid KPI: garis tipis antar-sel dibuat dari `gap-px` di atas
 * latar slate-200, sehingga tidak perlu border per kartu.
 * Pastikan jumlah sel memenuhi baris terakhir (pakai col-span bila perlu).
 */
export function KpiGrid({
  className = "",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`grid w-full min-w-0 max-w-full gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 ${className}`}
    >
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
  tone: keyof typeof DOT;
  /** Dipertahankan agar pemanggil lama tidak error; tidak lagi dirender. */
  icon?: React.ReactNode;
  /** Dipertahankan untuk kompatibilitas; animasi bertahap sudah dihapus. */
  index?: number;
  loading?: boolean;
  hint?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const n = useCountUp(value);

  return (
    <div className={`bg-white p-3 sm:p-5 min-w-0 overflow-hidden ${className}`}>
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
        <span
          aria-hidden
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT[tone]}`}
        />
        <span className="text-xs text-slate-500 truncate">{label}</span>
      </div>

      {loading ? (
        <Skeleton className="mt-2 h-7 sm:h-8 w-16 sm:w-20" />
      ) : (
        <p className="mt-1.5 text-xl sm:text-2xl lg:text-3xl font-semibold tabular-nums tracking-tight text-slate-900">
          {n.toLocaleString("id-ID")}
        </p>
      )}

      {!loading && hint && (
        <p className="mt-1 text-xs text-slate-500 truncate">{hint}</p>
      )}
      {!loading && children}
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
