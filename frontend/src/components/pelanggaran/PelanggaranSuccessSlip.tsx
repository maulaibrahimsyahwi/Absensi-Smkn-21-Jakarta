import React from "react";
import { CheckCircle2, Printer } from "lucide-react";
import logoSMKN21 from "../../assets/Logo SMKN21.webp";
import { SCHOOL_PROFILE } from "../../constants/schoolProfile";
import type { PelanggaranSuccessPayload } from "./catatPelanggaranTypes";

export interface PelanggaranSuccessSlipProps {
  successData: PelanggaranSuccessPayload;
  onPrintSlip: () => void;
  onResetForm: () => void;
  onFinish: () => void;
}

export default function PelanggaranSuccessSlip({
  successData,
  onPrintSlip,
  onResetForm,
  onFinish,
}: PelanggaranSuccessSlipProps): React.JSX.Element {
  return (
    <>
      {/* Cetak Slip Bukti Pelanggaran (Tampil hanya saat cetak) */}
      <div className="print-only hidden p-8 text-black bg-white">
        <div className="text-center border-b-2 border-black pb-4 mb-4 flex items-center justify-center gap-4">
          <img src={logoSMKN21} alt="Logo SMKN 21" className="w-16 h-16" />
          <div>
            <h1 className="text-lg font-bold uppercase tracking-wider">
              {SCHOOL_PROFILE.nama}
            </h1>
            <p className="text-xs">{SCHOOL_PROFILE.alamat}</p>
            <p className="text-xs font-bold mt-1 uppercase">
              {successData.kategori === "Prestasi"
                ? "Surat Keterangan Pencatatan Prestasi & Apresiasi Siswa"
                : "Surat Bukti Catatan Pelanggaran Kedisiplinan Siswa"}
            </p>
          </div>
        </div>

        <table role="presentation" className="w-full text-xs mb-6">
          <tbody>
            <tr>
              <td className="w-36 py-1 font-semibold">Nama Siswa</td>
              <td className="py-1">: {successData.nama_siswa}</td>
            </tr>
            <tr>
              <td className="py-1 font-semibold">NIS / Kelas</td>
              <td className="py-1">
                : {successData.nis} / {successData.kelas}
              </td>
            </tr>
            <tr>
              <td className="py-1 font-semibold">Waktu Kejadian</td>
              <td className="py-1">
                : {successData.tanggal_waktu_formatted} WIB
              </td>
            </tr>
            <tr>
              <td className="py-1 font-semibold">
                {successData.kategori === "Prestasi"
                  ? "Bentuk Prestasi"
                  : "Jenis Pelanggaran"}
              </td>
              <td className="py-1 font-bold">
                : {successData.jenis_pelanggaran}
              </td>
            </tr>
            <tr>
              <td className="py-1 font-semibold">
                {successData.kategori === "Prestasi"
                  ? "Poin Reward"
                  : "Bobot Poin"}
              </td>
              <td className="py-1 font-bold">
                : {successData.poin} Poin{" "}
                {successData.kategori === "Prestasi" ? "(Apresiasi)" : ""}
              </td>
            </tr>
            <tr>
              <td className="py-1 font-semibold">
                {successData.kategori === "Prestasi"
                  ? "Guru Pembina / Penilai"
                  : "Guru / Tendik Penegur"}
              </td>
              <td className="py-1">: {successData.nama_penanggung_jawab}</td>
            </tr>
          </tbody>
        </table>

        <div className="grid grid-cols-2 gap-8 text-center text-xs mt-10">
          <div>
            <p className="mb-2">
              {successData.kategori === "Prestasi"
                ? "Siswa Penerima Penghargaan,"
                : "Siswa yang Bersangkutan,"}
            </p>
            <div className="h-20 flex items-center justify-center">
              {successData.tanda_tangan_siswa ? (
                <img
                  src={successData.tanda_tangan_siswa}
                  alt="Tanda Tangan Siswa"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <div className="h-16" />
              )}
            </div>
            <p className="font-bold underline mt-1">{successData.nama_siswa}</p>
            <p>NIS: {successData.nis}</p>
          </div>

          <div>
            <p className="mb-2">
              {successData.kategori === "Prestasi"
                ? "Guru Pembina / Penilai,"
                : "Guru / Tendik Penegur,"}
            </p>
            <div className="h-20 flex items-center justify-center" />
            <p className="font-bold underline mt-1">
              {successData.nama_penanggung_jawab}
            </p>
            <p>NIP / Identitas Petugas</p>
          </div>
        </div>
      </div>

      {/* Slip Sukses di Layar */}
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 p-5 sm:p-7 shadow-sm space-y-5 animate-in fade-in">
        <div className="flex items-center gap-3 text-emerald-700 bg-emerald-50 border border-emerald-200 p-4 rounded-2xl">
          <CheckCircle2 className="w-6 h-6 shrink-0" />
          <div>
            <h2 className="font-bold text-sm sm:text-base">
              {successData.kategori === "Prestasi"
                ? "Catatan Prestasi Berhasil Disimpan!"
                : "Catatan Pelanggaran Berhasil Disimpan!"}
            </h2>
            <p className="text-xs text-emerald-700/90 mt-0.5">
              Data telah tercatat ke dalam buku saku kedisiplinan resmi SMKN 21
              Jakarta.
            </p>
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-200 pb-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {successData.kategori === "Prestasi"
                  ? "Bentuk Prestasi"
                  : "Jenis Pelanggaran"}
              </span>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 mt-0.5">
                {successData.jenis_pelanggaran}
              </h3>
            </div>
            <div className="text-left sm:text-right">
              <span
                className={`text-xl font-extrabold ${
                  successData.kategori === "Prestasi"
                    ? "text-emerald-600"
                    : "text-rose-600"
                }`}
              >
                {successData.kategori === "Prestasi"
                  ? `+${successData.poin} Poin Reward`
                  : `${successData.poin} Poin`}
              </span>
              <p className="text-[11px] text-slate-500">
                {successData.tanggal_waktu_formatted}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-slate-400 font-semibold block mb-0.5">
                Nama Siswa
              </span>
              <span className="text-slate-900 font-bold text-sm block">
                {successData.nama_siswa}
              </span>
              <p className="text-slate-500">
                Kelas {successData.kelas} • NIS {successData.nis}
              </p>
            </div>
            <div>
              <span className="text-slate-400 font-semibold block mb-0.5">
                {successData.kategori === "Prestasi"
                  ? "Guru Pembina / Penilai"
                  : "Guru / Tendik Penegur"}
              </span>
              <span className="text-slate-900 font-bold text-sm block">
                {successData.nama_penanggung_jawab}
              </span>
            </div>
          </div>

          {/* Tanda Tangan Siswa */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-slate-500 block font-medium">
                {successData.kategori === "Prestasi"
                  ? "Tanda Tangan Penerima Apresiasi"
                  : "Tanda Tangan Pengakuan Siswa"}
              </span>
              <div className="w-36 h-18 border border-slate-200 bg-white rounded-xl mt-1 flex items-center justify-center overflow-hidden">
                {successData.tanda_tangan_siswa ? (
                  <img
                    src={successData.tanda_tangan_siswa}
                    alt="Tanda Tangan Siswa"
                    className="max-h-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] text-slate-400">
                    Tidak tersedia
                  </span>
                )}
              </div>
            </div>
            <div className="text-right text-[11px] text-slate-400">
              <p className="font-semibold text-slate-600">Tercatat Resmi</p>
              <p>SMKN 21 Jakarta</p>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2">
          <button
            type="button"
            onClick={onPrintSlip}
            className="press inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-11 bg-[#EEF5FF] hover:bg-[#DCEAFE] text-[#2563EB] rounded-full text-xs font-bold transition-all cursor-pointer w-full sm:w-auto"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Bukti</span>
          </button>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onResetForm}
              className="press px-5 py-2.5 min-h-11 bg-white hover:bg-[#F5F9FF] border border-[#DCE7FB] text-[#172554] rounded-full text-xs font-bold transition-all cursor-pointer text-center"
            >
              Catat Lainnya
            </button>
            <button
              type="button"
              onClick={onFinish}
              className="press px-5 py-2.5 min-h-11 bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white rounded-full text-xs font-bold transition-all cursor-pointer shadow-[0_8px_20px_rgba(37,99,235,0.24)] text-center"
            >
              Selesai
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
