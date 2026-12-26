import React from "react";
import { useLocation } from "react-router-dom";
import { useDelayedLoading } from "../../hooks/useDelayedLoading";

export interface SkeletonRegionProps {
  children: React.ReactNode;
  className?: string;
  label?: string;
}

/**
 * SkeletonRegion: Pembungkus yang dapat diakses oleh Screen Reader (A11y),
 * menandai area yang sedang dalam status loading.
 */
export function SkeletonRegion({
  children,
  className = "",
  label = "Memuat data...",
}: SkeletonRegionProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className={`w-full ${className}`}
    >
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

export interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div className={`skeleton rounded-xl ${className}`} aria-hidden="true" />
  );
}

export interface SkeletonLineProps {
  width?: string;
  height?: string;
  className?: string;
}

export function SkeletonLine({
  width = "w-full",
  height = "h-4",
  className = "",
}: SkeletonLineProps) {
  return <Skeleton className={`${width} ${height} rounded-md ${className}`} />;
}

export interface SkeletonCardProps {
  className?: string;
}

export function SkeletonCard({ className = "" }: SkeletonCardProps) {
  return (
    <div
      className={`bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-3.5 ${className}`}
    >
      <Skeleton className="w-11 h-11 rounded-xl shrink-0" />
      <div className="flex-1 space-y-2 min-w-0">
        <SkeletonLine width="w-24" height="h-3" />
        <SkeletonLine width="w-32" height="h-5" />
      </div>
    </div>
  );
}

export interface SkeletonTableProps {
  rows?: number;
  cols?: number;
  className?: string;
}

export function SkeletonTable({
  rows = 5,
  cols = 5,
  className = "",
}: SkeletonTableProps) {
  return (
    <div className={`w-full overflow-hidden ${className}`}>
      <div className="bg-slate-50/80 border-b border-slate-100 p-3.5 flex gap-4">
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={`th-${i}`} className="h-3 flex-1 rounded-md" />
        ))}
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={`tr-${rIdx}`} className="p-3.5 flex items-center gap-4">
            {Array.from({ length: cols }).map((_, cIdx) => (
              <Skeleton
                key={`td-${rIdx}-${cIdx}`}
                className={`h-3.5 rounded-md ${
                  cIdx === 0 ? "w-20 shrink-0" : "flex-1"
                }`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Contextual Skeleton untuk /portal-admin (SaaS Sidebar + Top Search + 4 KPI Cards + 8/4 Split).
 */
export function PortalAdminSkeleton() {
  return (
    <div className="w-full min-h-dvh bg-[#F3F7FD]">
      <div className="w-full max-w-[1680px] mx-auto px-3.5 sm:px-5 lg:px-5 py-3 flex gap-4 lg:gap-5 items-start">
        {/* Collapsible Sidebar Skeleton */}
        <div className="hidden lg:flex lg:flex-col w-[238px] shrink-0 h-[calc(100dvh-1.5rem)] rounded-2xl border border-slate-200/80 bg-white shadow-xs p-3 justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
              <div className="flex-1 space-y-1.5">
                <SkeletonLine width="w-20" height="h-4" />
                <SkeletonLine width="w-28" height="h-2.5" />
              </div>
            </div>
            <div className="space-y-2">
              {Array.from({ length: 12 }).map((_, i) => (
                <Skeleton key={`nav-${i}`} className="h-8 w-full rounded-[10px]" />
              ))}
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 flex items-center gap-2.5">
            <Skeleton className="w-9 h-9 rounded-full shrink-0" />
            <div className="flex-1 space-y-1.5">
              <SkeletonLine width="w-24" height="h-3" />
              <SkeletonLine width="w-20" height="h-2.5" />
            </div>
          </div>
        </div>

        {/* Right Workspace Skeleton */}
        <div className="min-w-0 flex-1 flex flex-col gap-4">
          {/* Top Search & Actions Bar */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <Skeleton className="h-10 w-full max-w-md rounded-full" />
            <div className="flex items-center gap-2 shrink-0">
              <Skeleton className="hidden md:block h-10 w-44 rounded-full" />
              <Skeleton className="h-10 w-10 rounded-full" />
              <Skeleton className="h-10 w-32 rounded-full" />
            </div>
          </div>

          {/* Hero Row */}
          <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
            <div className="space-y-2">
              <SkeletonLine width="w-56" height="h-7" />
              <SkeletonLine width="w-72" height="h-3.5" />
            </div>
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-10 w-44 rounded-full" />
              <Skeleton className="h-10 w-36 rounded-full" />
            </div>
          </div>

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={`kpi-${i}`}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 flex items-center gap-3.5"
              >
                <Skeleton className="w-12 h-12 rounded-2xl shrink-0" />
                <div className="flex-1 space-y-2">
                  <SkeletonLine width="w-24" height="h-3" />
                  <SkeletonLine width="w-16" height="h-6" />
                  <SkeletonLine width="w-28" height="h-2.5" />
                </div>
              </div>
            ))}
          </div>

          {/* 8/4 Content Split */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-8 flex flex-col gap-4">
              <div className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex justify-between">
                  <SkeletonLine width="w-52" height="h-4" />
                  <Skeleton className="w-28 h-8 rounded-xl" />
                </div>
                <SkeletonTable rows={3} cols={5} />
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex justify-between items-center">
                  <SkeletonLine width="w-44" height="h-4" />
                  <Skeleton className="w-32 h-8 rounded-xl" />
                </div>
                <SkeletonTable rows={5} cols={4} />
              </div>
            </div>

            <div className="xl:col-span-4 flex flex-col gap-4">
              <div className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100">
                  <SkeletonLine width="w-40" height="h-4" />
                </div>
                <div className="divide-y divide-slate-100">
                  {Array.from({ length: 7 }).map((_, i) => (
                    <div
                      key={`ctrl-${i}`}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 flex-1">
                        <Skeleton className="w-9 h-9 rounded-full shrink-0" />
                        <div className="space-y-1.5 flex-1">
                          <SkeletonLine width="w-28" height="h-3.5" />
                          <SkeletonLine width="w-36" height="h-2.5" />
                        </div>
                      </div>
                      <Skeleton className="w-14 h-7 rounded-xl shrink-0" />
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 flex items-center gap-3.5">
                <Skeleton className="w-10 h-10 rounded-full shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <SkeletonLine width="w-40" height="h-4" />
                  <SkeletonLine width="w-48" height="h-2.5" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Contextual Skeleton untuk /portal-piket (Sticky Header + Hero + 7/5 Split).
 */
export function PortalPiketSkeleton() {
  return (
    <div className="min-h-dvh w-full bg-[#F3F7FF]">
      <div className="mx-auto w-full max-w-[1440px] space-y-5 px-4 py-4 pb-28 sm:px-6 lg:px-10 lg:pb-10">
        <Skeleton className="h-14 w-full rounded-full" />
        <Skeleton className="h-28 w-full rounded-[22px]" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-5">
            <Skeleton className="h-40 w-full rounded-[22px]" />
            <Skeleton className="h-80 w-full rounded-[22px]" />
          </div>
          <div className="lg:col-span-5 space-y-5">
            <Skeleton className="h-48 w-full rounded-[22px]" />
            <Skeleton className="h-72 w-full rounded-[22px]" />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Contextual Skeleton untuk /portal-siswa (2-Column Compact Desktop Layout).
 */
export function PortalSiswaSkeleton() {
  return (
    <div className="w-full max-w-8xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-5 space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Skeleton className="w-11 h-11 rounded-2xl shrink-0" />
          <div className="space-y-1.5">
            <SkeletonLine width="w-44" height="h-5" />
            <SkeletonLine width="w-32" height="h-3" />
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Skeleton className="hidden lg:block w-24 h-9 rounded-xl" />
          <Skeleton className="hidden lg:block w-28 h-9 rounded-xl" />
          <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-2 flex-1">
                <SkeletonLine width="w-32" height="h-3" />
                <SkeletonLine width="w-56" height="h-5" />
              </div>
              <Skeleton className="w-32 h-10 rounded-xl shrink-0" />
            </div>
            <Skeleton className="w-full h-2 rounded-full" />
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100 flex justify-between">
              <SkeletonLine width="w-40" height="h-4" />
              <SkeletonLine width="w-24" height="h-4" />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 divide-x divide-slate-100">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={`sa-${i}`} className="p-4 space-y-2">
                  <SkeletonLine width="w-16" height="h-3" />
                  <SkeletonLine width="w-10" height="h-6" />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
            <SkeletonLine width="w-40" height="h-4" />
            <SkeletonLine width="w-28" height="h-7" />
            <Skeleton className="w-full h-2 rounded-full" />
            <SkeletonLine width="w-full" height="h-3" />
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100">
              <SkeletonLine width="w-40" height="h-4" />
            </div>
            <SkeletonTable rows={3} cols={2} />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Contextual Skeleton untuk Halaman Dashboard Rekapitulasi (/dashboard).
 */
export function DashboardSkeleton() {
  return (
    <div className="py-5 sm:py-7 px-3.5 sm:px-6 lg:px-8 max-w-8xl mx-auto space-y-5">
      {/* Header + Period Strip */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="flex items-center gap-3.5">
            <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
            <div className="space-y-1.5">
              <SkeletonLine width="w-52" height="h-6" />
              <SkeletonLine width="w-72" height="h-3.5" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-10 w-32 rounded-xl" />
            <Skeleton className="h-10 w-32 rounded-xl" />
          </div>
        </div>
        <div className="px-4 sm:px-6 py-3 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-9 w-36 rounded-xl" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 w-32 rounded-xl" />
            <Skeleton className="h-9 w-24 rounded-xl" />
          </div>
        </div>
      </div>

      {/* KPI Metric Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={`kpi-skel-${i}`}
            className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <SkeletonLine width="w-24" height="h-3" />
              <Skeleton className="w-8 h-8 rounded-xl" />
            </div>
            <SkeletonLine width="w-16" height="h-6" />
            <SkeletonLine width="w-28" height="h-2.5" />
          </div>
        ))}
      </div>

      {/* Main Tab + Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="border-b border-slate-100 px-4 sm:px-6 py-3 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Skeleton className="w-28 h-9 rounded-xl" />
            <Skeleton className="w-28 h-9 rounded-xl" />
            <Skeleton className="w-28 h-9 rounded-xl" />
          </div>
          <Skeleton className="w-48 h-9 rounded-xl" />
        </div>
        <SkeletonTable rows={7} cols={6} />
      </div>
    </div>
  );
}

/**
 * Contextual Skeleton untuk Halaman Registrasi Siswa (/registrasi).
 */
export function RegistrasiSkeleton() {
  return (
    <div className="py-6 sm:py-8 px-3.5 sm:px-6 lg:px-8 max-w-8xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
          <div className="space-y-1.5">
            <SkeletonLine width="w-60" height="h-6" />
            <SkeletonLine width="w-72" height="h-3.5" />
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Skeleton className="w-28 h-9 rounded-xl" />
          <Skeleton className="w-32 h-9 rounded-xl" />
          <Skeleton className="w-32 h-9 rounded-xl" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-3">
        <div className="lg:col-span-5">
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <SkeletonLine width="w-48" height="h-5" />
            <div className="space-y-3">
              <SkeletonLine width="w-full" height="h-10" />
              <SkeletonLine width="w-full" height="h-10" />
              <SkeletonLine width="w-full" height="h-10" />
              <SkeletonLine width="w-full" height="h-10" />
            </div>
            <Skeleton className="w-full aspect-[4/3] rounded-xl" />
            <Skeleton className="w-full h-11 rounded-xl" />
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-3">
              <SkeletonLine width="w-44" height="h-5" />
              <Skeleton className="w-32 h-9 rounded-xl" />
            </div>
            <Skeleton className="w-full h-10 rounded-xl" />
            <div className="flex flex-col sm:flex-row gap-2">
              <Skeleton className="flex-1 h-10 rounded-xl" />
              <Skeleton className="w-full sm:w-44 h-10 rounded-xl" />
            </div>
            <SkeletonTable rows={8} cols={5} />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Contextual Skeleton untuk /manajemen-pkl (Admin & Piket PKL Monitoring).
 */
export function ManajemenPklSkeleton() {
  return (
    <div className="w-full max-w-8xl mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <Skeleton className="w-12 h-12 rounded-2xl shrink-0" />
            <div className="space-y-2">
              <SkeletonLine width="w-40" height="h-3" />
              <SkeletonLine width="w-64" height="h-6" />
              <SkeletonLine width="w-80" height="h-3.5" />
            </div>
          </div>
          <div className="flex gap-2">
            <Skeleton className="w-28 h-9 rounded-xl" />
            <Skeleton className="w-36 h-9 rounded-xl" />
          </div>
        </div>
        <div className="pt-2 border-t border-slate-100 flex gap-2">
          <Skeleton className="w-44 h-9 rounded-xl" />
          <Skeleton className="w-40 h-9 rounded-xl" />
          <Skeleton className="w-48 h-9 rounded-xl" />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-5 divide-x divide-slate-100">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={`pkl-kpi-${i}`} className="p-4 space-y-1.5">
              <SkeletonLine width="w-24" height="h-3" />
              <SkeletonLine width="w-12" height="h-6" />
              <SkeletonLine width="w-20" height="h-2.5" />
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <Skeleton className="h-10 rounded-xl" />
        <Skeleton className="h-10 rounded-xl" />
        <Skeleton className="h-10 rounded-xl" />
        <Skeleton className="h-10 rounded-xl" />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <SkeletonTable rows={5} cols={4} />
      </div>
    </div>
  );
}

/**
 * Contextual Skeleton untuk /pkl (Presensi & Logbook PKL Siswa XII).
 */
export function PklSiswaSkeleton() {
  return (
    <div className="w-full max-w-4xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex items-center gap-3.5">
        <Skeleton className="w-11 h-11 rounded-2xl shrink-0" />
        <div className="space-y-1.5 flex-1">
          <SkeletonLine width="w-48" height="h-5" />
          <SkeletonLine width="w-64" height="h-3.5" />
        </div>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
        <SkeletonLine width="w-52" height="h-5" />
        <Skeleton className="w-full max-w-md mx-auto aspect-[4/3] rounded-2xl" />
        <Skeleton className="w-full max-w-md mx-auto h-11 rounded-xl" />
      </div>
    </div>
  );
}

/**
 * Contextual Skeleton untuk Halaman Guru Piket (/piket).
 */
export function PiketSkeleton() {
  return (
    <div className="py-6 px-3.5 sm:px-6 lg:px-8 max-w-8xl mx-auto space-y-6">
      <div className="flex items-center gap-3.5 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
        <div className="space-y-1.5">
          <SkeletonLine width="w-56" height="h-6" />
          <SkeletonLine width="w-48" height="h-3.5" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
          <SkeletonLine width="w-40" height="h-5" />
          <Skeleton className="w-full h-11 rounded-xl" />
          <div className="grid grid-cols-2 gap-2">
            <Skeleton className="h-10 rounded-xl" />
            <Skeleton className="h-10 rounded-xl" />
          </div>
          <Skeleton className="w-full h-20 rounded-xl" />
          <Skeleton className="w-full h-11 rounded-xl" />
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between">
            <SkeletonLine width="w-48" height="h-5" />
            <Skeleton className="w-28 h-8 rounded-xl" />
          </div>
          <SkeletonTable rows={6} cols={4} />
        </div>
      </div>
    </div>
  );
}

/**
 * Contextual Skeleton untuk Catat Pelanggaran (/pelanggaran — max-w-5xl 2-col desktop).
 */
export function PelanggaranSkeleton() {
  return (
    <div className="w-full max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:px-6 sm:py-5 border-b border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
            <div className="space-y-1.5">
              <SkeletonLine width="w-52" height="h-5" />
              <SkeletonLine width="w-64" height="h-3" />
            </div>
          </div>
          <Skeleton className="w-full sm:w-44 h-9 rounded-xl" />
        </div>
        <div className="p-4 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <Skeleton className="md:col-span-7 h-11 rounded-xl" />
            <Skeleton className="md:col-span-5 h-11 rounded-xl" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Skeleton className="h-11 rounded-xl" />
            <Skeleton className="h-11 rounded-xl" />
          </div>
          <Skeleton className="w-full h-11 rounded-xl" />
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={`pt-s-${i}`} className="h-14 rounded-xl" />
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Skeleton className="h-11 rounded-xl" />
            <Skeleton className="h-16 rounded-xl" />
          </div>
          <Skeleton className="w-full h-40 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

/**
 * Contextual Skeleton untuk Pengajuan Izin (/izin).
 */
export function IzinSkeleton() {
  return (
    <div className="py-5 sm:py-8 px-3.5 sm:px-6 lg:px-8 max-w-2xl mx-auto space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-5 border-b border-slate-100 flex items-center gap-3">
          <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
          <div className="space-y-1.5">
            <SkeletonLine width="w-44" height="h-5" />
            <SkeletonLine width="w-60" height="h-3" />
          </div>
        </div>
        <div className="p-5 space-y-4">
          <Skeleton className="w-full h-11 rounded-xl" />
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-11 rounded-xl" />
            <Skeleton className="h-11 rounded-xl" />
          </div>
          <Skeleton className="w-full h-24 rounded-xl" />
          <Skeleton className="w-full h-11 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

/**
 * Backward-compatible alias untuk PortalSkeleton umum.
 */
export function PortalSkeleton() {
  return <PortalSiswaSkeleton />;
}

/**
 * Skeleton fallback umum.
 */
export function PageSkeleton() {
  return (
    <div className="w-full max-w-8xl mx-auto px-3.5 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center justify-between gap-4">
        <div className="space-y-2 max-w-md w-full">
          <SkeletonLine width="w-48" height="h-6" />
          <SkeletonLine width="w-72" height="h-3.5" />
        </div>
        <Skeleton className="w-24 h-9 rounded-xl shrink-0" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <SkeletonTable rows={4} cols={5} />
      </div>
    </div>
  );
}

/**
 * RouteAwareSkeleton: Memilih kerangka loading sesuai rute URL aktif.
 * Ditunda secara adaptif sesuai kualitas sinyal agar navigasi cepat / kembali
 * tidak menimbulkan kedipan skeleton yang tidak perlu.
 */
export function RouteAwareSkeleton() {
  const location = useLocation();
  const showSkeleton = useDelayedLoading(true, false, 240);
  if (!showSkeleton) {
    return <div className="min-h-dvh w-full bg-[#F3F7FD]" aria-hidden="true" />;
  }
  const pathname = location.pathname;

  let skeletonContent: React.ReactNode;
  if (pathname.startsWith("/portal-admin")) {
    skeletonContent = <PortalAdminSkeleton />;
  } else if (pathname.startsWith("/portal-piket")) {
    skeletonContent = <PortalPiketSkeleton />;
  } else if (pathname.startsWith("/portal-siswa")) {
    skeletonContent = <PortalSiswaSkeleton />;
  } else if (pathname.startsWith("/dashboard")) {
    skeletonContent = <DashboardSkeleton />;
  } else if (pathname.startsWith("/registrasi")) {
    skeletonContent = <RegistrasiSkeleton />;
  } else if (pathname.startsWith("/manajemen-pkl")) {
    skeletonContent = <ManajemenPklSkeleton />;
  } else if (pathname.startsWith("/pkl")) {
    skeletonContent = <PklSiswaSkeleton />;
  } else if (pathname.startsWith("/piket")) {
    skeletonContent = <PiketSkeleton />;
  } else if (pathname.startsWith("/pelanggaran")) {
    skeletonContent = <PelanggaranSkeleton />;
  } else if (pathname.startsWith("/izin")) {
    skeletonContent = <IzinSkeleton />;
  } else {
    skeletonContent = <PageSkeleton />;
  }

  return <SkeletonRegion>{skeletonContent}</SkeletonRegion>;
}

export default RouteAwareSkeleton;
