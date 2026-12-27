import React from "react";
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  Info,
  Lock,
} from "lucide-react";
import CustomDatePicker from "../CustomDatePicker";
import iconSakitImg from "../../assets/icon-sakit.webp";
import iconIzinImg from "../../assets/icon-izin.webp";
import type { JenisIzin, SiswaRingkas } from "./pengajuanIzinTypes";

export interface IzinIdentityAndReasonPanelProps {
  isSiswa: boolean;
  nis: string;
  onNisChange: (value: string) => void;
  checkingNis: boolean;
  siswaData: SiswaRingkas | null;
  nisError: string;
  jenis: JenisIzin;
  onJenisChange: (jenis: JenisIzin) => void;
  tanggalMulai: string;
  onTanggalMulaiChange: (val: string) => void;
  tanggalSelesai: string;
  onTanggalSelesaiChange: (val: string) => void;
  durasiHari: number;
  alasan: string;
  onAlasanChange: (val: string) => void;
}

export default function IzinIdentityAndReasonPanel({
  isSiswa,
  nis,
  onNisChange,
  checkingNis,
  siswaData,
  nisError,
  jenis,
  onJenisChange,
  tanggalMulai,
  onTanggalMulaiChange,
  tanggalSelesai,
  onTanggalSelesaiChange,
  durasiHari,
  alasan,
  onAlasanChange,
}: IzinIdentityAndReasonPanelProps): React.JSX.Element {
  return (
    <div className="lg:col-span-7 bg-white rounded-[22px] border border-white/95 shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] p-5 sm:p-6 flex flex-col justify-between gap-4">
      <div className="space-y-4">
        {/* Field 1: NIS Siswa */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="izin-nis-siswa"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
            >
              Nomor Induk Siswa (NIS) <span className="text-rose-500">*</span>
            </label>
            {siswaData && (
              <span className="text-xs font-semibold text-emerald-700">
                {siswaData.nama}
                {siswaData.kelas ? ` · ${siswaData.kelas}` : ""}
              </span>
            )}
          </div>
          <div className="relative">
            <input
              id="izin-nis-siswa"
              type="text"
              value={nis}
              readOnly={isSiswa}
              onChange={isSiswa ? undefined : (e) => onNisChange(e.target.value)}
              placeholder="Ketik NIS siswa (contoh: 21102)"
              maxLength={18}
              className={`w-full px-3.5 py-2.5 text-sm rounded-xl focus:outline-hidden transition-all ${
                isSiswa
                  ? "bg-slate-100/90 border border-slate-300 text-slate-700 font-mono font-bold cursor-not-allowed select-none"
                  : siswaData
                    ? "bg-slate-50 border border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:bg-white"
                    : nisError
                      ? "bg-slate-50 border border-rose-500 focus:ring-2 focus:ring-rose-500/20 focus:bg-white"
                      : "bg-slate-50 border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:bg-white"
              }`}
              required
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-slate-400">
              {isSiswa ? (
                <Lock className="w-4 h-4 text-blue-600" />
              ) : (
                <>
                  {checkingNis && (
                    <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                  )}
                  {siswaData && !checkingNis && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  )}
                </>
              )}
            </div>
          </div>
          {nisError && (
            <p className="mt-1.5 text-xs text-rose-600 flex items-center gap-1 font-medium">
              <AlertCircle className="w-3.5 h-3.5" />
              {nisError}
            </p>
          )}
        </div>

        {/* Field 2: Tipe Izin (Sakit vs Izin) */}
        <div>
          <p className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
            Jenis Ketidakhadiran <span className="text-rose-500">*</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onJenisChange("Sakit")}
              className={`p-3.5 rounded-xl border text-left flex items-center gap-3 transition-colors duration-150 cursor-pointer ${
                jenis === "Sakit"
                  ? "border-rose-500 bg-rose-50/70 ring-2 ring-rose-500/20"
                  : "border-slate-200 hover:border-slate-300 bg-white"
              }`}
            >
              <div className="w-11 h-11 flex items-center justify-center flex-shrink-0">
                <img
                  src={iconSakitImg}
                  alt="Ikon Sakit"
                  className="w-full h-full object-contain select-none pointer-events-none"
                />
              </div>
              <div>
                <div className="font-bold text-slate-900 text-sm">Sakit</div>
                <div className="text-[11px] text-slate-500">
                  Surat dokter / keterangan medis
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onJenisChange("Izin")}
              className={`p-3.5 rounded-xl border text-left flex items-center gap-3 transition-colors duration-150 cursor-pointer ${
                jenis === "Izin"
                  ? "border-amber-500 bg-amber-50/70 ring-2 ring-amber-500/20"
                  : "border-slate-200 hover:border-slate-300 bg-white"
              }`}
            >
              <div className="w-11 h-11 flex items-center justify-center flex-shrink-0">
                <img
                  src={iconIzinImg}
                  alt="Ikon Izin"
                  className="w-full h-full object-contain select-none pointer-events-none"
                />
              </div>
              <div>
                <div className="font-bold text-slate-900 text-sm">Izin</div>
                <div className="text-[11px] text-slate-500">
                  Keperluan keluarga / mendesak
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Field 3: Rentang Tanggal & Durasi */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <p className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Tanggal Mulai <span className="text-rose-500">*</span>
              </p>
              <CustomDatePicker
                value={tanggalMulai}
                onChange={onTanggalMulaiChange}
                className="w-full"
                placeholder="Pilih tanggal mulai..."
              />
            </div>

            <div>
              <p className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Tanggal Selesai <span className="text-rose-500">*</span>
              </p>
              <CustomDatePicker
                value={tanggalSelesai}
                minDate={tanggalMulai}
                onChange={onTanggalSelesaiChange}
                className="w-full"
                align="right"
                placeholder="Pilih tanggal selesai..."
              />
            </div>
          </div>

          <div className="px-3.5 py-2 rounded-xl bg-blue-50/60 border border-blue-100 flex items-center justify-between text-xs text-blue-800">
            <span>Durasi Ketidakhadiran</span>
            <span className="font-bold px-2.5 py-0.5 rounded-mdtabular-nums">
              {durasiHari} Hari
            </span>
          </div>
        </div>

        {/* Field 4: Alasan / Keterangan */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="izin-alasan-keterangan"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
            >
              Alasan / Keterangan <span className="text-rose-500">*</span>
            </label>
            <span
              className={`text-[11px] font-mono font-semibold ${
                alasan.length >= 200
                  ? "text-rose-600 font-bold"
                  : alasan.length > 160
                    ? "text-amber-600"
                    : "text-slate-400"
              }`}
            >
              {alasan.length} / 200 karakter
            </span>
          </div>
          <textarea
            id="izin-alasan-keterangan"
            rows={3}
            maxLength={200}
            value={alasan}
            onChange={(e) => onAlasanChange(e.target.value)}
            placeholder={
              jenis === "Sakit"
                ? "Contoh: Demam tinggi dan flu sejak kemarin, dokter menyarankan istirahat di rumah..."
                : "Contoh: Menghadiri acara pernikahan keluarga inti di luar kota..."
            }
            className={`w-full px-3.5 py-2.5 text-sm bg-slate-50 border rounded-xl focus:outline-hidden focus:ring-2 focus:bg-white transition-all resize-none ${
              alasan.length >= 200
                ? "border-amber-400 focus:ring-amber-500/20"
                : "border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            }`}
            required
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Tuliskan keterangan secara ringkas dan jelas (maksimal 200
            karakter).
          </p>
        </div>
      </div>

      {/* Info Verifikasi */}
      <div className="p-3 bg-amber-50/60 border border-amber-200/70 rounded-xl flex items-start gap-2.5 text-xs text-amber-800">
        <Info className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-600" />
        <span>
          Setelah formulir dikirim, Guru Piket atau Wali Kelas akan
          memverifikasi permohonan ini di Dashboard Presensi agar kehadiran
          resmi tercatat sebagai <strong>{jenis}</strong>.
        </span>
      </div>
    </div>
  );
}
