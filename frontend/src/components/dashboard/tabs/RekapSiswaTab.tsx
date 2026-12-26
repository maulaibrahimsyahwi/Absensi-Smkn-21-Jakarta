import React, { useMemo } from "react";
import { getJurusanInfo } from "../../../constants/schoolData";
import { useTableSort } from "../../../hooks/useTableSort";
import SortableTh from "../../ui/SortableTh";

export interface RekapSiswaItem {
  siswa_id: number;
  nama: string;
  nis: string;
  kelas: string;
  tepat_waktu: number;
  terlambat: number;
  sakit?: number;
  izin?: number;
  total_hadir: number;
  kunjungan_perpus: number;
  [key: string]: unknown;
}

interface RekapSiswaTabProps {
  filteredSiswa?: RekapSiswaItem[];
  paginatedSiswa?: RekapSiswaItem[];
  startIndex?: number;
  endIndex?: number;
}

function AttendanceBar({
  tepat,
  telat,
  sakit,
  izin,
}: {
  tepat: number;
  telat: number;
  sakit: number;
  izin: number;
}) {
  const total = tepat + telat + sakit + izin;
  const seg = [
    { v: tepat, c: "bg-emerald-500", l: "Tepat waktu" },
    { v: telat, c: "bg-amber-400", l: "Terlambat" },
    { v: sakit, c: "bg-rose-400", l: "Sakit" },
    { v: izin, c: "bg-blue-400", l: "Izin" },
  ];

  return (
    <div
      role="img"
      aria-label={seg.map((s) => `${s.l} ${s.v}`).join(", ")}
      className="flex h-1.5 overflow-hidden rounded-full bg-slate-100"
    >
      {total > 0 &&
        seg.map(
          (s) =>
            s.v > 0 && (
              <span
                key={s.l}
                className={s.c}
                style={{ width: `${(s.v / total) * 100}%` }}
              />
            ),
        )}
    </div>
  );
}

function StatusDot({ aktif }: { aktif: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-slate-600">
      <span
        aria-hidden
        className={`h-1.5 w-1.5 rounded-full ${aktif ? "bg-emerald-500" : "bg-slate-300"}`}
      />
      {aktif ? "Aktif" : "Belum ada presensi"}
    </span>
  );
}

// Angka nol diredupkan supaya mata langsung jatuh ke data yang berisi.
const num = (v: number) => (v > 0 ? "text-slate-900" : "text-slate-300");

function Empty() {
  return (
    <div className="px-4 py-14 text-center">
      <p className="text-sm font-medium text-slate-700">Tidak ada data siswa</p>
      <p className="mt-0.5 text-xs text-slate-500">
        Belum ada siswa terdaftar atau tidak cocok dengan filter pencarian.
      </p>
    </div>
  );
}

export default function RekapSiswaTab({
  filteredSiswa = [],
  paginatedSiswa = [],
  startIndex,
  endIndex,
}: RekapSiswaTabProps) {
  const { sorted, sortKey, sortDir, onSort } = useTableSort(
    filteredSiswa,
    "nama",
    "asc",
    [
      "tepat_waktu",
      "terlambat",
      "sakit",
      "izin",
      "total_hadir",
      "kunjungan_perpus",
    ],
  );

  const displayList = useMemo(() => {
    if (endIndex !== undefined) {
      return sorted.slice(startIndex ?? 0, endIndex);
    }
    return paginatedSiswa.length > 0 ? paginatedSiswa : sorted;
  }, [sorted, startIndex, endIndex, paginatedSiswa]);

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

  return (
    <div className="w-full min-w-0 max-w-full">
      {/* 1. Daftar (< lg) */}
      <div className="lg:hidden w-full min-w-0 max-w-full">
        {filteredSiswa.length === 0 ? (
          <Empty />
        ) : (
          <ul className="divide-y divide-slate-100">
            {displayList.map((item) => {
              const isAktif = item.total_hadir > 0;
              const metrics = [
                { l: "Tepat", v: String(item.tepat_waktu) },
                { l: "Telat", v: String(item.terlambat) },
                { l: "Sakit", v: String(item.sakit || 0) },
                { l: "Izin", v: String(item.izin || 0) },
                { l: "Hadir", v: `${item.total_hadir} hari` },
                { l: "Perpus", v: String(item.kunjungan_perpus) },
              ];

              return (
                <li key={item.siswa_id} className="space-y-3 px-3.5 py-3.5 sm:px-4 sm:py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {item.nama}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        <span className="font-mono">{item.nis}</span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        {kelasLabel(item.kelas)}
                      </p>
                    </div>
                    <StatusDot aktif={isAktif} />
                  </div>

                  <AttendanceBar
                    tepat={item.tepat_waktu}
                    telat={item.terlambat}
                    sakit={item.sakit || 0}
                    izin={item.izin || 0}
                  />

                  <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-md border border-slate-200 bg-slate-200 text-center sm:grid-cols-6">
                    {metrics.map((m) => (
                      <div key={m.l} className="bg-white px-1.5 py-1.5 sm:px-2">
                        <dt className="text-[10px] sm:text-[11px] text-slate-500">{m.l}</dt>
                        <dd className="text-xs sm:text-sm font-semibold tabular-nums text-slate-900 truncate">
                          {m.v}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* 2. Tabel (>= lg) */}
      <div className="hidden w-full min-w-0 max-w-full overflow-x-auto scroll-touch lg:block">
        <table className="w-full min-w-[760px] border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-[#F4F7FC] shadow-[0_1px_0_0_rgb(226,232,240)]">
            <tr>
              <SortableTh label="Siswa" field="nama" {...sortProps} />
              <SortableTh label="Kelas" field="kelas" {...sortProps} />
              <SortableTh
                label="Tepat Waktu"
                field="tepat_waktu"
                align="center"
                {...sortProps}
              />
              <SortableTh
                label="Terlambat"
                field="terlambat"
                align="center"
                {...sortProps}
              />
              <SortableTh
                label="Sakit"
                field="sakit"
                align="center"
                {...sortProps}
              />
              <SortableTh
                label="Izin"
                field="izin"
                align="center"
                {...sortProps}
              />
              <SortableTh
                label="Total Hadir"
                field="total_hadir"
                align="center"
                {...sortProps}
              />
              <SortableTh
                label="Kunjungan Perpus"
                field="kunjungan_perpus"
                align="center"
                {...sortProps}
              />
              <th className="px-6 py-3.5 text-right text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredSiswa.length === 0 ? (
              <tr>
                <td colSpan={9}>
                  <Empty />
                </td>
              </tr>
            ) : (
              displayList.map((item) => {
                const isAktif = item.total_hadir > 0;
                return (
                  <tr
                    key={item.siswa_id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-6 py-3">
                      <p className="font-medium text-slate-900">{item.nama}</p>
                      <p className="font-mono text-xs text-slate-400">
                        {item.nis}
                      </p>
                    </td>
                    <td className="px-6 py-3 text-slate-700">
                      {kelasLabel(item.kelas)}
                    </td>
                    <td
                      className={`px-4 py-3 text-center tabular-nums ${num(item.tepat_waktu)}`}
                    >
                      {item.tepat_waktu}
                    </td>
                    <td
                      className={`px-4 py-3 text-center tabular-nums ${num(item.terlambat)}`}
                    >
                      {item.terlambat}
                    </td>
                    <td
                      className={`px-4 py-3 text-center tabular-nums ${num(item.sakit || 0)}`}
                    >
                      {item.sakit || 0}
                    </td>
                    <td
                      className={`px-4 py-3 text-center tabular-nums ${num(item.izin || 0)}`}
                    >
                      {item.izin || 0}
                    </td>
                    <td className="px-4 py-3 text-center tabular-nums">
                      <span className="font-semibold text-slate-900">
                        {item.total_hadir}
                      </span>
                      <span className="ml-1 text-xs text-slate-400">hari</span>
                    </td>
                    <td
                      className={`px-4 py-3 text-center tabular-nums ${num(item.kunjungan_perpus)}`}
                    >
                      {item.kunjungan_perpus}
                    </td>
                    <td className="px-6 py-3 text-right">
                      <StatusDot aktif={isAktif} />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
