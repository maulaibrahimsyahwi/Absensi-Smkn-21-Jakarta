import React, { useMemo } from "react";
import { Eye, MapPin } from "lucide-react";
import { useTableSort } from "../../../hooks/useTableSort";
import { useNewIds } from "../../../hooks/useNewIds";
import Button from "../../ui/Button";
import SortableTh from "../../ui/SortableTh";
import type { AksiVerifikasi } from "../../../services/izinService";
import type { PengajuanIzinItem } from "../../../types";

interface VerifikasiIzinTabProps {
  filteredPengajuan?: PengajuanIzinItem[];
  paginatedPengajuan?: PengajuanIzinItem[];
  startIndex?: number;
  endIndex?: number;
  statusIzinFilter: string;
  verifyingId?: number | null;
  onVerifikasi: (id: number, status: AksiVerifikasi) => void;
  onOpenRejectModal: (item: PengajuanIzinItem) => void;
  onOpenSuratModal: (item: PengajuanIzinItem) => void;
}

const STATUS_DOT = {
  Menunggu: "bg-amber-500",
  Disetujui: "bg-emerald-500",
  Ditolak: "bg-rose-500",
} as const;

const dotOf = (status?: string) =>
  STATUS_DOT[status as keyof typeof STATUS_DOT] ?? STATUS_DOT.Ditolak;

function Dot({ className }: { className: string }) {
  return (
    <span
      aria-hidden
      className={`h-1.5 w-1.5 shrink-0 rounded-full ${className}`}
    />
  );
}

export default function VerifikasiIzinTab({
  filteredPengajuan = [],
  paginatedPengajuan = [],
  startIndex,
  endIndex,
  statusIzinFilter,
  verifyingId,
  onVerifikasi,
  onOpenRejectModal,
  onOpenSuratModal,
}: VerifikasiIzinTabProps) {
  const { sorted, sortKey, sortDir, onSort } = useTableSort(
    filteredPengajuan,
    "created_at",
    "desc",
    ["created_at", "tanggal_mulai"],
  );

  const displayList = useMemo(() => {
    if (endIndex !== undefined) {
      return sorted.slice(startIndex ?? 0, endIndex);
    }
    return paginatedPengajuan.length > 0 ? paginatedPengajuan : sorted;
  }, [sorted, startIndex, endIndex, paginatedPengajuan]);

  const ids = useMemo(
    () => filteredPengajuan.map((p) => p.id),
    [filteredPengajuan],
  );
  const fresh = useNewIds(ids);

  const sortProps = { sortKey, sortDir, onSort };

  const empty = (
    <div className="px-4 py-14 text-center">
      <p className="text-sm font-medium text-slate-700">
        Tidak ada pengajuan izin / sakit
      </p>
      <p className="mt-0.5 text-xs text-slate-500">
        {statusIzinFilter !== "ALL"
          ? `Tidak ada pengajuan dengan status '${statusIzinFilter}'.`
          : "Belum ada pengajuan izin yang dikirimkan oleh siswa/orang tua."}
      </p>
    </div>
  );

  return (
    <div className="w-full min-w-0 max-w-full">
      {/* 1. Daftar (< lg) */}
      <div className="lg:hidden w-full min-w-0 max-w-full">
        {filteredPengajuan.length === 0 ? (
          empty
        ) : (
          <ul className="divide-y divide-slate-100">
            {displayList.map((item) => {
              const isMenunggu = item.status_pengajuan === "Menunggu";
              const busy = verifyingId === item.id;
              const mapsHref =
                item.latitude && item.longitude
                  ? item.maps_url ||
                    `https://www.google.com/maps?q=${item.latitude},${item.longitude}`
                  : null;

              return (
                <li
                  key={item.id}
                  className={`space-y-3 px-3.5 py-3.5 sm:px-4 sm:py-4 ${
                    fresh.has(item.id) ? "animate-flash" : ""
                  }`}
                >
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
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-slate-700">
                      <Dot className={dotOf(item.status_pengajuan)} />
                      {item.status_pengajuan}
                    </span>
                  </div>

                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
                    <dt className="text-slate-500">Jenis</dt>
                    <dd className="text-right font-medium text-slate-800">
                      {item.jenis}
                    </dd>
                    <dt className="text-slate-500">Periode</dt>
                    <dd className="text-right tabular-nums text-slate-800">
                      {item.tanggal_mulai} s/d {item.tanggal_selesai}
                    </dd>
                  </dl>

                  <p className="break-words border-l-2 border-slate-200 pl-3 text-sm leading-relaxed text-slate-700">
                    “{item.alasan}”
                  </p>
                  {item.catatan_guru && (
                    <p className="text-xs text-slate-600">
                      <span className="font-medium text-slate-700">
                        Catatan guru:
                      </span>{" "}
                      {item.catatan_guru}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    {item.surat_bukti ? (
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<Eye className="h-3.5 w-3.5" />}
                        onClick={() => onOpenSuratModal(item)}
                      >
                        Lihat bukti
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-400">
                        Tanpa lampiran foto
                      </span>
                    )}
                    {mapsHref && (
                      <a
                        href={mapsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-700"
                      >
                        <MapPin className="h-3.5 w-3.5" /> Lokasi
                      </a>
                    )}
                  </div>

                  {isMenunggu && (
                    <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                      <Button
                        variant="dangerSoft"
                        disabled={busy}
                        onClick={() => onOpenRejectModal(item)}
                      >
                        Tolak
                      </Button>
                      <Button
                        variant="success"
                        loading={busy}
                        onClick={() => onVerifikasi(item.id, "Disetujui")}
                      >
                        Setujui
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* 2. Tabel (>= lg) */}
      <div className="hidden w-full min-w-0 max-w-full overflow-x-auto scroll-touch lg:block">
        <table className="w-full min-w-[920px] border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-[#F4F7FC] shadow-[0_1px_0_0_rgb(226,232,240)]">
            <tr>
              <SortableTh
                label="Waktu Pengajuan"
                field="created_at"
                {...sortProps}
              />
              <SortableTh label="Siswa" field="nama" {...sortProps} />
              <SortableTh
                label="Jenis"
                field="jenis"
                align="center"
                {...sortProps}
              />
              <SortableTh
                label="Periode"
                field="tanggal_mulai"
                {...sortProps}
              />
              <SortableTh label="Alasan" field="alasan" {...sortProps} />
              <th className="px-4 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Bukti
              </th>
              <th className="px-4 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Lokasi GPS
              </th>
              <SortableTh
                label="Status"
                field="status_pengajuan"
                align="center"
                {...sortProps}
              />
              <th className="px-5 py-3.5 text-right text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Verifikasi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredPengajuan.length === 0 ? (
              <tr>
                <td colSpan={9}>{empty}</td>
              </tr>
            ) : (
              displayList.map((item) => {
                const isMenunggu = item.status_pengajuan === "Menunggu";
                const busy = verifyingId === item.id;
                return (
                  <tr
                    key={item.id}
                    className={`transition-colors hover:bg-slate-50/70 ${
                      fresh.has(item.id) ? "animate-flash" : ""
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-4 text-xs tabular-nums text-slate-500">
                      {item.created_at || "-"}
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-medium text-slate-900">{item.nama}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.kelas}
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span className="font-mono text-slate-400">
                          {item.nis}
                        </span>
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-center">
                      <span className="inline-flex items-center gap-1.5 text-sm text-slate-700">
                        <Dot
                          className={
                            item.jenis === "Sakit"
                              ? "bg-rose-500"
                              : "bg-amber-500"
                          }
                        />
                        {item.jenis}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-xs tabular-nums text-slate-700">
                      <div>{item.tanggal_mulai}</div>
                      <div className="text-slate-400">
                        s/d {item.tanggal_selesai}
                      </div>
                    </td>
                    <td className="min-w-[200px] max-w-[300px] px-4 py-4 text-xs text-slate-700">
                      <div>“{item.alasan}”</div>
                      {item.catatan_guru && (
                        <div className="mt-1.5 break-words border-l-2 border-slate-200 pl-2 text-slate-500">
                          <span className="font-medium text-slate-600">
                            Catatan:
                          </span>{" "}
                          {item.catatan_guru}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-center">
                      {item.surat_bukti ? (
                        <button
                          type="button"
                          onClick={() => onOpenSuratModal(item)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-700 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Lihat bukti
                        </button>
                      ) : (
                        <span className="text-xs text-slate-300">–</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-center">
                      {item.latitude && item.longitude ? (
                        <a
                          href={
                            item.maps_url ||
                            `https://www.google.com/maps?q=${item.latitude},${item.longitude}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-700"
                          title={`Koordinat: ${item.latitude}, ${item.longitude}`}
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          Maps
                        </a>
                      ) : (
                        <span className="text-xs text-slate-300">–</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-center">
                      <span className="inline-flex items-center gap-1.5 text-sm text-slate-700">
                        <Dot className={dotOf(item.status_pengajuan)} />
                        {item.status_pengajuan}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right">
                      {isMenunggu ? (
                        <div className="inline-flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="dangerSoft"
                            disabled={busy}
                            onClick={() => onOpenRejectModal(item)}
                          >
                            Tolak
                          </Button>
                          <Button
                            size="sm"
                            variant="success"
                            loading={busy}
                            onClick={() => onVerifikasi(item.id, "Disetujui")}
                          >
                            Setujui
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Selesai</span>
                      )}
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
