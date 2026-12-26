import React, { useMemo } from "react";
import { Printer, Trash2 } from "lucide-react";
import { useAuth } from "../../../context/AuthContext";
import { useTableSort } from "../../../hooks/useTableSort";
import Button from "../../ui/Button";
import SortableTh from "../../ui/SortableTh";
import type { IzinPiketItem } from "../../../types";

interface IzinPiketTabProps {
  filteredIzinPiket?: IzinPiketItem[];
  paginatedIzinPiket?: IzinPiketItem[];
  startIndex?: number;
  endIndex?: number;
  onOpenSlipModal?: (item: IzinPiketItem) => void;
  onDeleteIzin?: (id: number, nama: string) => void;
}

function TipeLabel({ tipe }: { tipe: string }) {
  const isMasuk = tipe === "Izin Masuk";
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm text-slate-700">
      <span
        aria-hidden
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
          isMasuk ? "bg-emerald-500" : "bg-amber-500"
        }`}
      />
      {tipe}
    </span>
  );
}

export default function IzinPiketTab({
  filteredIzinPiket = [],
  paginatedIzinPiket = [],
  startIndex,
  endIndex,
  onOpenSlipModal,
  onDeleteIzin,
}: IzinPiketTabProps) {
  const { isAdmin } = useAuth();
  const { sorted, sortKey, sortDir, onSort } = useTableSort(
    filteredIzinPiket,
    "id",
    "desc",
    ["id", "tanggal", "jam_ke"],
  );

  const displayList = useMemo(() => {
    if (endIndex !== undefined) {
      return sorted.slice(startIndex ?? 0, endIndex);
    }
    return paginatedIzinPiket.length > 0 ? paginatedIzinPiket : sorted;
  }, [sorted, startIndex, endIndex, paginatedIzinPiket]);

  const sortProps = { sortKey, sortDir, onSort };

  const empty = (
    <div className="px-4 py-14 text-center">
      <p className="text-sm font-medium text-slate-700">
        Tidak ada data izin meja piket
      </p>
      <p className="mt-0.5 text-xs text-slate-500">
        Belum ada surat izin masuk atau keluar yang diterbitkan dari meja piket
        pada periode ini.
      </p>
    </div>
  );

  return (
    <div className="w-full min-w-0 max-w-full">
      {/* 1. Daftar (< lg) */}
      <div className="lg:hidden w-full min-w-0 max-w-full">
        {filteredIzinPiket.length === 0 ? (
          empty
        ) : (
          <ul className="divide-y divide-slate-100">
            {displayList.map((item) => (
              <li key={item.id} className="space-y-3 px-3.5 py-3.5 sm:px-4 sm:py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {item.nama}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      <span className="font-mono">{item.nis}</span>
                      <span className="mx-1.5 text-slate-300">·</span>
                      {item.kelas}
                    </p>
                  </div>
                  <TipeLabel tipe={item.tipe} />
                </div>

                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
                  <dt className="text-slate-500">Jam pelajaran</dt>
                  <dd className="text-right font-medium text-slate-800">
                    Jam ke-{item.jam_ke}
                  </dd>
                  <dt className="text-slate-500">Hari, tanggal</dt>
                  <dd className="text-right text-slate-800">
                    {item.hari}, {item.tanggal_formatted || item.tanggal}
                  </dd>
                  <dt className="text-slate-500">Petugas piket</dt>
                  <dd className="text-right text-slate-800">
                    {item.petugas_piket}
                  </dd>
                </dl>

                <p className="break-words border-l-2 border-slate-200 pl-3 text-sm leading-relaxed text-slate-700">
                  “{item.alasan}”
                </p>

                <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<Printer className="h-3.5 w-3.5" />}
                    onClick={() => onOpenSlipModal && onOpenSlipModal(item)}
                  >
                    Cetak Slip
                  </Button>
                  {isAdmin && onDeleteIzin && (
                    <Button
                      size="sm"
                      variant="dangerSoft"
                      icon={<Trash2 className="h-3.5 w-3.5" />}
                      aria-label="Hapus surat izin"
                      onClick={() => onDeleteIzin(item.id, item.nama)}
                    >
                      Hapus
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 2. Tabel (>= lg) */}
      <div className="hidden w-full min-w-0 max-w-full overflow-x-auto scroll-touch lg:block">
        <table className="w-full min-w-[760px] border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-[#F4F7FC] shadow-[0_1px_0_0_rgb(226,232,240)]">
            <tr>
              <th className="w-12 px-4 py-3.5 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500">
                No
              </th>
              <SortableTh label="Siswa" field="nama" {...sortProps} />
              <SortableTh
                label="Jenis Izin"
                field="tipe"
                align="center"
                {...sortProps}
              />
              <SortableTh
                label="Jam Ke-"
                field="jam_ke"
                align="center"
                {...sortProps}
              />
              <SortableTh
                label="Hari & Tanggal"
                field="tanggal"
                {...sortProps}
              />
              <SortableTh label="Alasan" field="alasan" {...sortProps} />
              <SortableTh
                label="Petugas Piket"
                field="petugas_piket"
                {...sortProps}
              />
              <th className="w-28 px-4 py-3.5 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredIzinPiket.length === 0 ? (
              <tr>
                <td colSpan={8}>{empty}</td>
              </tr>
            ) : (
              displayList.map((item, idx) => (
                <tr
                  key={item.id}
                  className="transition-colors hover:bg-slate-50/70"
                >
                  <td className="px-4 py-3.5 text-center font-mono text-xs tabular-nums text-slate-400">
                    {(startIndex ?? 0) + idx + 1}
                  </td>

                  <td className="px-4 py-3.5">
                    <p className="font-medium leading-tight text-slate-900">
                      {item.nama}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      <span className="font-mono text-slate-400">
                        {item.nis}
                      </span>
                      <span className="mx-1.5 text-slate-300">·</span>
                      {item.kelas}
                    </p>
                  </td>

                  <td className="px-4 py-3.5 text-center">
                    <TipeLabel tipe={item.tipe} />
                  </td>

                  <td className="px-4 py-3.5 text-center font-medium tabular-nums text-slate-800">
                    {item.jam_ke}
                  </td>

                  <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
                    <div>{item.hari}</div>
                    <div className="text-xs text-slate-400">
                      {item.tanggal_formatted || item.tanggal}
                    </div>
                  </td>

                  <td className="max-w-xs px-4 py-3.5">
                    <p className="truncate text-slate-700" title={item.alasan}>
                      “{item.alasan}”
                    </p>
                  </td>

                  <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">
                    <span
                      className="block max-w-[120px] truncate"
                      title={item.petugas_piket}
                    >
                      {item.petugas_piket}
                    </span>
                  </td>

                  <td className="px-4 py-3.5 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenSlipModal && onOpenSlipModal(item)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
                        title="Cetak E-Slip Resmi"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Slip</span>
                      </button>
                      {isAdmin && onDeleteIzin && (
                        <button
                          type="button"
                          onClick={() => onDeleteIzin(item.id, item.nama)}
                          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="Hapus Surat Izin (Khusus Admin)"
                          aria-label={`Hapus izin ${item.nama}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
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
