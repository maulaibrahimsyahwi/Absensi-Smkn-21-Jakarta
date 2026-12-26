import React, { useState } from "react";
import { ArrowLeft, BarChart3, FileText, LogOut, UserCog } from "lucide-react";
import { useNavigationHistory } from "../../context/NavigationHistoryContext";
import holidayLibraryImg from "../../assets/holiday library.webp";
import perpusBgImg from "../../assets/perpus-bg.webp";
import logoSMKN21 from "../../assets/Logo SMKN21.webp";
import ModalPreviewSuratEdaran from "../libur/ModalPreviewSuratEdaran";
import LogoutConfirm from "../common/LogoutConfirm";
import type { HolidayStatusToday } from "../../types/libur";

interface PerpusClosedViewProps {
  isHoliday: boolean;
  holidayStatus: HolidayStatusToday | null;
  isPerpus: boolean;
  backTarget: string;
  onOpenStatistik: () => void;
  onOpenProfile?: () => void;
}

export default function PerpusClosedView({
  isHoliday,
  holidayStatus,
  isPerpus,
  backTarget,
  onOpenStatistik,
  onOpenProfile,
}: PerpusClosedViewProps) {
  const { goBack } = useNavigationHistory();
  const [showSuratPreview, setShowSuratPreview] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const namaHariIni =
    holidayStatus?.nama_hari ||
    new Date().toLocaleDateString("id-ID", { weekday: "long" });
  const isSemesterBreak =
    holidayStatus?.holiday_event?.kategori === "libur_semester";

  return (
    <div className="fixed inset-0 h-dvh w-full bg-[#F5F8FF] overflow-hidden select-none z-50">
      {/* Latar Lingkungan Perpustakaan Full-Bleed */}
      <div
        className="absolute inset-0 z-0 pointer-events-none select-none overflow-hidden"
        aria-hidden="true"
      >
        <img
          src={perpusBgImg}
          alt=""
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-[#F5F8FF]/65 backdrop-blur-[2px]" />
      </div>

      <div className="relative z-10 w-full h-full overflow-y-auto no-scrollbar flex flex-col">
        {/* Header Ringkas Perpustakaan */}
        <header className="w-full shrink-0 border-b border-[#1769E8]/10 bg-white/55 backdrop-blur-[6px]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 h-[66px] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white border border-white/90 shadow-[0_6px_18px_rgba(16,28,59,0.08)] p-1.5 flex items-center justify-center shrink-0">
                <img
                  src={logoSMKN21}
                  alt="Logo SMKN 21 Jakarta"
                  className="w-full h-full object-contain"
                />
              </div>
              <span className="h-6 w-px bg-[#101C3B]/15 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#101C3B] leading-tight truncate">
                  SMKN 21 Jakarta
                </p>
                <p className="text-xs text-slate-500 leading-tight truncate">
                  Perpustakaan
                </p>
              </div>
            </div>

            {isPerpus ? (
              <div className="flex items-center gap-2 shrink-0">
                {onOpenProfile && (
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    title="Pengaturan Akun Petugas (Perlu Kata Sandi)"
                    aria-label="Pengaturan Akun Petugas"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/90 hover:bg-blue-50 border border-slate-200/80 hover:border-blue-200 text-slate-600 hover:text-[#1769E8] shadow-2xs transition cursor-pointer"
                  >
                    <UserCog className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmLogout(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/90 hover:bg-rose-50 border border-slate-200/80 hover:border-rose-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-rose-600 shadow-2xs transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => goBack(backTarget)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/90 hover:bg-white border border-[#1769E8]/15 px-3.5 py-2 text-xs font-semibold text-[#101C3B] shadow-2xs transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#1769E8]" />
                <span>Kembali</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-lg w-full p-6 sm:p-8 text-center space-y-5 my-auto animate-in fade-in duration-200">
            {/* Ilustrasi Libur Perpustakaan di Tengah */}
            <div className="flex justify-center">
              <img
                src={holidayLibraryImg}
                alt="Ilustrasi Perpustakaan Libur"
                className="mx-auto h-52 sm:h-80 w-auto object-contain select-none pointer-events-none"
              />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#101C3B]">
                {isHoliday
                  ? holidayStatus?.holiday_event?.nama || "Hari Libur Sekolah"
                  : `Hari Libur Akhir Pekan (${namaHariIni})`}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isHoliday
                  ? holidayStatus?.message ||
                    holidayStatus?.holiday_event?.keterangan ||
                    "Layanan perpustakaan SMKN 21 Jakarta sedang diliburkan sesuai kalender akademik."
                  : "Layanan presensi kunjungan perpustakaan SMKN 21 Jakarta hanya dibuka pada hari sekolah aktif (Senin s/d Jumat)."}
              </p>
              <p className="text-xs text-slate-500">
                {isHoliday
                  ? "Layanan kunjungan dan buku tamu akan dibuka kembali pada hari sekolah aktif berikutnya."
                  : "Layanan perpustakaan akan dibuka kembali pada hari Senin."}
              </p>

              {holidayStatus?.holiday_event?.lampiran_surat && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShowSuratPreview(true)}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-blue-50 hover:bg-blue-100 text-[#1769E8] border border-blue-200 font-semibold rounded-xl transition text-xs cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-[#1769E8]" />
                    <span>Lihat Surat Edaran Resmi</span>
                  </button>
                </div>
              )}
            </div>

            <div className="pt-1 space-y-2.5">
              <button
                type="button"
                onClick={onOpenStatistik}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-[#1769E8] hover:bg-[#1256C7] text-white font-semibold rounded-xl shadow-[0_8px_20px_rgba(23,105,232,0.28)] transition text-sm cursor-pointer"
              >
                <BarChart3 className="w-4 h-4" />
                <span>Lihat Statistik Perpustakaan</span>
              </button>
            </div>
          </div>
        </main>
      </div>

      <ModalPreviewSuratEdaran
        isOpen={showSuratPreview}
        onClose={() => setShowSuratPreview(false)}
        suratData={holidayStatus?.holiday_event ?? null}
      />
      <LogoutConfirm
        isOpen={confirmLogout}
        onClose={() => setConfirmLogout(false)}
      />
    </div>
  );
}
