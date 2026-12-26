import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight, ShieldAlert } from "lucide-react";
import { getKategoriPelanggaran } from "../../data/pelanggaranData";
import type { Pelanggaran } from "../../types/pelanggaran";
import Sheet, { SheetBody, SheetFooter, SheetHeader } from "../ui/Sheet";
import { PORTAL_SOLID_BTN } from "./portalSiswaTypes";

export interface PortalSiswaDisciplineSheetsProps {
  selectedPelanggaran: Pelanggaran | null;
  onCloseSelected: () => void;
  showAllPelanggaranSheet: boolean;
  onCloseAllSheet: () => void;
  pelanggaranList: Pelanggaran[];
  netPoinKedisiplinan: number;
  statusPembinaanLabel: string;
  isAlumni: boolean;
  onSelectFromAll: (item: Pelanggaran) => void;
}

export default function PortalSiswaDisciplineSheets({
  selectedPelanggaran,
  onCloseSelected,
  showAllPelanggaranSheet,
  onCloseAllSheet,
  pelanggaranList,
  netPoinKedisiplinan,
  statusPembinaanLabel,
  isAlumni,
  onSelectFromAll,
}: PortalSiswaDisciplineSheetsProps): React.JSX.Element {
  return (
    <>
      {/* Sheet Detail Satu Catatan Kedisiplinan */}
      <Sheet
        isOpen={Boolean(selectedPelanggaran)}
        onClose={onCloseSelected}
        size="md"
      >
        {selectedPelanggaran && (
          <>
            <SheetHeader
              title={
                selectedPelanggaran.kategori === "Prestasi"
                  ? "Detail Catatan Prestasi"
                  : "Detail Catatan Kedisiplinan"
              }
              subtitle={selectedPelanggaran.tanggal_waktu_formatted}
              onClose={onCloseSelected}
            />
            <SheetBody className="space-y-4">
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-[#F3F7FF]/70 p-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {selectedPelanggaran.kategori === "Prestasi"
                      ? "Bentuk Prestasi"
                      : "Jenis Pelanggaran"}
                  </p>
                  <p className="text-sm sm:text-base font-bold text-[#172554] mt-0.5">
                    {selectedPelanggaran.jenis_pelanggaran}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold tabular-nums ${
                    selectedPelanggaran.kategori === "Prestasi"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-rose-100 text-rose-700"
                  }`}
                >
                  {selectedPelanggaran.kategori === "Prestasi"
                    ? `${selectedPelanggaran.poin} Poin`
                    : `${selectedPelanggaran.poin} Poin`}
                </span>
              </div>

              <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white text-xs sm:text-sm">
                <div className="flex justify-between gap-3 px-4 py-3">
                  <dt className="text-slate-500">Kategori</dt>
                  <dd className="font-semibold text-[#172554]">
                    {selectedPelanggaran.kategori === "Prestasi"
                      ? "Prestasi / Apresiasi"
                      : getKategoriPelanggaran(selectedPelanggaran.poin).label}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 px-4 py-3">
                  <dt className="text-slate-500">Dicatat oleh</dt>
                  <dd className="font-semibold text-[#172554] text-right">
                    {selectedPelanggaran.nama_penanggung_jawab || "-"}
                  </dd>
                </div>
                {selectedPelanggaran.status_verifikasi && (
                  <div className="flex justify-between gap-3 px-4 py-3">
                    <dt className="text-slate-500">Status Verifikasi</dt>
                    <dd className="font-semibold text-[#172554]">
                      {selectedPelanggaran.status_verifikasi}
                    </dd>
                  </div>
                )}
                {selectedPelanggaran.keterangan && (
                  <div className="px-4 py-3 space-y-1">
                    <dt className="text-slate-500">Keterangan</dt>
                    <dd className="text-slate-700 leading-relaxed">
                      {selectedPelanggaran.keterangan}
                    </dd>
                  </div>
                )}
              </dl>

              {selectedPelanggaran.tanda_tangan_siswa && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-slate-600">
                    Tanda Tangan Konfirmasi Siswa
                  </p>
                  <div className="h-24 rounded-2xl border border-slate-200 bg-white p-2 flex items-center justify-center">
                    <img
                      src={selectedPelanggaran.tanda_tangan_siswa}
                      alt="Tanda Tangan Siswa"
                      className="max-h-full object-contain"
                    />
                  </div>
                </div>
              )}
            </SheetBody>
            <SheetFooter>
              <button
                type="button"
                onClick={onCloseSelected}
                className={PORTAL_SOLID_BTN}
              >
                Tutup
              </button>
            </SheetFooter>
          </>
        )}
      </Sheet>

      {/* Sheet Semua Catatan Buku Saku Kedisiplinan */}
      <Sheet
        isOpen={showAllPelanggaranSheet}
        onClose={onCloseAllSheet}
        size="md"
      >
        <SheetHeader
          title="Buku Saku Kedisiplinan"
          subtitle={`${netPoinKedisiplinan} Poin Bersih · ${statusPembinaanLabel}`}
          onClose={onCloseAllSheet}
        />
        <SheetBody className="p-0">
          {pelanggaranList.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {pelanggaranList.map((item) => {
                const isPrestasi = item.kategori === "Prestasi";
                const kat = getKategoriPelanggaran(item.poin);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSelectFromAll(item)}
                      className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F3F7FF]/60 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 space-y-0.5 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isPrestasi ? "bg-[#10B981]" : "bg-[#F43F5E]"
                            }`}
                          />
                          <span
                            className={`text-xs font-extrabold tabular-nums ${
                              isPrestasi ? "text-emerald-700" : "text-[#172554]"
                            }`}
                          >
                            {isPrestasi
                              ? `${item.poin} Poin`
                              : `${item.poin} Poin`}
                          </span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                            {isPrestasi ? "Prestasi" : kat.label}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-[#172554]">
                          {item.jenis_pelanggaran}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {item.nama_penanggung_jawab} ·{" "}
                          {item.tanggal_waktu_formatted}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="py-10 px-6 text-center text-sm text-slate-500">
              Belum ada catatan pelanggaran maupun prestasi.
            </div>
          )}
        </SheetBody>
        <SheetFooter className="justify-between">
          {!isAlumni ? (
            <Link
              to="/pelanggaran"
              onClick={onCloseAllSheet}
              className={PORTAL_SOLID_BTN}
            >
              <ShieldAlert className="w-4 h-4" />
              <span>Lapor Mandiri</span>
            </Link>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onCloseAllSheet}
            className="px-4 py-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Tutup
          </button>
        </SheetFooter>
      </Sheet>
    </>
  );
}
