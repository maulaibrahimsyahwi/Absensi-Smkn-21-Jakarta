import React from "react";
import { Skeleton } from "../common/Skeleton";
import { useCountUp } from "../../hooks/useCountUp";

export function StatNumber({ value }: { value: number }): React.JSX.Element {
  const n = useCountUp(value);
  return <>{n}</>;
}

export interface NoticeProps {
  dot: string;
  title: React.ReactNode;
  tag?: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}

export function Notice({
  dot,
  title,
  children,
  action,
}: NoticeProps): React.JSX.Element {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-white/95 rounded-[20px] px-4 py-3.5 bg-white/95 shadow-[0_8px_24px_rgba(37,99,235,0.06)]">
      <div className="flex items-start gap-2.5 min-w-0">
        <span
          className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${dot}`}
          aria-hidden
        />
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-900">{title}</p>
          {children && (
            <div className="mt-0.5 text-xs text-slate-600 leading-relaxed">
              {children}
            </div>
          )}
        </div>
      </div>
      {action && <div className="shrink-0 pl-4 sm:pl-0">{action}</div>}
    </div>
  );
}

export function AttendanceRing({ pct }: { pct: number }): React.JSX.Element {
  const safePct = Math.min(100, Math.max(0, Math.round(pct)));
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c - (safePct / 100) * c;
  const strokeColor =
    safePct >= 80 ? "#10B981" : safePct >= 50 ? "#2563EB" : "#10B981";

  return (
    <div className="relative grid h-[62px] w-[62px] place-items-center shrink-0">
      <svg
        viewBox="0 0 60 60"
        className="h-full w-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="30"
          cy="30"
          r={r}
          fill="none"
          stroke="#E4ECF7"
          strokeWidth="4.8"
        />
        <circle
          cx="30"
          cy="30"
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth="4.8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="transition-all duration-700"
        />
      </svg>
      <span className="absolute text-[13px] font-extrabold tabular-nums text-[#172554]">
        {safePct}%
      </span>
    </div>
  );
}

export function PortalSiswaSkeleton(): React.JSX.Element {
  return (
    <div
      role="status"
      aria-label="Memuat portal siswa"
      className="min-h-dvh bg-[#F3F7FF]"
    >
      <div className="mx-auto w-full max-w-[1440px] space-y-5 px-4 py-4 pb-28 sm:px-6 lg:px-10 lg:pb-10">
        <Skeleton className="h-14 w-full rounded-full" />
        <Skeleton className="h-28 w-full rounded-[22px]" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-5">
            <Skeleton className="h-44 w-full rounded-[22px]" />
            <Skeleton className="h-40 w-full rounded-[22px]" />
          </div>
          <div className="lg:col-span-5 space-y-5">
            <Skeleton className="h-72 w-full rounded-[22px]" />
            <Skeleton className="h-48 w-full rounded-[22px]" />
          </div>
        </div>
      </div>
    </div>
  );
}
