import React from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  MapPin,
  GraduationCap,
} from "lucide-react";
import { formatTanggalIndo } from "../CustomDatePicker";
import type { SubmittedIzinReceipt } from "./pengajuanIzinTypes";

export interface PengajuanIzinAlumniGateProps {
  userNama?: string;
  onGoBack: () => void;
}

export function PengajuanIzinAlumniGate({
  userNama,
  onGoBack,
}: PengajuanIzinAlumniGateProps): React.JSX.Element {
  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-8 text-center shadow-xs space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-amber-600">
          <GraduationCap className="w-7 h-7" />
        </div>
        <div>
          <span className="inline-block px-3 py-1 bg-amber-50 text-amber-800 text-xs font-semibold rounded-full mb-2 border border-amber-200">
            Status: Alumni / Lulus
          </span>
          <h2 className="text-xl font-bold text-slate-900">
            Akses Pengajuan Izin Tidak Tersedia
          </h2>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Halo, <strong>{userNama}</strong>. Akun Anda telah resmi berstatus
            sebagai Alumni SMKN 21 Jakarta. Surat permohonan izin atau sakit
            hanya diperuntukkan bagi siswa aktif.
          </p>
        </div>
        <div className="pt-1">
          <button
            type="button"
            onClick={onGoBack}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl transition text-sm cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali
          </button>
        </div>
      </div>
    </div>
  );
}

export interface PengajuanIzinReceiptCardProps {
  submittedData: SubmittedIzinReceipt;
  onReset: () => void;
  onGoBack: () => void;
}

export function PengajuanIzinReceiptCard({
  submittedData,
  onReset,
  onGoBack,
}: PengajuanIzinReceiptCardProps): React.JSX.Element {
  return (
    <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-emerald-200/90 shadow-xs overflow-hidden p-5 sm:p-8 animate-in fade-in duration-300 mt-2">
      <div className="text-center">
        <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto mb-4">
          <CheckCircle2 className="w-7 h-7" />
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mb-1">
          Surat Keterangan Berhasil Diajukan
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto mb-6">
          Pengajuan ketidakhadiran siswa telah masuk ke sistem dan menunggu
          verifikasi dari Guru Piket / Wali Kelas.
        </p>
      </div>

      <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 sm:p-5 mb-6 space-y-3 text-xs sm:text-sm">
        <div className="flex justify-between items-center pb-2.5 border-b border-slate-200/70">
          <span className="text-slate-500 font-medium">Nama Siswa</span>
          <span className="font-bold text-slate-900 text-right">
            {submittedData.nama}
          </span>
        </div>
        <div className="flex justify-between items-center pb-2.5 border-b border-slate-200/70">
          <span className="text-slate-500 font-medium">NIS & Kelas</span>
          <span className="font-semibold text-slate-800 text-right">
            {submittedData.nis} ({submittedData.kelas})
          </span>
        </div>
        <div className="flex justify-between items-center pb-2.5 border-b border-slate-200/70">
          <span className="text-slate-500 font-medium">Jenis Pengajuan</span>
          <span
            className={`inline-flex items-center gap-1 font-bold px-2.5 py-0.5 rounded-full text-xs ${
              submittedData.jenis === "Sakit"
                ? "bg-rose-100 text-rose-700 border border-rose-200"
                : "bg-amber-100 text-amber-800 border border-amber-200"
            }`}
          >
            {submittedData.jenis === "Sakit" ? "Sakit" : "Izin"}
          </span>
        </div>
        <div className="flex justify-between items-center pb-2.5 border-b border-slate-200/70">
          <span className="text-slate-500 font-medium">Periode</span>
          <span className="font-semibold text-slate-800 text-right">
            {formatTanggalIndo(submittedData.tanggal_mulai, false)} s/d{" "}
            {formatTanggalIndo(submittedData.tanggal_selesai, false)} (
            {submittedData.durasi} Hari)
          </span>
        </div>
        <div className="flex justify-between items-start pb-2.5 border-b border-slate-200/70 gap-4">
          <span className="text-slate-500 font-medium flex-shrink-0">
            Alasan
          </span>
          <span className="font-medium text-slate-700 text-right break-words leading-relaxed">
            {submittedData.alasan}
          </span>
        </div>
        {submittedData.latitude && submittedData.longitude && (
          <div className="flex justify-between items-center pb-2.5 border-b border-slate-200/70">
            <span className="text-slate-500 font-medium">Titik Lokasi GPS</span>
            <a
              href={`https://www.google.com/maps?q=${submittedData.latitude},${submittedData.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-700 text-xs bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200 hover:bg-blue-100 transition-colors"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Maps</span>
            </a>
          </div>
        )}
        <div className="flex justify-between items-center">
          <span className="text-slate-500 font-medium">Status Verifikasi</span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold text-xs bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3 h-3 animate-pulse" />
            Menunggu Konfirmasi Guru
          </span>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <button
          type="button"
          onClick={onReset}
          className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm transition-colors text-center cursor-pointer"
        >
          Ajukan Surat Lainnya
        </button>
        <button
          type="button"
          onClick={onGoBack}
          className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs sm:text-sm transition-colors border border-slate-200 text-center cursor-pointer"
        >
          Kembali
        </button>
      </div>
    </div>
  );
}
