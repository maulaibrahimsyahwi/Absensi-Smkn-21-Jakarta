import React, { useMemo, useState } from "react";
import { BarChart3, ChevronDown, ChevronUp, Eye, Loader2, PenTool } from "lucide-react";
import { getJurusanInfo } from "../../../constants/schoolData";
import { useTableSort } from "../../../hooks/useTableSort";
import presensiService from "../../../services/presensiService";
import SortableTh from "../../ui/SortableTh";
import Sheet, { SheetHeader, SheetBody, SheetFooter } from "../../ui/Sheet";
import Button from "../../ui/Button";
import PerpusStatistikPanel from "../../perpus/PerpusStatistikPanel";

export interface PerpustakaanItem {
  id?: number;
  siswa_id?: number | null;
  tipe_pengunjung?: "anggota" | "tamu";
  nis?: string;
  nama: string;
  kelas: string;
  status_instansi?: string | null;
  kontak_tamu?: string | null;
  has_signature?: boolean;
  tanda_tangan_tamu?: string | null;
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
  selectedBulan?: number;
  namaBulanTerpilih?: string;
  selectedTahun?: number;
  tipeFilter?: "ALL" | "anggota" | "tamu";
  onTipeFilterChange?: (val: "ALL" | "anggota" | "tamu") => void;
  counts?: { total: number; anggota: number; tamu: number };
}

export default function PerpustakaanTab({
  filteredPerpus = [],
  paginatedPerpus = [],
  startIndex,
  endIndex,
  periodeMode,
  selectedBulan,
  namaBulanTerpilih,
  selectedTahun,
  tipeFilter = "ALL",
  onTipeFilterChange,
  counts,
}: PerpustakaanTabProps) {
  const [showStats, setShowStats] = useState(true);
  const [sigPreview, setSigPreview] = useState<{
    loading: boolean;
    error?: string;
    record?: PerpustakaanItem | null;
  } | null>(null);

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

  const isGuestRow = (item: PerpustakaanItem) =>
    item.tipe_pengunjung === "tamu" || item.siswa_id === null;

  const openSignaturePreview = async (item: PerpustakaanItem) => {
    if (!item.id) return;
    setSigPreview({ loading: true, record: item });
    try {
      const res = await presensiService.getPerpusSignature(item.id);
      setSigPreview({
        loading: false,
        record: (res as any)?.data || item,
      });
    } catch (err: any) {
      setSigPreview({
        loading: false,
        record: item,
        error:
          err?.response?.data?.message ||
          "Gagal memuat tanda tangan digital tamu.",
      });
    }
  };

  const kelasOrInstansiLabel = (item: PerpustakaanItem) => {
    if (isGuestRow(item)) {
      return (
        <span className="text-slate-700">
          {item.status_instansi || item.kelas || "Tamu Sekolah"}
        </span>
      );
    }
    const kode = getJurusanInfo(item.kelas)?.kode;
    return (
      <>
        {item.kelas}
        {kode && kode !== item.kelas && (
          <span className="ml-1.5 text-slate-400">{kode}</span>
        )}
      </>
    );
  };

  const empty = (
    <div className="px-4 py-14 text-center">
      <p className="text-sm font-medium text-slate-700">
        Tidak ada data kunjungan perpustakaan
        {tipeFilter === "anggota"
          ? " (Anggota Sekolah)"
          : tipeFilter === "tamu"
            ? " (Tamu Sekolah)"
            : ""}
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
      {/* Bar Atas: Filter Kategori Pengunjung & Toggle Statistik Perpustakaan */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/50 px-3.5 py-2.5 sm:px-6">
        {onTipeFilterChange ? (
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white p-1">
            {(
              [
                {
                  id: "ALL",
                  label: "Semua",
                  count: counts?.total ?? filteredPerpus.length,
                },
                {
                  id: "anggota",
                  label: "Anggota Sekolah",
                  count: counts?.anggota,
                },
                {
                  id: "tamu",
                  label: "Tamu Sekolah",
                  count: counts?.tamu,
                },
              ] as const
            ).map((opt) => {
              const active = tipeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onTipeFilterChange(opt.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? "bg-blue-50 text-blue-700"
                      : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                  }`}
                >
                  <span>{opt.label}</span>
                  {opt.count !== undefined && (
                    <span
                      className={`tabular-nums ${
                        active ? "text-blue-600" : "text-slate-400"
                      }`}
                    >
                      {opt.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div />
        )}

        <button
          type="button"
          onClick={() => setShowStats((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition cursor-pointer"
        >
          <BarChart3 className="w-3.5 h-3.5 text-blue-600" />
          <span>{showStats ? "Sembunyikan Statistik" : "Tampilkan Statistik"}</span>
          {showStats ? (
            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          )}
        </button>
      </div>

      {/* Ringkasan Statistik Kehadiran Perpustakaan (Sinkron Periode Dashboard) */}
      {showStats && (
        <div className="border-b border-slate-200/80 bg-slate-50/40 px-3.5 py-4 sm:px-6 sm:py-5">
          <PerpusStatistikPanel
            embedded={true}
            periodeMode={periodeMode}
            selectedBulan={selectedBulan}
            selectedTahun={selectedTahun}
          />
        </div>
      )}

      {/* 1. Daftar (< md) */}
      <div className="md:hidden w-full min-w-0 max-w-full">
        {filteredPerpus.length === 0 ? (
          empty
        ) : (
          <ul className="divide-y divide-slate-100">
            {displayList.map((item, index) => {
              const guest = isGuestRow(item);
              return (
                <li
                  key={item.id || index}
                  className="space-y-1.5 px-3.5 py-3 sm:px-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {item.nama}
                      </p>
                      <span
                        className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold border ${
                          guest
                            ? "bg-blue-50 text-blue-700 border-blue-200/80"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200/80"
                        }`}
                      >
                        {guest ? "Tamu" : "Anggota"}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-500">
                      {item.waktu?.slice(11, 16) || item.waktu}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500">
                    {kelasOrInstansiLabel(item)}
                    {guest && item.kontak_tamu ? ` · ${item.kontak_tamu}` : ""}
                  </p>

                  <p className="text-sm text-slate-700">{item.keperluan}</p>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <p className="font-mono text-xs tabular-nums text-slate-400">
                      {item.waktu}
                    </p>
                    {item.has_signature && item.id && (
                      <button
                        type="button"
                        onClick={() => openSignaturePreview(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Lihat TTD</span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* 2. Tabel (>= md) */}
      <div className="hidden w-full min-w-0 max-w-full overflow-x-auto scroll-touch md:block">
        <table className="w-full min-w-[740px] border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_0_rgb(226,232,240)]">
            <tr>
              <SortableTh
                label="Waktu Kunjungan"
                field="waktu"
                {...sortProps}
              />
              <SortableTh
                label="Nama Pengunjung"
                field="nama"
                {...sortProps}
              />
              <SortableTh
                label="Kelas / Asal Instansi"
                field="kelas"
                {...sortProps}
              />
              <SortableTh
                label="Tujuan / Keperluan"
                field="keperluan"
                {...sortProps}
              />
              <th className="px-6 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                Tanda Tangan
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredPerpus.length === 0 ? (
              <tr>
                <td colSpan={5}>{empty}</td>
              </tr>
            ) : (
              displayList.map((item, index) => {
                const guest = isGuestRow(item);
                return (
                  <tr
                    key={item.id || index}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="whitespace-nowrap px-6 py-3 font-mono text-xs tabular-nums text-slate-500">
                      {item.waktu}
                    </td>
                    <td className="px-6 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-slate-900">
                          {item.nama}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold border ${
                            guest
                              ? "bg-blue-50 text-blue-700 border-blue-200/80"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200/80"
                          }`}
                        >
                          {guest ? "Tamu" : "Anggota"}
                        </span>
                      </div>
                      {guest && item.kontak_tamu ? (
                        <p className="mt-0.5 text-xs text-slate-500">
                          {item.kontak_tamu}
                        </p>
                      ) : !guest && item.nis && item.nis !== "-" ? (
                        <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                          NIS {item.nis}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-6 py-3 text-slate-700">
                      {kelasOrInstansiLabel(item)}
                    </td>
                    <td className="px-6 py-3 text-slate-700">
                      {item.keperluan}
                    </td>
                    <td className="whitespace-nowrap px-6 py-3 text-right">
                      {item.has_signature && item.id ? (
                        <button
                          type="button"
                          onClick={() => openSignaturePreview(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Lihat TTD</span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Sheet Preview Tanda Tangan Pengunjung (Anggota Terdaftar & Tamu) */}
      <Sheet
        isOpen={Boolean(sigPreview)}
        onClose={() => setSigPreview(null)}
        size="sm"
      >
        <SheetHeader
          title={
            sigPreview?.record && !isGuestRow(sigPreview.record)
              ? "Tanda Tangan Anggota"
              : "Tanda Tangan Tamu"
          }
          subtitle={
            sigPreview?.record
              ? `${sigPreview.record.nama} · ${sigPreview.record.waktu?.slice(0, 16) || ""} WIB`
              : "Memuat tanda tangan..."
          }
          icon={<PenTool className="w-5 h-5 text-blue-600" />}
          onClose={() => setSigPreview(null)}
        />
        <SheetBody className="space-y-3">
          {sigPreview?.loading ? (
            <div className="py-10 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
              <p className="text-xs">Memuat tanda tangan digital...</p>
            </div>
          ) : sigPreview?.error ? (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs font-medium text-rose-700">
              {sigPreview.error}
            </div>
          ) : sigPreview?.record ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">
                    {isGuestRow(sigPreview.record)
                      ? "Nama Tamu"
                      : "Nama Anggota"}
                  </span>
                  <span className="font-semibold text-slate-900 text-right">
                    {sigPreview.record.nama}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">
                    {isGuestRow(sigPreview.record)
                      ? "Status / Instansi"
                      : "Kelas / NIS"}
                  </span>
                  <span className="font-medium text-slate-800 text-right">
                    {isGuestRow(sigPreview.record)
                      ? sigPreview.record.status_instansi ||
                        sigPreview.record.kelas
                      : `${sigPreview.record.kelas}${sigPreview.record.nis && sigPreview.record.nis !== "-" ? ` · NIS ${sigPreview.record.nis}` : ""}`}
                  </span>
                </div>
                {sigPreview.record.kontak_tamu && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Kontak</span>
                    <span className="font-medium text-slate-800 text-right">
                      {sigPreview.record.kontak_tamu}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Keperluan</span>
                  <span className="font-medium text-slate-800 text-right">
                    {sigPreview.record.keperluan}
                  </span>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col items-center justify-center min-h-[150px] gap-2">
                {sigPreview.record.tanda_tangan_tamu ? (
                  <>
                    <img
                      src={sigPreview.record.tanda_tangan_tamu}
                      alt={`Tanda tangan ${sigPreview.record.nama}`}
                      className="max-h-40 w-auto object-contain"
                    />
                    {!isGuestRow(sigPreview.record) && (
                      <span className="text-[10px] font-semibold text-slate-400">
                        Tanda tangan digital terdaftar anggota sekolah
                      </span>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-slate-400">
                    Tanda tangan tidak tersedia.
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </SheetBody>
        <SheetFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setSigPreview(null)}
            className="w-full"
          >
            Tutup
          </Button>
        </SheetFooter>
      </Sheet>
    </div>
  );
}
