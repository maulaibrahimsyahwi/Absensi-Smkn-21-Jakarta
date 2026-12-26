import React from "react";
import { Link } from "react-router-dom";
import { Briefcase } from "lucide-react";
import {
  PORTAL_OUTLINE_BTN,
  PORTAL_SOLID_BTN,
  type PklStatusSummary,
} from "./portalSiswaTypes";

export interface PortalSiswaPklCardsProps {
  isAlumni: boolean;
  userKelas?: string | null;
  pklStatus: PklStatusSummary | null;
}

export default function PortalSiswaPklCards({
  isAlumni,
  userKelas,
  pklStatus,
}: PortalSiswaPklCardsProps): React.JSX.Element {
  const showActivePkl =
    !isAlumni && pklStatus?.has_active_pkl && pklStatus.active_placement;

  const showApplyPkl =
    !isAlumni &&
    !pklStatus?.has_active_pkl &&
    (pklStatus?.pending_placement || pklStatus?.pendaftaran_pkl_dibuka) &&
    (pklStatus?.is_kelas_xii ||
      String(userKelas || "")
        .trim()
        .toUpperCase()
        .startsWith("XII"));

  return (
    <>
      {/* Kartu PKL & Logbook Harian (Khusus Siswa Kelas XII dengan Penempatan PKL Aktif) */}
      {showActivePkl && pklStatus?.active_placement && (
        <section
          aria-label="Status PKL Kelas XII"
          className="rounded-[20px] border border-blue-200/80 bg-white shadow-[0_6px_22px_rgba(37,99,235,0.055)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#2563EB] text-white grid place-items-center shrink-0">
              <Briefcase className="w-5 h-5" strokeWidth={1.9} />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                  PKL Kelas XII · Aktif
                </p>
                {pklStatus.today_logbook ? (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Logbook tercatat (
                    {pklStatus.today_logbook.jam_absen?.slice(0, 5)} WIB)
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                    Batas aman s/d {pklStatus.cutoff_time || "15:00"} WIB
                  </span>
                )}
              </div>
              <p className="text-sm sm:text-base font-bold text-[#172554] truncate">
                {pklStatus.active_placement.nama_perusahaan}
              </p>
              <p className="text-xs text-slate-600">
                {pklStatus.active_placement.kota_perusahaan
                  ? `${pklStatus.active_placement.kota_perusahaan} · `
                  : ""}
                Absen harian dan isi logbook dari lokasi magang.
              </p>
            </div>
          </div>

          <Link
            to="/pkl"
            className={`${PORTAL_SOLID_BTN} w-full sm:w-auto shrink-0`}
          >
            <Briefcase className="w-4 h-4" />
            <span>
              {pklStatus.today_logbook
                ? "Lihat Logbook PKL"
                : "Absen & Isi Logbook"}
            </span>
          </Link>
        </section>
      )}

      {/* Kartu Pengajuan Mandiri PKL (Hanya muncul untuk Kelas XII jika Pendaftaran Dibuka oleh Admin atau ada pengajuan Menunggu) */}
      {showApplyPkl && (
        <section
          aria-label="Pengajuan PKL Kelas XII"
          className={`rounded-[20px] border shadow-[0_6px_22px_rgba(37,99,235,0.05)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 ${
            pklStatus?.pending_placement
              ? "border-amber-200 bg-amber-50/70"
              : "border-slate-200/75 bg-white"
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl grid place-items-center shrink-0 ${
                pklStatus?.pending_placement
                  ? "bg-amber-500 text-white"
                  : "bg-[#EAF2FF] text-[#2563EB]"
              }`}
            >
              <Briefcase className="w-5 h-5" strokeWidth={1.9} />
            </div>
            <div className="min-w-0 space-y-0.5">
              <p
                className={`text-xs font-bold uppercase tracking-wider ${
                  pklStatus?.pending_placement
                    ? "text-amber-700"
                    : "text-[#2563EB]"
                }`}
              >
                {pklStatus?.pending_placement
                  ? "Pengajuan PKL · Menunggu Persetujuan"
                  : "PKL Kelas XII · Pendaftaran Dibuka"}
              </p>
              <p className="text-sm sm:text-base font-bold text-[#172554] truncate">
                {pklStatus?.pending_placement
                  ? pklStatus.pending_placement.nama_perusahaan
                  : "Ajukan Penempatan Tempat Magang"}
              </p>
              <p className="text-xs text-slate-600">
                {pklStatus?.pending_placement
                  ? "Menunggu persetujuan Admin."
                  : "Pilih tempat magang dari daftar sekolah atau ajukan lokasi baru."}
              </p>
            </div>
          </div>

          <Link
            to="/pkl"
            className={`${pklStatus?.pending_placement ? PORTAL_OUTLINE_BTN : PORTAL_SOLID_BTN} w-full sm:w-auto shrink-0`}
          >
            <Briefcase className="w-4 h-4" />
            <span>
              {pklStatus?.pending_placement
                ? "Lihat Status Pengajuan"
                : "Ajukan Penempatan PKL"}
            </span>
          </Link>
        </section>
      )}
    </>
  );
}
