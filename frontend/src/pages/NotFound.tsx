import React from "react";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useNavigationHistory } from "../context/NavigationHistoryContext";
import page404Img from "../assets/Page 404.webp";

export default function NotFound() {
  const { isAuthenticated, isAdmin, isPiket, isSiswa, isPerpus } = useAuth();
  const { goBack } = useNavigationHistory();

  const homeTarget = !isAuthenticated
    ? "/login"
    : isAdmin
      ? "/portal-admin"
      : isPiket
        ? "/portal-piket"
        : isPerpus
          ? "/perpus"
          : isSiswa
            ? "/portal-siswa"
            : "/";

  return (
    <div className="flex flex-1 min-h-[calc(100dvh-5.5rem)] items-center justify-center px-4 py-6">
      <div className="max-w-2xl w-full p-2 sm:p-4 text-center">
        <div className="mx-auto mb-4 flex justify-center">
          <img
            src={page404Img}
            alt="Ilustrasi halaman tidak ditemukan 404"
            className="w-full max-w-[290px] sm:max-w-[512px] h-auto object-contain select-none pointer-events-none"
          />
        </div>

        <h1 className="text-xl sm:text-2xl font-extrabold text-[#172554] tracking-tight mb-2">
          Halaman Tidak Ditemukan
        </h1>
        <p className="text-slate-500 text-xs sm:text-sm mb-6 leading-relaxed max-w-sm mx-auto">
          Tautan yang Anda tuju mungkin salah ketik, telah dihapus, atau sedang
          dipindahkan ke alamat lain.
        </p>

        <button
          type="button"
          onClick={() => goBack(homeTarget)}
          className="press inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white text-sm font-bold shadow-[0_8px_20px_rgba(37,99,235,0.28)] transition-all cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali</span>
        </button>
      </div>
    </div>
  );
}
