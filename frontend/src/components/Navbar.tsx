import React, { useState, useRef, useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Search,
  KeyRound,
  User as UserIcon,
  LogOut,
  ChevronDown,
  CornerDownLeft,
  Printer,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useNavigationHistory } from "../context/NavigationHistoryContext";
import ProfileModal from "./ProfileModal";
import logoSMKN21 from "../assets/Logo SMKN21.webp";
import { getNavEntries, NavEntry } from "../utils/navConfig";
import FloatingPanel from "./ui/FloatingPanel";
import LogoutConfirm from "./common/LogoutConfirm";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { HolidayStatusResponse } from "../types/libur";

const HOME_PATHS = new Set([
  "/",
  "/login",
  "/portal-admin",
  "/portal-piket",
  "/portal-siswa",
  "/perpus",
  "/libur",
]);

function getInitials(name?: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

export default function Navbar(): React.JSX.Element {
  const location = useLocation();
  const navigate = useNavigate();
  const { goBack } = useNavigationHistory();
  const {
    user,
    role,
    isAuthenticated,
    isAdmin,
    isPiket,
    isSiswa,
    isPerpus,
    todayStatus,
  } = useAuth();

  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileTab, setProfileTab] = useState<"profil" | "keamanan">("profil");
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [currentTimeStr, setCurrentTimeStr] = useState("");

  const avatarRef = useRef<HTMLButtonElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  const isPrivacyPage = location.pathname === "/kebijakan-privasi";
  const isSubPage = !HOME_PATHS.has(location.pathname);

  const homeTarget = isSiswa
    ? "/portal-siswa"
    : isPiket
      ? "/portal-piket"
      : isPerpus
        ? "/perpus"
        : isAdmin
          ? "/portal-admin"
          : "/login";

  // Live WIB Clock
  useEffect(() => {
    if (!isAuthenticated) return;
    const tick = () => {
      setCurrentTimeStr(
        new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }) + " WIB",
      );
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [isAuthenticated]);

  // Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    if (!isAuthenticated) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isAuthenticated]);

  // Close command popover on outside click
  useEffect(() => {
    if (!searchFocused) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        searchWrapRef.current &&
        !searchWrapRef.current.contains(e.target as Node)
      ) {
        setSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [searchFocused]);

  const openProfile = (tab: "profil" | "keamanan" = "profil") => {
    setProfileTab(tab);
    setMenuOpen(false);
    setShowProfileModal(true);
  };

  const handleBack = () => {
    const backEvent = new CustomEvent("smkn21:navbar-back", {
      cancelable: true,
    });
    if (!window.dispatchEvent(backEvent)) return;

    if (isPrivacyPage) {
      const stateFrom = (location.state as { from?: string } | null)?.from;
      const fallback =
        stateFrom && stateFrom !== "/kebijakan-privasi"
          ? stateFrom
          : isAuthenticated
            ? homeTarget
            : "/login";
      goBack(fallback, {
        disallowPaths: ["/kebijakan-privasi"],
        allowLogin: !isAuthenticated,
      });
      return;
    }
    goBack(homeTarget);
  };

  const roleLabel = isAdmin
    ? "Administrator"
    : isPiket
      ? "Guru Piket"
      : isPerpus
        ? "Petugas Perpustakaan"
        : `${user?.kelas ?? "Siswa"}`;

  const navEntries = useMemo(
    () => (isAuthenticated ? getNavEntries({ user, role }) : []),
    [isAuthenticated, user, role],
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return navEntries;
    return navEntries.filter((entry) =>
      `${entry.label} ${entry.shortLabel} ${entry.desc || ""} ${entry.to}`
        .toLowerCase()
        .includes(q),
    );
  }, [navEntries, searchQuery]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [searchQuery]);

  const navigateEntry = (entry: NavEntry) => {
    setSearchFocused(false);
    setSearchQuery("");
    if (entry.to === location.pathname && !location.search) return;
    navigate(entry.to);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setSearchFocused(false);
      searchInputRef.current?.blur();
      return;
    }
    if (filteredEntries.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % filteredEntries.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex(
        (prev) => (prev - 1 + filteredEntries.length) % filteredEntries.length,
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      navigateEntry(filteredEntries[selectedIndex] || filteredEntries[0]);
    }
  };

  const statusObj = todayStatus as HolidayStatusResponse | null;
  const statusBadge = statusObj?.success
    ? statusObj.is_holiday
      ? {
          dot: "bg-rose-500",
          label: statusObj.holiday_event?.nama || "Hari libur",
        }
      : statusObj.is_special_school_day
        ? {
            dot: "bg-amber-500",
            label: statusObj.holiday_event?.nama || "Masuk khusus",
          }
        : statusObj.is_weekend
          ? { dot: "bg-slate-400", label: "Akhir pekan" }
          : { dot: "bg-emerald-500", label: "Hari efektif" }
    : null;

  const displayName = user?.nama || user?.username || "Pengguna";

  return (
    <header className="sticky top-0 z-40 h-16 bg-[#F3F7FF]/88 backdrop-blur-md border-b border-white/80 shadow-[0_6px_24px_rgba(37,99,235,0.055)] print:hidden">
      <div className="max-w-[1680px] mx-auto px-3.5 sm:px-6 h-full flex items-center justify-between gap-2.5 sm:gap-3">
        {/* Left: Floating Back Pill (sub-pages) OR Brand Pill + Floating Command Search */}
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          {isSubPage ? (
            <button
              type="button"
              onClick={handleBack}
              aria-label="Kembali"
              className="press inline-flex items-center gap-2 h-10 px-4 rounded-full border border-white/95 bg-white/95 text-xs sm:text-[13px] font-bold text-[#172554] shadow-[0_4px_16px_rgba(37,99,235,0.08)] hover:bg-white hover:border-blue-200 hover:text-[#2563EB] transition-all cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali</span>
            </button>
          ) : (
            <Link
              to={isAuthenticated ? homeTarget : "/"}
              className="press inline-flex items-center gap-2 h-10 pl-1.5 pr-3.5 rounded-full border border-white/95 bg-white/95 shadow-[0_4px_16px_rgba(37,99,235,0.08)] hover:bg-white hover:border-blue-200 transition-all shrink-0"
            >
              <span className="w-7 h-7 rounded-full bg-white border border-slate-100 p-0.5 flex items-center justify-center shrink-0">
                <img
                  src={logoSMKN21}
                  alt="Logo SMKN 21"
                  className="w-full h-full object-contain"
                />
              </span>
              <span className="font-extrabold text-[#172554] tracking-tight text-xs sm:text-sm whitespace-nowrap">
                SMKN 21
              </span>
            </Link>
          )}

          {/* Clean Floating Search Bar (selaras dengan PortalSiswa & PortalPiket) */}
          {isAuthenticated && navEntries.length > 1 && (
            <div
              ref={searchWrapRef}
              className="relative hidden md:block flex-1 max-w-md min-w-0"
            >
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-[#2563EB]/65 absolute left-4 z-10 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Cari menu atau data..."
                  aria-label="Cari menu navigasi"
                  className="w-full h-10 pl-10 pr-16 rounded-full border border-white/95 bg-white/95 text-sm text-[#172554] placeholder:text-slate-400 shadow-[0_4px_16px_rgba(37,99,235,0.07)] focus:outline-none focus:border-[#2563EB]/45 focus:ring-2 focus:ring-blue-500/15 transition-all"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Hapus pencarian"
                    className="absolute right-3 z-10 grid h-6 w-6 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <kbd className="inline-flex items-center absolute right-3 z-10 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 pointer-events-none">
                    Ctrl+K
                  </kbd>
                )}
              </div>

              {searchFocused && (
                <div className="absolute left-0 right-0 mt-2 rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 overflow-hidden z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                  <div className="px-3.5 py-2 border-b border-slate-100 bg-[#F4F7FC] flex items-center justify-between text-[11px] font-semibold text-slate-500">
                    <span>
                      {searchQuery.trim()
                        ? `Hasil pencarian (${filteredEntries.length})`
                        : "Pindah cepat ke halaman"}
                    </span>
                    <span className="text-slate-400">Enter untuk buka</span>
                  </div>
                  {filteredEntries.length === 0 ? (
                    <div className="px-4 py-5 text-center text-xs text-slate-500">
                      Menu "{searchQuery}" tidak ditemukan.
                    </div>
                  ) : (
                    <ul className="max-h-72 overflow-y-auto p-1.5 divide-y divide-slate-50">
                      {filteredEntries.map((entry, idx) => {
                        const isSelected = idx === selectedIndex;
                        const isCurrent = location.pathname === entry.to;
                        return (
                          <li key={entry.to}>
                            <button
                              type="button"
                              onMouseEnter={() => setSelectedIndex(idx)}
                              onClick={() => navigateEntry(entry)}
                              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                                isSelected || isCurrent
                                  ? "bg-[#EAF2FF] text-[#2563EB] font-bold"
                                  : "text-slate-700 hover:bg-slate-50 font-medium"
                              }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={
                                    isSelected || isCurrent
                                      ? "text-[#2563EB]"
                                      : "text-slate-400"
                                  }
                                >
                                  {entry.icon({ className: "w-4 h-4" })}
                                </span>
                                <span className="min-w-0">
                                  <span className="block truncate">
                                    {entry.label}
                                  </span>
                                  {entry.desc && (
                                    <span className="block text-[11px] font-normal text-slate-400 truncate">
                                      {entry.desc}
                                    </span>
                                  )}
                                </span>
                              </span>
                              {isSelected && (
                                <CornerDownLeft className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Status + Clock Pill, Print (Kebijakan Privasi), & Profile Dropdown Pill */}
        <div className="flex items-center gap-2 shrink-0">
          {isPrivacyPage && (
            <button
              type="button"
              onClick={() => window.print()}
              className="press inline-flex items-center gap-2 h-10 px-4 rounded-full border border-white/95 bg-white/95 text-xs sm:text-[13px] font-bold text-[#172554] shadow-[0_4px_16px_rgba(37,99,235,0.08)] hover:bg-white hover:border-blue-200 hover:text-[#2563EB] transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak</span>
            </button>
          )}

          {isAuthenticated && statusBadge && currentTimeStr && (
            <div className="hidden lg:inline-flex items-center gap-2 h-10 px-4 rounded-full border border-white/95 bg-white/95 text-xs font-semibold text-[#172554] shadow-[0_4px_16px_rgba(37,99,235,0.07)]">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${statusBadge.dot}`}
                aria-hidden="true"
              />
              <span className="truncate max-w-[140px]">
                {statusBadge.label}
              </span>
              <span className="text-slate-300">|</span>
              <span className="tabular-nums font-bold text-[#172554]">
                {currentTimeStr}
              </span>
            </div>
          )}

          {isAuthenticated && (
            <div className="relative flex items-center">
              <button
                ref={avatarRef}
                type="button"
                onClick={() =>
                  isDesktop ? setMenuOpen((o) => !o) : openProfile()
                }
                aria-label="Akun saya"
                aria-haspopup={isDesktop ? "menu" : "dialog"}
                aria-expanded={isDesktop ? menuOpen : undefined}
                className="press flex items-center h-10 rounded-full border border-white/95 bg-white/95 p-1 sm:gap-2 sm:pl-1.5 sm:pr-3 hover:border-blue-200 hover:bg-white transition cursor-pointer shadow-[0_4px_16px_rgba(37,99,235,0.08)]"
              >
                {user?.foto_profil ? (
                  <img
                    src={user.foto_profil}
                    alt="Foto Profil"
                    className="h-7 w-7 rounded-full object-cover border border-slate-200"
                  />
                ) : (
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-[#EAF2FF] border border-blue-100 text-[11px] font-bold text-[#2563EB]">
                    {getInitials(displayName)}
                  </span>
                )}
                <span className="hidden max-w-[130px] truncate text-xs font-bold text-[#172554] sm:inline">
                  {displayName.split(" ")[0] === "Administrator"
                    ? "Administrator"
                    : displayName.split(" ")[0]}
                </span>
                <ChevronDown
                  className={`hidden sm:block w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                    menuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {/* Desktop Avatar Dropdown */}
              <FloatingPanel
                anchorRef={avatarRef}
                open={menuOpen && isDesktop}
                onClose={() => setMenuOpen(false)}
                align="right"
                width={240}
              >
                <div role="menu" className="p-1.5">
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => openProfile("profil")}
                    className="flex min-h-9 w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <UserIcon className="h-4 w-4 text-slate-400 flex-shrink-0" />
                    <span>Profil Saya</span>
                  </button>
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => openProfile("keamanan")}
                    className="flex min-h-9 w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <KeyRound className="h-4 w-4 text-slate-400 flex-shrink-0" />
                    <span>Keamanan, 2FA &amp; Push</span>
                  </button>
                </div>
                <div className="border-t border-slate-100 p-1.5">
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setConfirmLogout(true);
                    }}
                    className="flex min-h-9 w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                  >
                    <LogOut className="h-4 w-4 flex-shrink-0" />
                    <span>Keluar</span>
                  </button>
                </div>
              </FloatingPanel>
            </div>
          )}
        </div>
      </div>

      <LogoutConfirm
        isOpen={confirmLogout}
        onClose={() => setConfirmLogout(false)}
      />

      {/* Profile & Settings Modal */}
      <ProfileModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        initialTab={profileTab}
      />
    </header>
  );
}
