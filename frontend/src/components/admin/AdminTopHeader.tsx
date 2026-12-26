import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  ChevronDown,
  User as UserIcon,
  KeyRound,
  LogOut,
  CornerDownLeft,
  X,
} from "lucide-react";
import NotificationDropdown from "../NotificationDropdown";
import FloatingPanel from "../ui/FloatingPanel";
import { AdminNavActionItem } from "./AdminSidebar";
import { User } from "../../types/auth";
import logoSMKN21 from "../../assets/Logo SMKN21.webp";

export interface AdminTopHeaderProps {
  user: User | null;
  navItems: AdminNavActionItem[];
  notifications: any[];
  liburBadge: { dot: string; label: string } | null;
  currentTimeStr: string;
  onOpenCalendar: () => void;
  onOpenProfile: (tab: "profil" | "keamanan") => void;
  onRequestLogout: () => void;
}

function getInitials(name?: string | null): string {
  if (!name) return "AD";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

export default function AdminTopHeader({
  user,
  navItems,
  notifications,
  liburBadge,
  currentTimeStr,
  onOpenCalendar,
  onOpenProfile,
  onRequestLogout,
}: AdminTopHeaderProps): React.JSX.Element {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const searchWrapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const profileBtnRef = useRef<HTMLButtonElement>(null);

  // Keyboard shortcut Ctrl+K / Cmd+K
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Close search popover on outside click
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

  const filteredMenus = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return navItems.slice(0, 7);
    return navItems.filter((item) =>
      `${item.label} ${item.keywords} ${item.group}`.toLowerCase().includes(q),
    );
  }, [navItems, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const executeItem = (item: AdminNavActionItem) => {
    setSearchFocused(false);
    setQuery("");
    if (item.to) {
      navigate(item.to);
    } else if (item.onClick) {
      item.onClick();
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setSearchFocused(false);
      searchInputRef.current?.blur();
      return;
    }
    if (filteredMenus.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % filteredMenus.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex(
        (prev) => (prev - 1 + filteredMenus.length) % filteredMenus.length,
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      executeItem(filteredMenus[selectedIndex] || filteredMenus[0]);
    }
  };

  const displayName = user?.nama || "Administrator";

  return (
    <header
      className={`sticky top-0 z-30 flex items-center justify-between gap-3 py-2 -mx-2 px-2 rounded-2xl transition-all duration-200 ${
        scrolled
          ? "bg-[#F3F7FF]/90 backdrop-blur-md shadow-[0_6px_24px_rgba(37,99,235,0.06)]"
          : "bg-transparent"
      }`}
    >
      {/* Left: Mobile Brand Logo + Clean Search Command Bar (navigasi mobile lewat BottomNav) */}
      <div className="flex items-center gap-2.5 flex-1 min-w-0 max-w-md">
        <div className="lg:hidden grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/95 bg-white/95 p-1.5 shadow-[0_4px_14px_rgba(37,99,235,0.08)]">
          <img
            src={logoSMKN21}
            alt="Logo SMKN 21 Jakarta"
            className="w-full h-full object-contain"
          />
        </div>

        <div ref={searchWrapRef} className="relative flex-1 min-w-0">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-[#2563EB]/65 absolute left-3.5 sm:left-4 z-10 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Cari menu atau data..."
              aria-label="Cari menu atau data administrator"
              className="w-full h-10 pl-9 sm:pl-10 pr-8 sm:pr-16 rounded-full border border-white/95 bg-white/95 backdrop-blur-xs text-xs sm:text-sm text-[#172554] placeholder:text-slate-400 shadow-[0_4px_16px_rgba(37,99,235,0.07)] focus:outline-none focus:border-[#2563EB]/45 focus:ring-2 focus:ring-blue-500/15 transition-all"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  searchInputRef.current?.focus();
                }}
                aria-label="Hapus pencarian"
                className="absolute right-3 z-10 grid h-6 w-6 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd className="hidden sm:inline-flex items-center gap-0.5 absolute right-3 z-10 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 pointer-events-none">
                Ctrl+K
              </kbd>
            )}
          </div>

          {/* Search Command Dropdown */}
          {searchFocused && (
            <div className="absolute left-0 right-0 mt-2 rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 overflow-hidden z-50 animate-in fade-in slide-in-from-top-1 duration-150">
              <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>
                  {query.trim()
                    ? `Hasil pencarian (${filteredMenus.length})`
                    : "Akses cepat menu administrator"}
                </span>
                <span className="hidden sm:inline text-slate-400">
                  Enter untuk buka
                </span>
              </div>

              {filteredMenus.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-slate-500">
                  Menu atau fitur "{query}" tidak ditemukan.
                </div>
              ) : (
                <ul className="max-h-72 overflow-y-auto p-1.5 divide-y divide-slate-50">
                  {filteredMenus.map((item, idx) => {
                    const Icon = item.icon;
                    const active = idx === selectedIndex;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onMouseEnter={() => setSelectedIndex(idx)}
                          onClick={() => executeItem(item)}
                          className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                            active
                              ? "bg-[#EAF2FF] text-[#2563EB] font-bold"
                              : "text-slate-700 hover:bg-slate-50 font-medium"
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                active ? "text-[#2563EB]" : "text-slate-400"
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] uppercase tracking-wider text-slate-400">
                              {item.group}
                            </span>
                            {active && (
                              <CornerDownLeft className="w-3 h-3 text-[#2563EB]" />
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: Operational Status Pill, Notifications & Admin Profile Dropdown */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {liburBadge && (
          <button
            type="button"
            onClick={onOpenCalendar}
            title="Lihat kalender & status hari operasional"
            className="hidden md:inline-flex items-center gap-2 h-10 px-4 rounded-full border border-white/95 bg-white/95 backdrop-blur-xs text-xs font-semibold text-[#172554] shadow-[0_4px_16px_rgba(37,99,235,0.07)] hover:bg-white hover:border-blue-200 transition-colors cursor-pointer"
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${liburBadge.dot}`}
              aria-hidden="true"
            />
            <span className="truncate max-w-[140px]">{liburBadge.label}</span>
            <span className="text-slate-300">|</span>
            <span className="tabular-nums font-bold text-[#172554]">
              {currentTimeStr}
            </span>
          </button>
        )}

        <NotificationDropdown
          notifications={notifications}
          variant="pill"
          align="right"
          role="admin"
          userId={user?.id}
          onNavigate={() => navigate("/dashboard?tab=verifikasi_izin")}
        />

        {/* Administrator Profile Dropdown */}
        <div className="relative">
          <button
            ref={profileBtnRef}
            type="button"
            onClick={() => setProfileMenuOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={profileMenuOpen}
            className="press flex items-center h-10 p-1 sm:gap-2 sm:pl-1.5 sm:pr-3 rounded-full border border-white/95 bg-white/95 backdrop-blur-xs shadow-[0_4px_16px_rgba(37,99,235,0.08)] hover:bg-white hover:border-blue-200 transition-colors cursor-pointer"
          >
            <span className="w-7 h-7 rounded-full bg-[#EAF2FF] border border-blue-100 text-[#2563EB] grid place-items-center text-[11px] font-bold shrink-0 overflow-hidden">
              {user?.foto_profil ? (
                <img
                  src={user.foto_profil}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                getInitials(displayName)
              )}
            </span>
            <span className="hidden sm:inline text-xs font-bold text-[#172554] max-w-[130px] truncate">
              {displayName.split(" ")[0] === "Administrator"
                ? "Administrator"
                : displayName}
            </span>
            <ChevronDown
              className={`hidden sm:block w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                profileMenuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          <FloatingPanel
            open={profileMenuOpen}
            onClose={() => setProfileMenuOpen(false)}
            anchorRef={profileBtnRef}
            align="right"
            width={236}
          >
            <div className="p-2" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onOpenProfile("profil");
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <UserIcon className="w-4 h-4 text-slate-400" />
                <span>Profil Saya</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onOpenProfile("keamanan");
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-slate-400" />
                <span>Keamanan, 2FA &amp; Push</span>
              </button>
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onRequestLogout();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar</span>
              </button>
            </div>
          </FloatingPanel>
        </div>
      </div>
    </header>
  );
}
