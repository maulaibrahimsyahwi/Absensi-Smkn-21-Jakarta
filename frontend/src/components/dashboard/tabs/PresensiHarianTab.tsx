import React, { useMemo } from "react";
import { Laptop } from "lucide-react";
import { useTableSort } from "../../../hooks/useTableSort";
import SortableTh from "../../ui/SortableTh";

export interface PresensiHarianItem {
  id?: number;
  nama: string;
  kelas: string;
  waktu: string;
  status: string;
  [key: string]: unknown;
}

interface PresensiHarianTabProps {
  filteredHarian?: PresensiHarianItem[];
  paginatedHarian?: PresensiHarianItem[];
  startIndex?: number;
  endIndex?: number;
  periodeMode?: "bulan" | "tahun" | string;
  namaBulanTerpilih?: string;
  selectedTahun?: number;
}

// Status presensi ditandai titik kecil, bukan badge berwarna penuh.
const getStatusDot = (status?: string) => {
  const s = status || "";
  if (s.includes("(PJJ)")) {
    return s.includes("Terlambat") ? "bg-amber-500" : "bg-indigo-500";
  }
  if (s === "Tepat Waktu") return "bg-emerald-500";
  if (s === "Terlambat") return "bg-amber-500";
  if (s === "Sakit") return "bg-rose-500";
  return "bg-blue-500";
};

function StatusLabel({ status }: { status?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm text-slate-700">
      <span
        aria-hidden
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${getStatusDot(status)}`}
      />
      {status?.includes("(PJJ)") && (
        <Laptop className="h-3.5 w-3.5 shrink-0 text-slate-400" />
      )}
      <span>{status}</span>
    </span>
  );
}

export default function PresensiHarianTab({
  filteredHarian = [],
  paginatedHarian = [],
  startIndex,
  endIndex,
  periodeMode,
  namaBulanTerpilih,
  selectedTahun,
}: PresensiHarianTabProps) {
  const { sorted, sortKey, sortDir, onSort } = useTableSort(
    filteredHarian,
    "waktu",
    "desc",
    ["waktu"],
  );

  const displayList = useMemo(() => {
    if (endIndex !== undefined) {
      return sorted.slice(startIndex ?? 0, endIndex);
    }
    return paginatedHarian.length > 0 ? paginatedHarian : sorted;
  }, [sorted, startIndex, endIndex, paginatedHarian]);

  const sortProps = { sortKey, sortDir, onSort };

  const empty = (
    <div className="px-4 py-14 text-center">
      <p className="text-sm font-medium text-slate-700">
        Tidak ada data presensi harian
      </p>
      <p className="mt-0.5 text-xs text-slate-500">
        Pada periode{" "}
        {periodeMode === "bulan"
          ? `${namaBulanTerpilih} ${selectedTahun}`
          : `Tahun ${selectedTahun}`}
        .
      </p>
    </div>
  );

  return (
    <div className="w-full min-w-0 max-w-full">
      {/* 1. Daftar (< md) */}
      <div className="md:hidden w-full min-w-0 max-w-full">
        {filteredHarian.length === 0 ? (
          empty
        ) : (
          <ul className="divide-y divide-slate-100">
            {displayList.map((item, index) => (
              <li key={item.id || index} className="px-3.5 py-3 sm:px-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {item.nama}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {item.kelas}
                    </p>
                  </div>
                  <StatusLabel status={item.status} />
                </div>
                <p className="mt-2 font-mono text-xs tabular-nums text-slate-500">
                  {item.waktu}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 2. Tabel (>= md) */}
      <div className="hidden w-full min-w-0 max-w-full overflow-x-auto scroll-touch md:block">
        <table className="w-full min-w-[580px] border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-[#F4F7FC] shadow-[0_1px_0_0_rgb(226,232,240)]">
            <tr>
              <SortableTh label="Waktu Presensi" field="waktu" {...sortProps} />
              <SortableTh label="Nama Siswa" field="nama" {...sortProps} />
              <SortableTh label="Kelas" field="kelas" {...sortProps} />
              <SortableTh
                label="Status Kehadiran"
                field="status"
                {...sortProps}
              />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredHarian.length === 0 ? (
              <tr>
                <td colSpan={4}>{empty}</td>
              </tr>
            ) : (
              displayList.map((item, index) => (
                <tr
                  key={item.id || index}
                  className="transition-colors hover:bg-slate-50/70"
                >
                  <td className="whitespace-nowrap px-6 py-3 font-mono text-xs tabular-nums text-slate-500">
                    {item.waktu}
                  </td>
                  <td className="px-6 py-3 font-medium text-slate-900">
                    {item.nama}
                  </td>
                  <td className="px-6 py-3 text-slate-600">{item.kelas}</td>
                  <td className="px-6 py-3">
                    <StatusLabel status={item.status} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
