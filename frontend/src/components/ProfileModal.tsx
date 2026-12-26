import React, { useEffect, useRef, useState } from "react";
import { X, LogOut, Lock, Eye, EyeOff, AlertCircle } from "lucide-react";
import {
  ShieldGateDuotoneIcon,
  UsersDuotoneIcon,
} from "./ui/ThemeIcons";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";
import TabInfoProfil from "./profile/TabInfoProfil";
import TabKeamanan from "./profile/TabKeamanan";
import Sheet from "./ui/Sheet";
import Button from "./ui/Button";
import LogoutConfirm from "./common/LogoutConfirm";

export interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: "profil" | "keamanan" | string;
}

type TabId = "profil" | "keamanan";

const TABS: ReadonlyArray<{
  id: TabId;
  label: string;
  desc: string;
}> = [
  {
    id: "profil",
    label: "Profil & Tanda Tangan",
    desc: "Foto profil, identitas, dan tanda tangan digital",
  },
  {
    id: "keamanan",
    label: "Keamanan & Sesi",
    desc: "Kata sandi, 2FA, kunci idle, dan riwayat login",
  },
];

const KEAMANAN_ALIASES = new Set([
  "password",
  "2fa",
  "keamanan",
  "idle",
  "layar",
]);

const resolveTab = (tab?: string): TabId =>
  tab && KEAMANAN_ALIASES.has(tab) ? "keamanan" : "profil";

export default function ProfileModal({
  isOpen,
  onClose,
  initialTab = "profil",
}: ProfileModalProps): React.JSX.Element | null {
  const {
    user,
    isSiswa,
    isPerpus,
    updateFotoProfil,
    deleteFotoProfil,
    updateUserProfile,
    saveSignature,
  } = useAuth();

  const [confirmLogout, setConfirmLogout] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>(resolveTab(initialTab));
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const panelRef = useRef<HTMLDivElement | null>(null);

  // Kunci verifikasi kata sandi khusus akun kiosk perpustakaan agar tidak dibuka pengunjung
  const [perpusUnlocked, setPerpusUnlocked] = useState(false);
  const [verifyPassword, setVerifyPassword] = useState("");
  const [showVerifyPw, setShowVerifyPw] = useState(false);
  const [verifyingPw, setVerifyingPw] = useState(false);
  const [verifyError, setVerifyError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setActiveTab(resolveTab(initialTab));
    } else {
      setPerpusUnlocked(false);
      setVerifyPassword("");
      setShowVerifyPw(false);
      setVerifyError("");
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    setPerpusUnlocked(false);
    setVerifyPassword("");
    setVerifyError("");
  }, [user?.id, isPerpus]);

  const handleVerifyPerpusPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyingPw) return;
    if (!verifyPassword.trim()) {
      setVerifyError("Masukkan kata sandi akun Petugas Perpustakaan.");
      return;
    }
    setVerifyingPw(true);
    setVerifyError("");
    try {
      const res = await api.post("/auth/verify_password", {
        password: verifyPassword.trim(),
      });
      if (res.data?.success) {
        setPerpusUnlocked(true);
        setVerifyPassword("");
        setShowVerifyPw(false);
      } else {
        setVerifyError(res.data?.message || "Kata sandi tidak sesuai.");
      }
    } catch (err: any) {
      setVerifyError(
        err?.response?.data?.message ||
          "Kata sandi tidak sesuai. Silakan periksa kembali.",
      );
    } finally {
      setVerifyingPw(false);
    }
  };

  const requiresPerpusGate = isPerpus && !perpusUnlocked;

  // Pindah tab selalu mulai dari bagian atas panel.
  useEffect(() => {
    panelRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  // Navigasi tab dengan keyboard: panah kiri/kanan, Home, End.
  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const index = TABS.findIndex((t) => t.id === activeTab);
    let next = index;
    if (e.key === "ArrowRight") next = (index + 1) % TABS.length;
    else if (e.key === "ArrowLeft")
      next = (index - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    else return;
    e.preventDefault();
    setActiveTab(TABS[next].id);
    tabRefs.current[next]?.focus();
  };

  const activeTabMeta = TABS.find((t) => t.id === activeTab) || TABS[0];
  const roleLabel = isSiswa
    ? `${user?.kelas || "Siswa"} · NIS ${user?.nis || "-"}`
    : user?.role === "piket"
      ? "Guru Piket"
      : user?.role === "perpus"
        ? "Petugas Perpustakaan"
        : "Administrator";

  return (
    <>
      <Sheet
        isOpen={isOpen}
        onClose={onClose}
        labelledBy="profile-title"
        size={requiresPerpusGate ? "md" : "lg"}
        widthClass={
          requiresPerpusGate
            ? "sm:max-w-md"
            : "sm:max-w-2xl md:max-w-3xl lg:max-w-4xl"
        }
      >
        {requiresPerpusGate ? (
          <>
            <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-3 sm:p-5">
              <div>
                <h3
                  id="profile-title"
                  className="text-base font-extrabold text-[#172554] sm:text-lg"
                >
                  Verifikasi Petugas Perpustakaan
                </h3>
                <p className="text-xs text-slate-500">
                  Akses pengaturan akun dilindungi kata sandi di perangkat kiosk
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup dialog profil"
                className="press grid h-10 w-10 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-[#EEF5FF] hover:text-[#172554] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleVerifyPerpusPassword}
              className="px-5 pb-6 pt-1 space-y-4"
            >
              <div className="rounded-2xl border border-blue-100 bg-[#EEF5FF] p-4 flex items-start gap-3">
                <ShieldGateDuotoneIcon className="h-9 w-9 shrink-0" />
                <div className="text-xs text-slate-700 leading-relaxed">
                  <p className="font-extrabold text-[#172554] mb-0.5">
                    Proteksi Kiosk Perpustakaan
                  </p>
                  <p>
                    Untuk mencegah penyalahgunaan oleh pengunjung kiosk,
                    masukkan kata sandi akun{" "}
                    <strong className="text-slate-900">
                      {user?.username || "Petugas Perpustakaan"}
                    </strong>{" "}
                    untuk membuka Pengaturan Akun &amp; Profil.
                  </p>
                </div>
              </div>

              {verifyError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-500" />
                  <span>{verifyError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="perpus-verify-password"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Kata Sandi Petugas
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="perpus-verify-password"
                    type={showVerifyPw ? "text" : "password"}
                    autoFocus
                    autoComplete="current-password"
                    value={verifyPassword}
                    onChange={(e) => {
                      setVerifyPassword(e.target.value);
                      if (verifyError) setVerifyError("");
                    }}
                    placeholder="Masukkan kata sandi akun..."
                    className="w-full h-11 rounded-xl border border-slate-200 bg-white pl-10 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 focus:outline-hidden transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowVerifyPw((v) => !v)}
                    aria-label={
                      showVerifyPw
                        ? "Sembunyikan kata sandi"
                        : "Tampilkan kata sandi"
                    }
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                  >
                    {showVerifyPw ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <Button type="button" variant="outline" onClick={onClose}>
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={verifyingPw}
                  disabled={!verifyPassword.trim()}
                >
                  Buka Pengaturan
                </Button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col md:flex-row md:h-[min(78dvh,680px)] overflow-hidden">
            {/* Desktop Left Sidebar Navigation (md+) */}
            <aside className="hidden md:flex w-[248px] shrink-0 flex-col justify-between border-r border-slate-100 bg-[#F5F9FF]/90 p-5">
              <div className="space-y-5">
                {/* Ringkasan Identitas Pengguna */}
                <div className="flex items-center gap-3 p-3 rounded-2xl bg-white border border-white shadow-[0_6px_18px_rgba(37,99,235,0.06)]">
                  {user?.foto_profil ? (
                    <img
                      src={user.foto_profil}
                      alt={user?.nama || "Profil"}
                      className="h-11 w-11 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#2563EB] text-sm font-extrabold text-white">
                      {(user?.nama || user?.username || "U")
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-[#172554] truncate">
                      {user?.nama || user?.username}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 truncate">
                      {roleLabel}
                    </p>
                  </div>
                </div>

                {/* Daftar Menu Pengaturan Vertikal */}
                <nav
                  role="tablist"
                  aria-label="Bagian pengaturan akun"
                  aria-orientation="vertical"
                  className="space-y-1.5"
                >
                  {TABS.map((tab, i) => {
                    const selected = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        ref={(el) => {
                          tabRefs.current[i] = el;
                        }}
                        id={`profile-tab-desktop-${tab.id}`}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        aria-controls={`profile-panel-${tab.id}`}
                        tabIndex={selected ? 0 : -1}
                        onClick={() => setActiveTab(tab.id)}
                        onKeyDown={handleTabKeyDown}
                        className={`w-full flex items-center gap-3 rounded-2xl px-3.5 py-3 text-left transition-all cursor-pointer ${
                          selected
                            ? "bg-[#EEF5FF] text-[#2563EB] shadow-[0_4px_14px_rgba(37,99,235,0.08)]"
                            : "text-[#172554]/75 hover:bg-white/80 hover:text-[#172554]"
                        }`}
                      >
                        {tab.id === "profil" ? (
                          <UsersDuotoneIcon className="h-5 w-5 shrink-0" />
                        ) : (
                          <ShieldGateDuotoneIcon className="h-5 w-5 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold leading-tight truncate">
                            {tab.label}
                          </p>
                          <p className="text-[10px] font-medium text-slate-500 truncate mt-0.5">
                            {tab.id === "profil"
                              ? "Foto, nama & TTD"
                              : "Sandi, 2FA & sesi"}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </nav>
              </div>

              <button
                type="button"
                onClick={() => setConfirmLogout(true)}
                className="press flex min-h-10 w-full items-center justify-center gap-2 rounded-full border border-rose-200 bg-white text-xs font-bold text-rose-600 transition-colors hover:bg-rose-50 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                Keluar dari akun
              </button>
            </aside>

            {/* Right Pane (Desktop) / Full Body (Mobile) */}
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
              {/* Header Bar */}
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-5 pb-3 pt-3 md:px-6 md:py-4">
                <div className="min-w-0">
                  <h3
                    id="profile-title"
                    className="text-base font-extrabold text-[#172554] sm:text-lg truncate"
                  >
                    <span className="md:hidden">Pengaturan Akun &amp; Profil</span>
                    <span className="hidden md:inline">{activeTabMeta.label}</span>
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    <span className="md:hidden">
                      Profil, tanda tangan, keamanan &amp; riwayat sesi
                    </span>
                    <span className="hidden md:inline">{activeTabMeta.desc}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup dialog profil"
                  className="press grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-[#EEF5FF] hover:text-[#172554] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Mobile Pill Tabs (< md) */}
              <div
                role="tablist"
                aria-label="Bagian pengaturan akun"
                className="relative mx-5 mt-3 mb-2 grid shrink-0 grid-cols-2 rounded-full bg-[#EAF2FF]/80 p-1 text-sm select-none md:hidden"
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-white shadow-[0_2px_8px_rgba(37,99,235,0.12)] transition-transform duration-300 ease-out-expo ${
                    activeTab === "keamanan" ? "translate-x-full" : ""
                  }`}
                />
                {TABS.map((tab) => {
                  const selected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      id={`profile-tab-${tab.id}`}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      aria-controls={`profile-panel-${tab.id}`}
                      tabIndex={selected ? 0 : -1}
                      onClick={() => setActiveTab(tab.id)}
                      onKeyDown={handleTabKeyDown}
                      className={`relative z-10 min-h-10 py-2 text-center text-xs font-bold transition-colors cursor-pointer ${
                        selected
                          ? "text-[#2563EB]"
                          : "text-[#172554]/65 hover:text-[#172554]"
                      }`}
                    >
                      {tab.id === "profil" ? "Profil" : "Keamanan"}
                    </button>
                  );
                })}
              </div>

              {/* Scrollable Content Pane */}
              <div
                ref={panelRef}
                className="flex-1 overflow-y-auto px-5 py-4 md:px-6 md:py-5"
              >
                <div
                  role="tabpanel"
                  id={`profile-panel-${activeTab}`}
                  aria-labelledby={`profile-tab-${activeTab}`}
                >
                  {activeTab === "profil" && (
                    <TabInfoProfil
                      user={user}
                      isSiswa={isSiswa}
                      updateFotoProfil={updateFotoProfil}
                      deleteFotoProfil={deleteFotoProfil}
                      saveSignature={saveSignature}
                    />
                  )}

                  {activeTab === "keamanan" && (
                    <TabKeamanan
                      user={user}
                      updateUserProfile={updateUserProfile}
                    />
                  )}
                </div>
              </div>

              {/* Mobile Bottom Logout Bar (< md) */}
              <div className="shrink-0 border-t border-slate-100 px-5 py-3 md:hidden">
                <button
                  type="button"
                  onClick={() => setConfirmLogout(true)}
                  className="press flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-rose-200 bg-white text-sm font-bold text-rose-600 transition-colors hover:bg-rose-50 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  Keluar dari akun
                </button>
              </div>
            </div>
          </div>
        )}
      </Sheet>

      {/* Batal keluar hanya menutup konfirmasi; pengaturan profil tetap terbuka. */}
      <LogoutConfirm
        isOpen={confirmLogout}
        onClose={() => setConfirmLogout(false)}
      />
    </>
  );
}
