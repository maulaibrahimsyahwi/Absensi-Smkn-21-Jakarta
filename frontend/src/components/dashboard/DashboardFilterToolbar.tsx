import React from "react";
import { Search, Filter } from "lucide-react";
import CustomDropdown from "../CustomDropdown";
import {
  STATUS_IZIN_FILTER_OPTIONS,
  type DashboardTabId,
} from "./dashboardTypes";

export interface DashboardFilterToolbarProps {
  activeTab: DashboardTabId;
  searchTerm: string;
  onSearchTermChange: (value: string) => void;
  statusIzinFilter: string;
  onStatusIzinFilterChange: (value: string) => void;
  kelasFilter: string;
  onKelasFilterChange: (value: string) => void;
  uniqueKelas: string[];
}

export default function DashboardFilterToolbar({
  activeTab,
  searchTerm,
  onSearchTermChange,
  statusIzinFilter,
  onStatusIzinFilterChange,
  kelasFilter,
  onKelasFilterChange,
  uniqueKelas,
}: DashboardFilterToolbarProps): React.JSX.Element {
  return (
    <div className="flex w-full min-w-0 max-w-full flex-col items-stretch justify-between gap-2.5 border-b border-slate-100 p-3 sm:flex-row sm:items-center sm:gap-3 sm:px-5">
      <div className="relative w-full flex-1">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          placeholder="Cari nama, NIS, alasan, atau kelas…"
          value={searchTerm}
          onChange={(e) => onSearchTermChange(e.target.value)}
          className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:outline-hidden transition-all"
        />
      </div>

      <div
        className={`grid ${
          activeTab === "verifikasi_izin" ? "grid-cols-2" : "grid-cols-1"
        } w-full gap-2 sm:flex sm:w-auto sm:items-center`}
      >
        {activeTab === "verifikasi_izin" && (
          <CustomDropdown
            value={statusIzinFilter}
            onChange={onStatusIzinFilterChange}
            options={STATUS_IZIN_FILTER_OPTIONS}
            icon={<Filter className="h-3.5 w-3.5 text-slate-400" />}
            className="w-full sm:w-auto sm:min-w-[130px]"
            align="right"
          />
        )}

        <CustomDropdown
          value={kelasFilter}
          onChange={onKelasFilterChange}
          options={[
            { value: "ALL", label: "Semua Kelas" },
            ...uniqueKelas.map((k) => ({ value: k, label: k })),
          ]}
          icon={<Filter className="h-3.5 w-3.5 text-slate-400" />}
          className="w-full sm:w-auto sm:min-w-[120px]"
          align="right"
        />
      </div>
    </div>
  );
}
