import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface DashboardPaginationProps {
  displayLimit: number;
  setDisplayLimit: (limit: number) => void;
  currentPage: number;
  setCurrentPage: (page: number) => void;
  totalItems: number;
  totalPages: number;
  safeCurrentPage: number;
  startIndex: number;
  endIndex: number;
  variant?: "toolbar" | "footer";
  scrollTargetId?: string;
}

const PRESETS = [15, 25, 50];

export default function DashboardPagination({
  displayLimit,
  setDisplayLimit,
  setCurrentPage,
  totalItems,
  totalPages,
  safeCurrentPage,
  startIndex,
  endIndex,
  variant = "toolbar",
  scrollTargetId,
}: DashboardPaginationProps) {
  const go = (p: number) => {
    setCurrentPage(Math.min(totalPages, Math.max(1, p)));
    if (scrollTargetId) {
      document
        .getElementById(scrollTargetId)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const range =
    totalItems === 0
      ? "0 data"
      : `${startIndex + 1}–${endIndex} dari ${totalItems.toLocaleString("id-ID")}`;

  const arrow =
    "grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-2xs hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer select-none";

  const pager = totalPages > 1 && (
    <nav
      aria-label="Navigasi halaman"
      className="flex select-none items-center gap-1.5"
    >
      <button
        type="button"
        disabled={safeCurrentPage <= 1}
        onClick={() => go(safeCurrentPage - 1)}
        aria-label="Halaman sebelumnya"
        className={arrow}
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <span
        aria-live="polite"
        className="min-w-[3.5rem] text-center text-xs tabular-nums text-slate-600 sm:min-w-[4.5rem]"
      >
        {safeCurrentPage} / {totalPages}
      </span>
      <button
        type="button"
        disabled={safeCurrentPage >= totalPages}
        onClick={() => go(safeCurrentPage + 1)}
        aria-label="Halaman berikutnya"
        className={arrow}
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </nav>
  );

  if (variant === "footer") {
    return (
      <div className="flex w-full min-w-0 max-w-full flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100 px-3 py-3 sm:px-5">
        <p className="text-xs tabular-nums text-slate-500">{range}</p>
        {pager}
      </div>
    );
  }

  return (
    <div className="flex w-full min-w-0 max-w-full flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 border-b border-slate-100 px-3 py-2.5 sm:px-5">
      <div className="flex items-center justify-between sm:justify-start gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">Tampilkan</span>
          <div role="group" aria-label="Jumlah baris" className="flex gap-1">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={displayLimit === p}
                onClick={() => {
                  setDisplayLimit(p);
                  setCurrentPage(1);
                }}
                className={`min-h-9 min-w-9 rounded-xl px-2 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                  displayLimit === p
                    ? "bg-blue-600 text-white shadow-2xs"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
        <p className="sm:hidden text-xs tabular-nums text-slate-500">{range}</p>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-3">
        <p className="hidden sm:block text-xs tabular-nums text-slate-500">{range}</p>
        {pager}
      </div>
    </div>
  );
}
