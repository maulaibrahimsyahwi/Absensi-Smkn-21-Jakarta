import React from "react";
import {
  CheckCircle2,
  MapPin,
  ExternalLink,
  Calendar,
  Building2,
  UserCheck,
} from "lucide-react";
import { BriefcaseDuotoneIcon } from "../ui/ThemeIcons";
import type { LogbookItem, PlacementInfo } from "./pklSiswaTypes";

export function PklSiswaNonXiiGate(): React.JSX.Element {
  return (
    <div className="bg-white rounded-[22px] border border-white/95 shadow-[0_12px_32px_rgba(37,99,235,0.065)] p-8 text-center space-y-2.5">
      <BriefcaseDuotoneIcon className="mx-auto w-11 h-11" />
      <h2 className="text-base font-extrabold text-[#172554]">
        Menu Khusus Siswa Kelas XII
      </h2>
      <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
        Menu pengajuan penempatan PKL, presensi magang, dan logbook harian hanya
        tersedia untuk siswa aktif Kelas XII SMKN 21 Jakarta.
      </p>
    </div>
  );
}

export interface PklSiswaPlacementCardProps {
  placement: PlacementInfo;
}

export function PklSiswaPlacementCard({
  placement,
}: PklSiswaPlacementCardProps): React.JSX.Element {
  return (
    <section className="bg-white rounded-[22px] border border-white/95 shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <span className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 grid place-items-center shrink-0">
            <Building2 className="w-5 h-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
              Lokasi Magang · {placement.tahun_ajaran}
            </p>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              {placement.nama_perusahaan}
            </h2>
            {(placement.alamat_perusahaan || placement.kota_perusahaan) && (
              <p className="text-xs text-slate-600">
                {[placement.alamat_perusahaan, placement.kota_perusahaan]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>
        </div>
        <div className="text-xs text-slate-600 space-y-1 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5">
          <p className="flex items-center gap-1.5 font-semibold text-slate-800 tabular-nums">
            <Calendar className="w-3.5 h-3.5 text-blue-600" />
            {placement.tanggal_mulai} s/d {placement.tanggal_selesai}
          </p>
          {placement.pembimbing_sekolah && (
            <p className="flex items-center gap-1.5 text-slate-500">
              <UserCheck className="w-3.5 h-3.5 text-slate-400" />
              Pembimbing: {placement.pembimbing_sekolah}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export interface PklSiswaTodayLogbookCardProps {
  todayLogbook: LogbookItem;
  onPreviewFoto: (url: string | null) => void;
}

export function PklSiswaTodayLogbookCard({
  todayLogbook,
  onPreviewFoto,
}: PklSiswaTodayLogbookCardProps): React.JSX.Element {
  return (
    <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 shadow-xs p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-emerald-600 text-white grid place-items-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              Presensi &amp; Logbook Hari Ini Selesai
            </p>
            <p className="text-base font-bold text-slate-900 mt-0.5">
              {todayLogbook.status_kehadiran} ·{" "}
              <span className="tabular-nums">
                {todayLogbook.jam_absen.slice(0, 5)} WIB
              </span>
            </p>
          </div>
        </div>
        {todayLogbook.maps_url && (
          <a
            href={todayLogbook.maps_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-200 bg-white hover:bg-emerald-50 text-xs font-semibold text-emerald-800 shadow-2xs transition-colors"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Lihat Lokasi GPS</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>

      <div className="rounded-xl bg-white border border-emerald-100 p-4 space-y-2 text-xs sm:text-sm">
        <p className="font-bold text-slate-800">Uraian Kegiatan:</p>
        <p className="text-slate-700 whitespace-pre-line leading-relaxed">
          {todayLogbook.kegiatan}
        </p>
        {todayLogbook.kendala && (
          <p className="text-xs text-slate-500 pt-1 border-t border-slate-100">
            <strong className="text-slate-700">Kendala:</strong>{" "}
            {todayLogbook.kendala}
          </p>
        )}
        {todayLogbook.foto_kegiatan && (
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onPreviewFoto(todayLogbook.foto_kegiatan || null)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 p-1.5 hover:border-blue-300 transition-colors cursor-pointer"
            >
              <img
                src={todayLogbook.foto_kegiatan}
                alt="Foto kegiatan PKL"
                className="h-16 w-24 object-cover rounded-lg"
              />
              <span className="text-xs font-semibold text-blue-600 pr-2">
                Perbesar foto
              </span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export interface PklSiswaHolidayNoticeProps {
  holidayMessage?: string | null;
}

export function PklSiswaHolidayNotice({
  holidayMessage,
}: PklSiswaHolidayNoticeProps): React.JSX.Element {
  return (
    <section className="bg-white rounded-2xl border border-amber-200 shadow-xs p-5 text-xs sm:text-sm text-amber-900 bg-amber-50/50">
      <p className="font-bold">Presensi PKL tidak dibuka hari ini</p>
      <p className="mt-1 text-slate-600">
        {holidayMessage ||
          "Hari ini akhir pekan atau hari libur sekolah resmi."}
      </p>
    </section>
  );
}

export interface PklSiswaOutOfPeriodNoticeProps {
  tanggalMulai: string;
  tanggalSelesai: string;
}

export function PklSiswaOutOfPeriodNotice({
  tanggalMulai,
  tanggalSelesai,
}: PklSiswaOutOfPeriodNoticeProps): React.JSX.Element {
  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 text-xs sm:text-sm text-slate-700">
      <p className="font-bold text-slate-900">
        Di luar rentang tanggal periode PKL
      </p>
      <p className="mt-1 text-slate-500">
        Periode penempatan Anda tercatat dari{" "}
        <strong className="text-slate-800">{tanggalMulai}</strong> hingga{" "}
        <strong className="text-slate-800">{tanggalSelesai}</strong>.
      </p>
    </section>
  );
}
