import React, { useState } from "react";
import { KeyRound, ChevronDown, ChevronUp } from "lucide-react";
import TabUbahPassword from "./TabUbahPassword";
import TabKeamanan2FA from "./TabKeamanan2FA";
import TabIdleLock from "./TabIdleLock";
import TabRiwayatLogin from "./TabRiwayatLogin";
import TabNotifikasiPush from "./TabNotifikasiPush";
import { AuthUser } from "../../types/auth";

export interface TabKeamananProps {
  user: AuthUser | null;
  updateUserProfile: (updates: Partial<AuthUser>) => void;
}

export default function TabKeamanan({
  user,
  updateUserProfile,
}: TabKeamananProps): React.JSX.Element {
  const [showChangePassword, setShowChangePassword] = useState(false);

  return (
    <div className="space-y-3 animate-in fade-in duration-200">
      {/* 1. Kunci Layar Otomatis (Posisi di Atas dengan Tombol Toggle Buka/Tutup) */}
      <TabIdleLock />

      {/* 2. Ubah Kata Sandi (Dengan Tombol Toggle Buka/Tutup) */}
      <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white space-y-4">
        <div
          className={`flex items-center justify-between gap-3 ${
            showChangePassword ? "pb-2.5 border-b border-slate-100" : ""
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h5 className="font-bold text-slate-800 text-xs sm:text-sm">
                Kata Sandi Akun
              </h5>
              <p className="text-[11px] text-slate-500">
                Perbarui kata sandi akun Anda secara berkala untuk menjaga
                keamanan akun
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowChangePassword((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 flex-shrink-0 ${
              showChangePassword
                ? "bg-slate-100 text-slate-700 hover:bg-slate-200"
                : "bg-blue-50 text-blue-600 hover:bg-blue-100"
            }`}
            aria-label={
              showChangePassword
                ? "Tutup formulir ubah kata sandi"
                : "Buka formulir ubah kata sandi"
            }
          >
            <span>
              {showChangePassword ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </span>
          </button>
        </div>

        {showChangePassword ? (
          <div className="pt-1 animate-in fade-in duration-150">
            <TabUbahPassword
              user={user}
              onSuccess={() => setShowChangePassword(false)}
              onCancel={() => setShowChangePassword(false)}
            />
          </div>
        ) : null}
      </div>

      {/* 3. Status 2FA (Posisi di Bawah Ubah Kata Sandi) */}
      <TabKeamanan2FA user={user} updateUserProfile={updateUserProfile} />

      {/* 4. Notifikasi Push PWA */}
      <TabNotifikasiPush />

      {/* 5. Riwayat Login (Di Bawah Notifikasi & 2FA) */}
      <TabRiwayatLogin user={user} />
    </div>
  );
}
