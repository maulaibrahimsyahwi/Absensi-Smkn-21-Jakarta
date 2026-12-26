import React from "react";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CalendarDays,
  Clock,
  FileText,
  Flag,
  LogOut,
  UserCog,
} from "lucide-react";
import { useNavigationHistory } from "../../context/NavigationHistoryContext";
import logoSMKN21 from "../../assets/Logo SMKN21.webp";
import perpusBgImg from "../../assets/perpus-bg.webp";
import perpusAnggotaImg from "../../assets/perpus-anggota.webp";
import perpusTamuImg from "../../assets/perpus-tamu.webp";
import type { HolidayStatusToday } from "../../types/libur";

interface PerpusSelectorViewProps {
  isPerpus: boolean;
  backTarget: string;
  currentTime: string;
  currentFullDate: string;
  isSpecialSchoolDay: boolean;
  holidayStatus: HolidayStatusToday | null;
  todayStats: { total: number; anggota: number; tamu: number };
  onStartMember: () => void;
  onStartGuest: () => void;
  onOpenStatistik: () => void;
  onOpenLog: () => void;
  onOpenProfile?: () => void;
  onRequestLogout: () => void;
}

/**
 * Ilustrasi ikon buku terbuka vektor berlapis dengan aksen cahaya keemasan
 * (selaras palet Primary Blue #1769E8 & Navy #101C3B).
 */
function OpenBookHeroIcon() {
  return (
    <svg
      viewBox="0 0 132 82"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-24 h-15 sm:w-28 sm:h-17 mx-auto drop-shadow-[0_10px_18px_rgba(23,105,232,0.18)] select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id="perpusCoverLeft"
          x1="12"
          y1="20"
          x2="62"
          y2="72"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#2A7BF6" />
          <stop offset="1" stopColor="#1454C9" />
        </linearGradient>
        <linearGradient
          id="perpusCoverRight"
          x1="62"
          y1="20"
          x2="108"
          y2="72"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#1769E8" />
          <stop offset="1" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient
          id="perpusPageLeft"
          x1="22"
          y1="14"
          x2="60"
          y2="62"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DCEAFF" />
        </linearGradient>
        <linearGradient
          id="perpusPageRight"
          x1="60"
          y1="14"
          x2="98"
          y2="62"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#F8FBFF" />
          <stop offset="1" stopColor="#CFE2FF" />
        </linearGradient>
      </defs>

      {/* Sampul biru buku (bawah) */}
      <path
        d="M17 26.5C17 23.8 19.3 21.8 22 22.2C36 24.1 49.5 29.2 60 36.2C70.5 29.2 84 24.1 98 22.2C100.7 21.8 103 23.8 103 26.5L108.5 64.5C108.9 67.1 106.9 69.5 104.2 69.5C87.2 69.4 72.5 72.1 62.6 76.2C60.9 76.9 59.1 76.9 57.4 76.2C47.5 72.1 32.8 69.4 15.8 69.5C13.1 69.5 11.1 67.1 11.5 64.5L17 26.5Z"
        fill="url(#perpusCoverLeft)"
      />
      <path
        d="M60 36.2C70.5 29.2 84 24.1 98 22.2C100.7 21.8 103 23.8 103 26.5L108.5 64.5C108.9 67.1 106.9 69.5 104.2 69.5C87.2 69.4 72.5 72.1 62.6 76.2C61.8 76.5 60.9 76.7 60 76.7V36.2Z"
        fill="url(#perpusCoverRight)"
      />

      {/* Lapisan lipatan tengah bawah */}
      <ellipse cx="60" cy="72.5" rx="9" ry="4" fill="#103E9E" />

      {/* Halaman kiri */}
      <path
        d="M23.5 17.5C23.9 15.1 26.1 13.5 28.5 13.9C41.2 15.9 52.2 21.1 60 28.2V66.8C50.6 61.5 36.9 58.6 19.6 59.2C17.8 59.3 16.4 57.7 16.7 55.9L23.5 17.5Z"
        fill="url(#perpusPageLeft)"
      />

      {/* Halaman kanan */}
      <path
        d="M96.5 17.5C96.1 15.1 93.9 13.5 91.5 13.9C78.8 15.9 67.8 21.1 60 28.2V66.8C69.4 61.5 83.1 58.6 100.4 59.2C102.2 59.3 103.6 57.7 103.3 55.9L96.5 17.5Z"
        fill="url(#perpusPageRight)"
      />

      {/* Bayangan lipatan tengah halaman */}
      <path
        d="M60 28.2V66.8"
        stroke="#93B8F8"
        strokeWidth="1.6"
        strokeLinecap="round"
      />

      {/* Garis teks halus pada halaman kiri & kanan */}
      <path
        d="M32 27.5C39 28.8 45.5 31 51 33.8M30 36.5C37.2 37.6 44 39.6 50 42.2M28.5 45.5C35.2 46.4 42 48.1 48 50.4"
        stroke="#B8D2FA"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M88 27.5C81 28.8 74.5 31 69 33.8M90 36.5C82.8 37.6 76 39.6 70 42.2M91.5 45.5C84.8 46.4 78 48.1 72 50.4"
        stroke="#B8D2FA"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* 3 percikan aksen cahaya keemasan di sisi kanan atas */}
      <path
        d="M111 19L117.5 10.5"
        stroke="#F59E0B"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <path
        d="M115.5 30.5L125 27.5"
        stroke="#F59E0B"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <path
        d="M115.5 42L124.5 45"
        stroke="#FBBF24"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function PerpusSelectorView({
  isPerpus,
  backTarget,
  currentTime,
  currentFullDate,
  isSpecialSchoolDay,
  holidayStatus,
  todayStats,
  onStartMember,
  onStartGuest,
  onOpenStatistik,
  onOpenLog,
  onOpenProfile,
  onRequestLogout,
}: PerpusSelectorViewProps) {
  const { goBack } = useNavigationHistory();
  return (
    <div className="fixed inset-0 h-dvh w-full bg-[#F5F8FF] overflow-hidden selection:bg-blue-100 selection:text-[#101C3B]">
      {/* Latar Lingkungan Perpustakaan Ilustratif Full-Bleed Edge-to-Edge */}
      <div className="absolute inset-0 z-0 pointer-events-none select-none overflow-hidden">
        <img
          src={perpusBgImg}
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover object-center"
        />
        {/* Penyeimbang keterbacaan tipis di area tengah agar teks & kartu tetap sangat tajam */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 68% 62% at 50% 48%, rgba(255,255,255,0.52) 0%, rgba(245,248,255,0.12) 68%, rgba(245,248,255,0.0) 100%)",
          }}
        />
      </div>

      {/* Lapisan Konten Scrollable tanpa Menggeser/Memotong Background */}
      <div className="relative z-10 w-full h-full overflow-y-auto no-scrollbar flex flex-col">
        {/* Header Minimalis dengan Pembatas Tipis */}
        <header className="relative z-20 w-full shrink-0 border-b border-[#1769E8]/10 bg-white/45 backdrop-blur-[6px]">
          <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 h-[68px] sm:h-[74px] flex items-center justify-between gap-3">
            {/* Kiri: Tombol Kembali (non-kiosk) + Logo SMKN 21 Jakarta & Subjudul Perpustakaan */}
            <div className="flex items-center gap-3 min-w-0">
              {!isPerpus && (
                <button
                  type="button"
                  onClick={() => goBack(backTarget)}
                  title="Kembali ke Portal"
                  aria-label="Kembali ke Portal"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/90 hover:bg-white border border-[#1769E8]/15 text-[#101C3B] shadow-[0_4px_14px_rgba(16,28,59,0.06)] transition cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}

              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white border border-white/90 shadow-[0_6px_18px_rgba(16,28,59,0.08)] p-1.5 flex items-center justify-center shrink-0">
                  <img
                    src={logoSMKN21}
                    alt="Logo SMKN 21 Jakarta"
                    className="w-full h-full object-contain"
                  />
                </div>
                <span
                  className="h-7 w-px bg-[#101C3B]/15 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-sm sm:text-[15px] font-bold tracking-tight text-[#101C3B] leading-tight truncate">
                    SMKN 21 Jakarta
                  </p>
                  <p className="text-xs font-medium text-slate-500 leading-tight mt-0.5 truncate">
                    Perpustakaan
                  </p>
                </div>
              </div>
            </div>

            {/* Kanan: Aksi Statistik & Log Ringkas + Jam Digital WIB */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenStatistik}
                title="Lihat Statistik Kunjungan Perpustakaan"
                className="inline-flex items-center gap-1.5 rounded-full bg-white/85 hover:bg-white border border-[#1769E8]/15 px-3 sm:px-3.5 py-2 text-xs font-semibold text-[#101C3B] shadow-[0_4px_14px_rgba(23,105,232,0.06)] transition cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5 text-[#1769E8] shrink-0" />
                <span className="hidden sm:inline">Statistik</span>
              </button>

              <button
                type="button"
                onClick={onOpenLog}
                title="Lihat Log Kunjungan Hari Ini"
                className="inline-flex items-center gap-1.5 rounded-full bg-white/85 hover:bg-white border border-[#8B65EF]/20 px-3 sm:px-3.5 py-2 text-xs font-semibold text-[#101C3B] shadow-[0_4px_14px_rgba(139,101,239,0.06)] transition cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#8B65EF] shrink-0" />
                <span className="hidden md:inline">Log</span>
                <span className="tabular-nums font-bold text-[#1769E8]">
                  ({todayStats.total})
                </span>
              </button>

              {/* Pill Jam Digital WIB */}
              <div className="inline-flex items-center gap-2 rounded-full bg-white/95 border border-[#A9C9FF]/60 px-3.5 sm:px-4 py-2 shadow-[0_6px_20px_rgba(23,105,232,0.09)] text-[#101C3B] text-xs sm:text-sm font-bold tabular-nums">
                <Clock className="w-4 h-4 text-[#1769E8] shrink-0" />
                <span>{currentTime}</span>
              </div>

              {isPerpus && (
                <>
                  {onOpenProfile && (
                    <button
                      type="button"
                      onClick={onOpenProfile}
                      title="Pengaturan Akun Petugas (Perlu Kata Sandi)"
                      aria-label="Pengaturan Akun Petugas"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/85 hover:bg-blue-50 border border-slate-200/80 hover:border-blue-200 text-slate-500 hover:text-[#1769E8] shadow-[0_4px_14px_rgba(16,28,59,0.05)] transition cursor-pointer"
                    >
                      <UserCog className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onRequestLogout}
                    title="Keluar dari Kiosk Perpustakaan"
                    aria-label="Keluar dari Kiosk Perpustakaan"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/85 hover:bg-rose-50 border border-slate-200/80 hover:border-rose-200 text-slate-500 hover:text-rose-600 shadow-[0_4px_14px_rgba(16,28,59,0.05)] transition cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Konten Utama Terpusat (Hero + Dua Kartu Pilihan Utama) */}
        <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <div className="w-full max-w-[940px] mx-auto flex flex-col items-center gap-7 sm:gap-9 animate-in fade-in duration-300">
            {/* Hero Section */}
            <div className="text-center space-y-2.5 sm:space-y-3 max-w-2xl mx-auto">
              <OpenBookHeroIcon />

              <h1 className="text-3xl sm:text-4xl lg:text-[46px] font-extrabold tracking-tight leading-[1.12] text-[#101C3B]">
                <span className="block">Presensi Kunjungan</span>
                <span className="block bg-gradient-to-r from-[#1769E8] via-[#2878F5] to-[#1152BF] bg-clip-text text-transparent pb-0.5">
                  Perpustakaan
                </span>
              </h1>

              <p className="text-sm sm:text-[17px] font-medium text-slate-500">
                Silakan pilih jenis kunjungan Anda
              </p>

              {/* Garis Aksen Minimalis */}
              <div
                className="flex items-center justify-center gap-1.5 pt-1"
                aria-hidden="true"
              >
                <span className="h-1.5 w-11 rounded-full bg-[#1769E8]" />
                <span className="h-1.5 w-11 rounded-full bg-[#D7E6FF]" />
              </div>
            </div>

            {/* Dua Kartu Pilihan Utama (Sejajar Horizontal di Desktop) */}
            <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-7">
              {/* Kartu 1: ANGGOTA SEKOLAH (Tema Biru #1769E8) */}
              <button
                type="button"
                onClick={onStartMember}
                className="group relative w-full text-left rounded-[28px] bg-white border border-[#A9C9FF]/55 shadow-[0_18px_46px_rgba(23,105,232,0.11)] hover:shadow-[0_24px_56px_rgba(23,105,232,0.18)] hover:-translate-y-1 hover:border-[#1769E8]/45 transition-all duration-200 overflow-hidden cursor-pointer active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1769E8]"
              >
                <div className="relative flex items-stretch min-h-[196px] sm:min-h-[234px]">
                  {/* Ilustrasi Siswa/Siswi SMKN 21 dengan Animasi Gerak Halus saat Hover */}
                  <div className="w-[48%] sm:w-[51%] shrink-0 relative flex items-end justify-center bg-white overflow-hidden pl-2 pt-2">
                    <div
                      className="pointer-events-none absolute inset-3 rounded-full bg-[#1769E8]/0 group-hover:bg-[#A9C9FF]/20 blur-xl transition-colors duration-500"
                      aria-hidden="true"
                    />
                    <div className="relative w-full h-full flex items-end justify-center perpus-card-char perpus-card-char-left">
                      <img
                        src={perpusAnggotaImg}
                        alt="Ilustrasi Siswa dan Siswi SMKN 21 Jakarta"
                        className="perpus-card-bob w-full h-full max-h-[234px] object-contain object-bottom mix-blend-multiply scale-[1.04] select-none pointer-events-none"
                      />
                    </div>
                  </div>

                  {/* Teks & Tombol Panah Melingkar */}
                  <div className="flex-1 flex flex-col justify-between p-5 sm:p-7 pl-2 sm:pl-3 min-w-0">
                    <div className="pt-1 sm:pt-2 space-y-2">
                      <h2 className="text-xl sm:text-[26px] font-extrabold tracking-tight text-[#101C3B] leading-[1.15] group-hover:text-[#1769E8] transition-colors">
                        Anggota
                        <br />
                        Sekolah
                      </h2>
                      <p className="text-xs sm:text-[14px] font-medium text-slate-500 leading-snug">
                        Siswa SMKN 21 Jakarta
                      </p>
                    </div>

                    <div className="pt-4 flex justify-end">
                      <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#1769E8] group-hover:bg-[#1256C7] text-white flex items-center justify-center shadow-[0_8px_22px_rgba(23,105,232,0.36)] transition-all duration-200 group-hover:translate-x-1">
                        <ArrowRight className="w-5 h-5" strokeWidth={2.4} />
                      </span>
                    </div>
                  </div>
                </div>
              </button>

              {/* Kartu 2: TAMU SEKOLAH (Tema Soft Purple #8B65EF) */}
              <button
                type="button"
                onClick={onStartGuest}
                className="group relative w-full text-left rounded-[28px] bg-white border border-[#8B65EF]/25 shadow-[0_18px_46px_rgba(139,101,239,0.10)] hover:shadow-[0_24px_56px_rgba(139,101,239,0.18)] hover:-translate-y-1 hover:border-[#8B65EF]/50 transition-all duration-200 overflow-hidden cursor-pointer active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8B65EF]"
              >
                <div className="relative flex items-stretch min-h-[196px] sm:min-h-[234px]">
                  {/* Ilustrasi Tamu Sekolah dengan Animasi Gerak Halus saat Hover */}
                  <div className="w-[48%] sm:w-[51%] shrink-0 relative flex items-end justify-center bg-white overflow-hidden pl-2 pt-2">
                    <div
                      className="pointer-events-none absolute inset-3 rounded-full bg-[#8B65EF]/0 group-hover:bg-[#8B65EF]/15 blur-xl transition-colors duration-500"
                      aria-hidden="true"
                    />
                    <div className="relative w-full h-full flex items-end justify-center perpus-card-char perpus-card-char-right">
                      <img
                        src={perpusTamuImg}
                        alt="Ilustrasi Tamu Sekolah Perpustakaan"
                        className="perpus-card-bob w-full h-full max-h-[234px] object-contain object-bottom mix-blend-multiply scale-[1.04] select-none pointer-events-none"
                      />
                    </div>
                  </div>

                  {/* Teks & Tombol Panah Melingkar */}
                  <div className="flex-1 flex flex-col justify-between p-5 sm:p-7 pl-2 sm:pl-3 min-w-0">
                    <div className="pt-1 sm:pt-2 space-y-2">
                      <h2 className="text-xl sm:text-[26px] font-extrabold tracking-tight text-[#101C3B] leading-[1.15] group-hover:text-[#7B52E6] transition-colors">
                        Tamu
                        <br />
                        Sekolah
                      </h2>
                      <p className="text-xs sm:text-[14px] font-medium text-slate-500 leading-snug">
                        Orang Tua / Wali, Dinas, Instansi
                      </p>
                    </div>

                    <div className="pt-4 flex justify-end">
                      <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#8B65EF] group-hover:bg-[#764CE4] text-white flex items-center justify-center shadow-[0_8px_22px_rgba(139,101,239,0.36)] transition-all duration-200 group-hover:translate-x-1">
                        <ArrowRight className="w-5 h-5" strokeWidth={2.4} />
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            </div>
          </div>
        </main>

        {/* Footer Tanggal Terpusat dengan Garis Pembatas Halus */}
        <footer className="relative z-10 w-full shrink-0 py-4 sm:py-6 px-4">
          <div className="max-w-xl mx-auto flex items-center justify-center gap-3 sm:gap-5">
            <span
              className="h-px flex-1 max-w-[96px] sm:max-w-[130px] bg-gradient-to-r from-transparent to-[#101C3B]/15"
              aria-hidden="true"
            />
            <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#334155]">
              <CalendarDays className="w-4 h-4 text-[#1769E8] shrink-0" />
              <span>{currentFullDate}</span>
            </div>
            <span
              className="h-px flex-1 max-w-[96px] sm:max-w-[130px] bg-gradient-to-l from-transparent to-[#101C3B]/15"
              aria-hidden="true"
            />
          </div>
        </footer>
      </div>
    </div>
  );
}
