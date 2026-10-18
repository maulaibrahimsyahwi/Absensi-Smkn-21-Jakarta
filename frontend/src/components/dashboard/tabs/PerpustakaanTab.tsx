import React, { useMemo } from "react";
import { getJurusanInfo } from "../../../constants/schoolData";
import { useTableSort } from "../../../hooks/useTableSort";
import SortableTh from "../../ui/SortableTh";

export interface PerpustakaanItem {
  id?: number;
  nama: string;
  kelas: string;
  keperluan: string;
  waktu: string;
  [key: string]: unknown;
}

interface PerpustakaanTabProps {
  filteredPerpus?: PerpustakaanItem[];
  paginatedPerpus?: PerpustakaanItem[];
  startIndex?: number;
  endIndex?: number;
  periodeMode?: "bulan" | "tahun" | string;
  namaBulanTerpilih?: string;
  selectedTahun?: number;
}

export default function PerpustakaanTab({
  filteredPerpus = [],
  paginatedPerpus = [],
  startIndex,
  endIndex,
  periodeMode,
  namaBulanTerpilih,
  selectedTahun,
}: PerpustakaanTabProps) {
  const { sorted, sortKey, sortDir, onSort } = useTableSort(
    filteredPerpus,
    "waktu",
    "desc",
    ["waktu"],
  );

  const displayList = useMemo(() => {
    if (endIndex !== undefined) {
      return sorted.slice(startIndex ?? 0, endIndex);
    }
    return paginatedPerpus.length > 0 ? paginatedPerpus : sorted;
  }, [sorted, startIndex, endIndex, paginatedPerpus]);

  const sortProps = { sortKey, sortDir, onSort };

  const kelasLabel = (kelas: string) => {
    const kode = getJurusanInfo(kelas)?.kode;
    return (
      <>
        {kelas}
        {kode && kode !== kelas && (
          <span className="ml-1.5 text-slate-400">{kode}</span>
        )}
      </>
    );
  };

  const empty = (
    <div className="px-4 py-14 text-center">
      <p className="text-sm font-medium text-slate-700">
        Tidak ada data kunjungan perpustakaan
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
        {filteredPerpus.length === 0 ? (
          empty
        ) : (
          <ul className="divide-y divide-slate-100">
            {displayList.map((item, index) => (
              <li key={item.id || index} className="space-y-1.5 px-3.5 py-3 sm:px-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">
                    {item.nama}
                  </p>
                  <span className="shrink-0 text-xs text-slate-500">
                    {kelasLabel(item.kelas)}
                  </span>
                </div>
                <p className="text-sm text-slate-700">{item.keperluan}</p>
                <p className="font-mono text-xs tabular-nums text-slate-500">
                  {item.waktu}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 2. Tabel (>= md) */}
      <div className="hidden w-full min-w-0 max-w-full overflow-x-auto scroll-touch md:block">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_0_rgb(226,232,240)]">
            <tr>
              <SortableTh
                label="Waktu Kunjungan"
                field="waktu"
                {...sortProps}
              />
              <SortableTh label="Nama Siswa" field="nama" {...sortProps} />
              <SortableTh label="Kelas" field="kelas" {...sortProps} />
              <SortableTh
                label="Keperluan Kunjungan"
                field="keperluan"
                {...sortProps}
              />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredPerpus.length === 0 ? (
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
                  <td className="px-6 py-3 text-slate-700">
                    {kelasLabel(item.kelas)}
                  </td>
                  <td className="px-6 py-3 text-slate-700">{item.keperluan}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
