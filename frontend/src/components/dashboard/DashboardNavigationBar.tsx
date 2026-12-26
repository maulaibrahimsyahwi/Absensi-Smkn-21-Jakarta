import React from "react";
import {
  DASHBOARD_CATEGORIES,
  type DashboardCategory,
  type DashboardTabId,
} from "./dashboardTypes";

export interface DashboardCategoryTabsProps {
  activeCategory: DashboardCategory;
  pendingCount: number;
  onSelectCategory: (cat: DashboardCategory) => void;
}

export function DashboardCategoryTabs({
  activeCategory,
  pendingCount,
  onSelectCategory,
}: DashboardCategoryTabsProps): React.JSX.Element {
  return (
    <div className="relative w-full min-w-0 max-w-full">
      <nav
        aria-label="Kategori dashboard"
        className="flex w-full min-w-0 max-w-full gap-4 sm:gap-6 overflow-x-auto border-b border-slate-200 no-scrollbar scroll-touch touch-pan-x"
      >
        {DASHBOARD_CATEGORIES.map((c) => {
          const active = activeCategory === c.key;
          return (
            <button
              key={c.key}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => onSelectCategory(c.key)}
              className={`-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 pb-3 text-sm transition-colors cursor-pointer ${
                active
                  ? "border-[#2563EB] font-bold text-[#2563EB]"
                  : "border-transparent font-medium text-slate-500 hover:text-slate-800"
              }`}
            >
              <span className="hidden sm:inline">{c.label}</span>
              <span className="sm:hidden">{c.short}</span>
              {c.key === "perizinan" && pendingCount > 0 && (
                <span className="inline-flex items-center gap-1 text-xs tabular-nums text-rose-600">
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                  {pendingCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export interface DashboardSubTabBarProps {
  activeCategory: DashboardCategory;
  activeTab: DashboardTabId;
  isPiket: boolean;
  isAdmin: boolean;
  filteredSiswaCount: number;
  riwayatHarianCount: number;
  riwayatPerpusCount: number;
  pendingCount: number;
  pengajuanCount: number;
  filteredIzinPiketCount: number;
  onTabChange: (tab: DashboardTabId) => void;
}

const subTabCls = (active: boolean) =>
  `inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs sm:text-sm transition-all cursor-pointer ${
    active
      ? "bg-[#2563EB] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.24)]"
      : "text-[#172554]/70 hover:bg-white hover:text-[#172554] font-semibold"
  }`;

export function DashboardSubTabBar({
  activeCategory,
  activeTab,
  isPiket,
  isAdmin,
  filteredSiswaCount,
  riwayatHarianCount,
  riwayatPerpusCount,
  pendingCount,
  pengajuanCount,
  filteredIzinPiketCount,
  onTabChange,
}: DashboardSubTabBarProps): React.JSX.Element {
  const renderSubTab = (
    tab: DashboardTabId,
    label: string,
    count?: React.ReactNode,
    shortLabel?: string,
  ) => (
    <button
      key={tab}
      type="button"
      aria-current={activeTab === tab ? "page" : undefined}
      onClick={() => onTabChange(tab)}
      className={subTabCls(activeTab === tab)}
    >
      <span className="hidden sm:inline">{label}</span>
      <span className="sm:hidden">{shortLabel || label}</span>
      {count !== undefined && (
        <span
          className={`text-xs tabular-nums ${
            activeTab === tab ? "text-white/90 font-bold" : "text-slate-400"
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );

  return (
    <div className="flex w-full min-w-0 max-w-full items-center gap-1.5 overflow-x-auto bg-[#F4F8FF] border-b border-slate-100/80 px-3 py-2.5 no-scrollbar scroll-touch touch-pan-x sm:px-5">
      {activeCategory === "kehadiran" && (
        <>
          {!isPiket &&
            renderSubTab(
              "rekap_siswa",
              "Rekap kehadiran siswa",
              filteredSiswaCount,
              "Rekap siswa",
            )}
          {renderSubTab(
            "riwayat_harian",
            "Log presensi harian",
            riwayatHarianCount,
            "Log harian",
          )}
          {!isPiket &&
            renderSubTab(
              "riwayat_perpus",
              "Log kunjungan perpustakaan",
              riwayatPerpusCount,
              "Perpustakaan",
            )}
        </>
      )}

      {activeCategory === "perizinan" && (
        <>
          {renderSubTab(
            "verifikasi_izin",
            "Verifikasi izin & sakit",
            pendingCount > 0 ? (
              <span className="inline-flex items-center gap-1 text-rose-600">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                {pendingCount} baru
              </span>
            ) : (
              pengajuanCount
            ),
            "Verifikasi izin",
          )}
          {renderSubTab(
            "izin_piket",
            "Izin meja piket",
            filteredIzinPiketCount,
            "Izin piket",
          )}
        </>
      )}

      {activeCategory === "manajemen" && (
        <>
          {renderSubTab(
            "pelanggaran_siswa",
            "Buku catatan pelanggaran",
            undefined,
            "Pelanggaran",
          )}
          {isAdmin &&
            renderSubTab(
              "manajemen_piket",
              "Kelola guru piket",
              undefined,
              "Kelola piket",
            )}
        </>
      )}
    </div>
  );
}
