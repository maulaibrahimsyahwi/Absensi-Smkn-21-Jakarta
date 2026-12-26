import React, { useState, ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { User, MoreHorizontal, ChevronRight } from "lucide-react";
import {
  HomeDuotoneIcon,
  CameraFilledIcon,
  DocPillIcon,
  ShieldAlertPillIcon,
  BarChartDuotoneIcon,
  UsersDuotoneIcon,
  BookOpenDuotoneIcon,
  ClipboardQueueDuotoneIcon,
} from "./ui/ThemeIcons";
import { useAuth } from "../context/AuthContext";
import ProfileModal from "./ProfileModal";
import Sheet, { SheetHeader, SheetBody } from "./ui/Sheet";
import { NO_BOTTOM_NAV_ROUTES } from "../utils/navVisibility";
import { getNavEntries, NavEntry } from "../utils/navConfig";

export interface NavItem {
  to?: string;
  type?: "link" | "profile" | "more";
  label: string;
  icon: ReactNode;
  active: boolean;
  isPrimary?: boolean;
}

/**
 * Komponen Bottom Navigation Bar Khusus Smartphone (HP) & Tablet (< 1024px / lg:hidden).
 * Menggunakan CSS Grid simetris agar seluruh kolom seimbang & sejajar di layar 320px hingga 1023px.
 */
export default function BottomNav(): React.JSX.Element | null {
  const location = useLocation();
  const { user, role, isAuthenticated, isSiswa, isPiket, isAdmin } = useAuth();
  const [showProfileModal, setShowProfileModal] = useState<boolean>(false);
  const [showMoreSheet, setShowMoreSheet] = useState<boolean>(false);

  const haptic = () => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(10);
    }
  };

  if (!isAuthenticated || NO_BOTTOM_NAV_ROUTES.includes(location.pathname)) {
    return null;
  }

  const isAlumni = isSiswa && (user as { status?: string })?.status === "Alumni";

  let navItems: NavItem[] = [];
  let moreItems: NavEntry[] = [];

  if (isSiswa) {
    if (isAlumni) {
      navItems = [
        {
          to: "/portal-siswa",
          label: "Beranda",
          icon: <HomeDuotoneIcon className="w-5 h-5" />,
          active: location.pathname === "/portal-siswa",
        },
        {
          type: "profile",
          label: "Akun",
          icon: (user as { foto_profil?: string })?.foto_profil ? (
            <img
              src={(user as { foto_profil?: string }).foto_profil}
              alt="Profil"
              className="w-5 h-5 rounded-full object-cover border border-slate-300"
            />
          ) : (
            <User className="w-5 h-5" />
          ),
          active: false,
        },
      ];
    } else {
      navItems = [
        {
          to: "/portal-siswa",
          label: "Beranda",
          icon: <HomeDuotoneIcon className="w-5 h-5" />,
          active:
            location.pathname === "/portal-siswa" ||
            location.pathname === "/pkl",
        },
        {
          to: "/izin",
          label: "Izin",
          icon: <DocPillIcon className="w-5 h-5" />,
          active: location.pathname === "/izin",
        },
        {
          to: "/harian",
          label: "Absen",
          isPrimary: true,
          icon: <CameraFilledIcon className="w-5 h-5" />,
          active: location.pathname === "/harian",
        },
        {
          to: "/pelanggaran",
          label: "Buku Saku",
          icon: <BookOpenDuotoneIcon className="w-5 h-5" />,
          active: location.pathname === "/pelanggaran",
        },
        {
          type: "profile",
          label: "Akun",
          icon: (user as { foto_profil?: string })?.foto_profil ? (
            <img
              src={(user as { foto_profil?: string }).foto_profil}
              alt="Profil"
              className="w-5 h-5 rounded-full object-cover border border-slate-300"
            />
          ) : (
            <User className="w-5 h-5" />
          ),
          active: false,
        },
      ];
    }
  } else if (isPiket && !isAdmin) {
    navItems = [
      {
        to: "/portal-piket",
        label: "Beranda",
        icon: <HomeDuotoneIcon className="w-5 h-5" />,
        active: location.pathname === "/portal-piket",
      },
      {
        to: "/piket",
        label: "Piket",
        icon: <ClipboardQueueDuotoneIcon className="w-5 h-5" />,
        active: location.pathname === "/piket",
      },
      {
        to: "/harian",
        label: "Kiosk",
        isPrimary: true,
        icon: <CameraFilledIcon className="w-5 h-5" />,
        active: location.pathname === "/harian",
      },
      {
        to: "/pelanggaran",
        label: "Poin",
        icon: <ShieldAlertPillIcon className="w-5 h-5" />,
        active: location.pathname === "/pelanggaran",
      },
      {
        to: "/dashboard",
        label: "Rekap",
        icon: <BarChartDuotoneIcon className="w-5 h-5" />,
        active:
          location.pathname === "/dashboard" ||
          location.pathname === "/manajemen-pkl",
      },
    ];
  } else if (isAdmin) {
    const isMoreActive = [
      "/piket",
      "/pelanggaran",
      "/izin",
      "/manajemen-pkl",
      "/perpus",
    ].includes(location.pathname);

    const allAdminEntries = getNavEntries({ user, role });
    moreItems = allAdminEntries.filter((entry) =>
      ["/manajemen-pkl", "/piket", "/pelanggaran", "/izin", "/perpus"].includes(
        entry.to,
      ),
    );

    navItems = [
      {
        to: "/portal-admin",
        label: "Beranda",
        icon: <HomeDuotoneIcon className="w-5 h-5" />,
        active: location.pathname === "/portal-admin",
      },
      {
        to: "/dashboard",
        label: "Rekap",
        icon: <BarChartDuotoneIcon className="w-5 h-5" />,
        active: location.pathname === "/dashboard",
      },
      {
        to: "/harian",
        label: "Kiosk",
        isPrimary: true,
        icon: <CameraFilledIcon className="w-5 h-5" />,
        active: location.pathname === "/harian",
      },
      {
        to: "/registrasi",
        label: "Siswa",
        icon: <UsersDuotoneIcon className="w-5 h-5" />,
        active: location.pathname === "/registrasi",
      },
      {
        type: "more",
        label: "Lainnya",
        icon: <MoreHorizontal className="w-5 h-5" />,
        active: isMoreActive,
      },
    ];
  }

  // Jangan render kapsul kosong (misal untuk akun role 'perpus')
  if (navItems.length === 0) {
    return null;
  }

  const gridColsClass =
    navItems.length === 2
      ? "grid-cols-2 max-w-[260px]"
      : "grid-cols-5 max-w-md sm:max-w-lg md:max-w-xl";

  return (
    <>
      <nav
        aria-label="Navigasi bawah smartphone dan tablet"
        className="fixed inset-x-0 bottom-0 z-40 lg:hidden px-3 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pointer-events-none select-none"
      >
        <div
          className={`pointer-events-auto mx-auto grid items-end ${gridColsClass} rounded-[22px] border border-white/95 bg-white/95 px-1.5 py-1.5 shadow-[0_12px_32px_rgba(37,99,235,0.14)] backdrop-blur-xl`}
        >
          {navItems.map((item, idx) => {
            if (item.type === "profile") {
              return (
                <button
                  key={`nav-profile-${idx}`}
                  type="button"
                  onClick={() => {
                    haptic();
                    setShowProfileModal(true);
                  }}
                  className="press flex min-w-0 flex-col items-center justify-end gap-1 rounded-xl py-1 px-0.5 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                >
                  <span className="grid h-8 w-10 place-items-center rounded-xl">
                    {item.icon}
                  </span>
                  <span className="max-w-full truncate whitespace-nowrap text-[10px] sm:text-[11px] font-semibold leading-none">
                    {item.label}
                  </span>
                </button>
              );
            }

            if (item.type === "more") {
              return (
                <button
                  key={`nav-more-${idx}`}
                  type="button"
                  onClick={() => {
                    haptic();
                    setShowMoreSheet(true);
                  }}
                  aria-label="Buka menu lainnya"
                  className={`press flex min-w-0 flex-col items-center justify-end gap-1 rounded-xl py-1 px-0.5 transition-colors cursor-pointer ${
                    item.active
                      ? "text-[#2563EB]"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <span
                    className={`grid h-8 w-10 place-items-center rounded-xl transition-colors ${
                      item.active ? "bg-[#EAF2FF] text-[#2563EB]" : "bg-transparent"
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span className="max-w-full truncate whitespace-nowrap text-[10px] sm:text-[11px] font-semibold leading-none">
                    {item.label}
                  </span>
                </button>
              );
            }

            if (item.isPrimary && item.to) {
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  replace={location.pathname === item.to}
                  onClick={haptic}
                  aria-current={item.active ? "page" : undefined}
                  className="press flex min-w-0 flex-col items-center justify-end gap-1 py-1 px-0.5 group"
                >
                  <span
                    className={`-mt-4 grid h-11 w-11 sm:h-12 sm:w-12 place-items-center rounded-full text-white shadow-[0_8px_20px_rgba(37,99,235,0.3)] ring-4 ring-white transition-all ${
                      item.active
                        ? "bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF]"
                        : "bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] group-hover:from-[#1D4ED8] group-hover:to-[#1E40AF]"
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span
                    className={`max-w-full truncate whitespace-nowrap text-[10px] sm:text-[11px] font-bold leading-none ${
                      item.active ? "text-[#2563EB]" : "text-slate-700"
                    }`}
                  >
                    {item.label}
                  </span>
                </Link>
              );
            }

            return item.to ? (
              <Link
                key={item.to}
                to={item.to}
                replace={location.pathname === item.to}
                onClick={haptic}
                aria-current={item.active ? "page" : undefined}
                className={`press flex min-w-0 flex-col items-center justify-end gap-1 rounded-xl py-1 px-0.5 transition-colors ${
                  item.active
                    ? "text-[#2563EB]"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <span
                  className={`grid h-8 w-10 place-items-center rounded-xl transition-colors ${
                    item.active ? "bg-[#EAF2FF] text-[#2563EB]" : "bg-transparent"
                  }`}
                >
                  {item.icon}
                </span>
                <span className="max-w-full truncate whitespace-nowrap text-[10px] sm:text-[11px] font-semibold leading-none">
                  {item.label}
                </span>
              </Link>
            ) : null;
          })}
        </div>
      </nav>

      {/* Sheet Menu Lainnya untuk Admin di HP/Tablet */}
      <Sheet
        isOpen={showMoreSheet}
        onClose={() => setShowMoreSheet(false)}
        size="sm"
      >
        <SheetHeader
          title="Menu Operasional"
          subtitle="Modul tambahan khusus administrator"
          onClose={() => setShowMoreSheet(false)}
        />
        <SheetBody className="p-4 space-y-2 pb-6">
          {moreItems.map((entry) => {
            const isActive = location.pathname === entry.to;
            return (
              <Link
                key={entry.to}
                to={entry.to}
                replace={isActive}
                onClick={() => {
                  haptic();
                  setShowMoreSheet(false);
                }}
                className={`flex items-center justify-between p-3.5 rounded-2xl transition-all cursor-pointer ${
                  isActive
                    ? "bg-[#EEF5FF] text-[#1D4ED8]"
                    : "bg-[#F4F8FF] hover:bg-[#EEF5FF] text-[#172554]"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white shadow-2xs flex items-center justify-center shrink-0">
                    {entry.icon({ className: "w-5 h-5" })}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold leading-tight truncate">
                      {entry.label}
                    </h4>
                    {entry.desc && (
                      <p className="text-xs text-slate-500 mt-0.5 leading-snug line-clamp-1">
                        {entry.desc}
                      </p>
                    )}
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
              </Link>
            );
          })}

          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                haptic();
                setShowMoreSheet(false);
                setShowProfileModal(true);
              }}
              className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-white border border-slate-200/80 hover:bg-slate-50 text-slate-800 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center border border-slate-200 shrink-0">
                  <User className="w-5 h-5" />
                </div>
                <div className="text-left min-w-0">
                  <h4 className="text-sm font-bold leading-tight truncate">
                    Profil &amp; Akun
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5 leading-snug truncate">
                    {user?.nama || user?.username} (Admin)
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
            </button>
          </div>
        </SheetBody>
      </Sheet>

      <ProfileModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        initialTab="profil"
      />
    </>
  );
}
