import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight, PanelLeft, PanelRight } from "lucide-react";
import {
  HomeDuotoneIcon,
  BarChartDuotoneIcon,
  ReportDocDuotoneIcon,
  UsersDuotoneIcon,
  ClipboardQueueDuotoneIcon,
  ShieldAlertPillIcon,
  CameraDuotoneIcon,
  BookOpenDuotoneIcon,
  BriefcaseDuotoneIcon,
  CalendarHolidayDuotoneIcon,
  LaptopPjjDuotoneIcon,
  GradCapBadgeIcon,
  LayersClassDuotoneIcon,
  DatabaseBackupDuotoneIcon,
  HardDriveCleanDuotoneIcon,
} from "../ui/ThemeIcons";
import logoSMKN21 from "../../assets/Logo SMKN21.webp";
import { User } from "../../types/auth";

export type AdminWorkspaceView =
  | "ringkasan"
  | "laporan"
  | "kalender"
  | "pjj"
  | "jadwal"
  | "kelas"
  | "backup"
  | "storage";

export interface AdminNavActionItem {
  id: string;
  label: string;
  group: "utama" | "operasional" | "sistem";
  keywords: string;
  icon: React.ElementType;
  to?: string;
  onClick?: () => void;
  active?: boolean;
  dot?: string;
}

export interface AdminSidebarProps {
  user: User | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  navItems: AdminNavActionItem[];
  onOpenProfile: () => void;
  onBrandClick?: () => void;
}

function getInitials(name?: string | null): string {
  if (!name) return "AD";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

export function buildAdminNavItems(handlers: {
  activeView?: AdminWorkspaceView;
  onRingkasan: () => void;
  onLaporan: () => void;
  onKalender: () => void;
  onPjj: () => void;
  onTahunAjaran: () => void;
  onKelolaKelas: () => void;
  onBackup: () => void;
  onHousekeeping: () => void;
  isHolidayToday?: boolean;
  isPjjActiveToday?: boolean;
}): AdminNavActionItem[] {
  const activeView = handlers.activeView || "ringkasan";
  return [
    {
      id: "ringkasan",
      label: "Ringkasan",
      group: "utama",
      keywords: "beranda dashboard overview ringkasan operasional",
      icon: HomeDuotoneIcon,
      active: activeView === "ringkasan",
      onClick: handlers.onRingkasan,
    },
    {
      id: "rekap",
      label: "Rekap & Verifikasi",
      group: "utama",
      keywords: "rekap presensi absensi verifikasi izin dashboard",
      icon: BarChartDuotoneIcon,
      to: "/dashboard",
    },
    {
      id: "laporan",
      label: "Laporan",
      group: "utama",
      keywords: "ekspor laporan sudin excel pdf bulanan",
      icon: ReportDocDuotoneIcon,
      active: activeView === "laporan",
      onClick: handlers.onLaporan,
    },
    {
      id: "siswa",
      label: "Data Siswa & Wajah",
      group: "operasional",
      keywords: "registrasi siswa wajah biometrik dapodik alumni",
      icon: UsersDuotoneIcon,
      to: "/registrasi",
    },
    {
      id: "piket",
      label: "Meja Guru Piket",
      group: "operasional",
      keywords: "guru piket izin keluar masuk slip",
      icon: ClipboardQueueDuotoneIcon,
      to: "/piket",
    },
    {
      id: "pelanggaran",
      label: "Buku Kedisiplinan",
      group: "operasional",
      keywords: "pelanggaran poin prestasi tata tertib buku saku",
      icon: ShieldAlertPillIcon,
      to: "/pelanggaran",
    },
    {
      id: "kiosk",
      label: "Presensi Kiosk",
      group: "operasional",
      keywords: "kiosk harian scan wajah kamera gerbang",
      icon: CameraDuotoneIcon,
      to: "/harian",
    },
    {
      id: "perpus",
      label: "Perpustakaan",
      group: "operasional",
      keywords: "perpus perpustakaan kunjungan buku tamu",
      icon: BookOpenDuotoneIcon,
      to: "/perpus",
    },
    {
      id: "pkl",
      label: "PKL & Logbook",
      group: "operasional",
      keywords: "pkl magang kelas xii logbook dudi perusahaan",
      icon: BriefcaseDuotoneIcon,
      to: "/manajemen-pkl",
    },
    {
      id: "kalender",
      label: "Kalender & Libur",
      group: "sistem",
      keywords: "kalender hari libur skb masuk khusus",
      icon: CalendarHolidayDuotoneIcon,
      active: activeView === "kalender",
      dot: handlers.isHolidayToday ? "bg-rose-500" : undefined,
      onClick: handlers.onKalender,
    },
    {
      id: "pjj",
      label: "Mode PJJ",
      group: "sistem",
      keywords: "pjj daring online jarak jauh",
      icon: LaptopPjjDuotoneIcon,
      active: activeView === "pjj",
      dot: handlers.isPjjActiveToday ? "bg-emerald-500" : undefined,
      onClick: handlers.onPjj,
    },
    {
      id: "jadwal",
      label: "Tahun Ajaran & Jadwal",
      group: "sistem",
      keywords: "tahun ajaran semester jam masuk batas terlambat",
      icon: GradCapBadgeIcon,
      active: activeView === "jadwal",
      onClick: handlers.onTahunAjaran,
    },
    {
      id: "kelas",
      label: "Kelola Kelas & Jurusan",
      group: "sistem",
      keywords: "kelas rombel jurusan pplg akl mplb br",
      icon: LayersClassDuotoneIcon,
      active: activeView === "kelas",
      onClick: handlers.onKelolaKelas,
    },
    {
      id: "backup",
      label: "Cadangan Basis Data",
      group: "sistem",
      keywords: "backup restore snapshot database postgresql",
      icon: DatabaseBackupDuotoneIcon,
      active: activeView === "backup",
      onClick: handlers.onBackup,
    },
    {
      id: "storage",
      label: "Housekeeping Storage",
      group: "sistem",
      keywords: "storage pemeliharaan audit log vacuum cleanup",
      icon: HardDriveCleanDuotoneIcon,
      active: activeView === "storage",
      onClick: handlers.onHousekeeping,
    },
  ];
}

function NavButton({
  item,
  collapsed,
  onSelect,
}: {
  item: AdminNavActionItem;
  collapsed: boolean;
  onSelect?: () => void;
}) {
  const Icon = item.icon;
  const cls = `group relative w-full flex items-center ${
    collapsed ? "justify-center px-2" : "justify-between px-3"
  } h-9 rounded-xl text-[13px] transition-all duration-150 cursor-pointer ${
    item.active
      ? "bg-[#EEF5FF] text-[#2563EB] font-bold"
      : "text-[#172554]/75 font-medium hover:bg-[#F4F8FF] hover:text-[#172554]"
  }`;

  const content = (
    <>
      <span
        className={`flex items-center ${collapsed ? "justify-center" : "gap-2.5 min-w-0"}`}
      >
        <Icon
          className={`w-[18px] h-[18px] shrink-0 transition-all ${
            item.active
              ? "opacity-100 scale-[1.03]"
              : "opacity-80 group-hover:opacity-100"
          }`}
        />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </span>
      {!collapsed && item.dot && (
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${item.dot}`}
          aria-hidden="true"
        />
      )}
      {collapsed && item.dot && (
        <span
          className={`absolute top-1.5 right-2 w-2 h-2 rounded-full ${item.dot}`}
          aria-hidden="true"
        />
      )}
    </>
  );

  if (item.to) {
    return (
      <Link
        to={item.to}
        onClick={onSelect}
        title={collapsed ? item.label : undefined}
        className={cls}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        item.onClick?.();
        onSelect?.();
      }}
      title={collapsed ? item.label : undefined}
      className={cls}
    >
      {content}
    </button>
  );
}

function SidebarContent({
  user,
  collapsed,
  onToggleCollapse,
  navItems,
  onOpenProfile,
  onBrandClick,
}: {
  user: User | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  navItems: AdminNavActionItem[];
  onOpenProfile: () => void;
  onBrandClick?: () => void;
}) {
  const utama = navItems.filter((i) => i.group === "utama");
  const operasional = navItems.filter((i) => i.group === "operasional");
  const sistem = navItems.filter((i) => i.group === "sistem");

  return (
    <div className="flex h-full flex-col bg-transparent">
      {/* Brand Header */}
      <div
        className={`flex items-center ${
          collapsed ? "justify-center px-2.5" : "justify-between px-4"
        } h-[72px] shrink-0 border-b border-slate-100/90`}
      >
        {collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Bentangkan sidebar"
            title="Bentangkan sidebar"
            className="group relative w-10 h-10 rounded-xl bg-white border border-slate-200/80 hover:bg-[#EAF2FF] hover:border-blue-200 flex items-center justify-center shadow-2xs shrink-0 transition-colors cursor-pointer"
          >
            <img
              src={logoSMKN21}
              alt="Logo SMKN 21 Jakarta"
              className="w-8 h-8 object-contain transition-all duration-150 group-hover:opacity-0 group-hover:scale-75 group-focus-visible:opacity-0 group-focus-visible:scale-75"
            />
            <span
              aria-hidden="true"
              className="absolute inset-0 grid place-items-center text-[#2563EB] opacity-0 scale-75 transition-all duration-150 group-hover:opacity-100 group-hover:scale-100 group-focus-visible:opacity-100 group-focus-visible:scale-100"
            >
              <PanelRight className="w-[18px] h-[18px]" />
            </span>
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                if (onBrandClick) {
                  onBrandClick();
                } else {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
            >
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 p-1 flex items-center justify-center shadow-2xs shrink-0 group-hover:border-blue-200 transition-colors">
                <img
                  src={logoSMKN21}
                  alt="Logo SMKN 21 Jakarta"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="text-[15px] font-extrabold tracking-tight text-slate-900 leading-tight truncate">
                  SMKN 21
                </p>
                <p className="text-[11px] font-medium text-slate-500 leading-tight mt-0.5 truncate">
                  Sistem Manajemen Sekolah
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Ciutkan sidebar"
              title="Ciutkan sidebar"
              className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer shrink-0"
            >
              <PanelLeft className="w-[18px] h-[18px]" />
            </button>
          </>
        )}
      </div>

      {/* Navigation Groups */}
      <nav
        className="flex-1 overflow-y-auto no-scrollbar px-3 py-3 space-y-4"
        aria-label="Navigasi Administrator"
      >
        <div className="space-y-0.5">
          {utama.map((item) => (
            <NavButton key={item.id} item={item} collapsed={collapsed} />
          ))}
        </div>

        <div className="space-y-1">
          {!collapsed ? (
            <p className="px-3 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
              Operasional
            </p>
          ) : (
            <div className="mx-2 border-t border-slate-100" />
          )}
          <div className="space-y-0.5">
            {operasional.map((item) => (
              <NavButton key={item.id} item={item} collapsed={collapsed} />
            ))}
          </div>
        </div>

        <div className="space-y-1">
          {!collapsed ? (
            <p className="px-3 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
              Sistem
            </p>
          ) : (
            <div className="mx-2 border-t border-slate-100" />
          )}
          <div className="space-y-0.5">
            {sistem.map((item) => (
              <NavButton key={item.id} item={item} collapsed={collapsed} />
            ))}
          </div>
        </div>
      </nav>

      {/* Administrator Profile Footer */}
      <div className="p-3 border-t border-slate-100 shrink-0">
        <button
          type="button"
          onClick={onOpenProfile}
          title={
            collapsed ? `${user?.nama || "Administrator"} · Profil` : undefined
          }
          className={`w-full flex items-center ${
            collapsed ? "justify-center p-1.5" : "justify-between px-2.5 py-2"
          } rounded-xl hover:bg-slate-50 transition-colors cursor-pointer text-left`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full border border-blue-100 bg-blue-50 text-[#2563EB] grid place-items-center text-xs font-bold shrink-0 overflow-hidden">
              {user?.foto_profil ? (
                <img
                  src={user.foto_profil}
                  alt={user?.nama || "Administrator"}
                  className="w-full h-full object-cover"
                />
              ) : (
                getInitials(user?.nama)
              )}
            </span>
            {!collapsed && (
              <span className="min-w-0">
                <span className="block text-[13px] font-bold text-slate-900 truncate leading-tight">
                  {user?.nama || "Administrator"}
                </span>
                <span className="block text-[11px] font-medium text-slate-500 truncate mt-0.5">
                  SMKN 21 Jakarta
                </span>
              </span>
            )}
          </span>
          {!collapsed && (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>
      </div>
    </div>
  );
}

export default function AdminSidebar({
  user,
  collapsed,
  onToggleCollapse,
  navItems,
  onOpenProfile,
  onBrandClick,
}: AdminSidebarProps): React.JSX.Element {
  return (
    <aside
      className={`hidden lg:flex lg:flex-col shrink-0 sticky top-3 h-[calc(100dvh-1.5rem)] rounded-[22px] border border-white/95 bg-white/95 backdrop-blur-xs shadow-[0_12px_32px_rgba(37,99,235,0.08),0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden transition-[width] duration-200 ease-out ${
        collapsed ? "w-[76px]" : "w-[238px]"
      }`}
    >
      <SidebarContent
        user={user}
        collapsed={collapsed}
        onToggleCollapse={onToggleCollapse}
        navItems={navItems}
        onOpenProfile={onOpenProfile}
        onBrandClick={onBrandClick}
      />
    </aside>
  );
}
