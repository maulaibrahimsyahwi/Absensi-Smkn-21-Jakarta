import React, {
  useState,
  useRef,
  useEffect,
  useMemo,
  useCallback,
} from "react";
import {
  Bell,
  Check,
  Trash2,
  ChevronRight,
} from "lucide-react";
import {
  LaptopPjjDuotoneIcon,
  ShieldAlertPillIcon,
  AlpaRoseDuotoneIcon,
  ClipboardQueueDuotoneIcon,
  BookOpenDuotoneIcon,
  ClockAmberDuotoneIcon,
  UsersDuotoneIcon,
  CheckEmeraldDuotoneIcon,
} from "./ui/ThemeIcons";
import { useMediaQuery } from "../hooks/useMediaQuery";
import Sheet from "./ui/Sheet";
import FloatingPanel from "./ui/FloatingPanel";

export interface NotificationItemData {
  id: string | number;
  type?: string;
  category?: "success" | "danger" | "warning" | "info" | string;
  status_pengajuan?: "Disetujui" | "Ditolak" | "Menunggu" | string;
  nama?: string;
  kelas?: string;
  judul?: string;
  pesan?: string;
  alasan?: string;
  badge?: string;
  jenis?: string;
  tanggal_mulai?: string;
  tanggal_selesai?: string;
  catatan?: string;
  catatan_guru?: string;
  waktu?: string;
  action_label?: string;
  action_url?: string;
  [key: string]: any;
}

/**
 * Format string tanggal / waktu ke teks lokal yang rapi & bersahabat
 */
function formatWaktu(waktuStr?: string): string {
  if (!waktuStr) return "";
  try {
    const d = new Date(waktuStr.replace(" ", "T"));
    if (Number.isNaN(d.getTime())) return waktuStr;
    const now = new Date();
    const isToday =
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();
    const timeFormatted = d.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
    if (isToday) {
      return `Hari ini, ${timeFormatted} WIB`;
    }
    return `${d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
    })}, ${timeFormatted} WIB`;
  } catch {
    return waktuStr;
  }
}

/**
 * Satu-satunya penanda kategori: titik warna kecil di samping judul.
 */
function getCategoryDot(notif: NotificationItemData): string {
  const cat =
    notif.category ||
    (notif.status_pengajuan === "Disetujui"
      ? "success"
      : notif.status_pengajuan === "Ditolak"
        ? "danger"
        : notif.status_pengajuan === "Menunggu"
          ? "warning"
          : "info");

  switch (cat) {
    case "success":
      return "bg-emerald-500";
    case "danger":
      return "bg-rose-500";
    case "warning":
      return "bg-amber-500";
    case "info":
    default:
      return "bg-blue-500";
  }
}

/**
 * Memilih ikon yang sesuai dengan tipe notifikasi
 */
function renderNotifIcon(notif: NotificationItemData): React.JSX.Element {
  if (notif.type === "pjj") {
    return <LaptopPjjDuotoneIcon className="w-5 h-5" />;
  }
  if (notif.type === "pelanggaran") {
    return <ShieldAlertPillIcon className="w-5 h-5" />;
  }
  if (notif.type === "milestone") {
    return <AlpaRoseDuotoneIcon className="w-5 h-5" />;
  }
  if (notif.type === "piket") {
    return <ClipboardQueueDuotoneIcon className="w-5 h-5" />;
  }
  if (notif.type === "perpus") {
    return <BookOpenDuotoneIcon className="w-5 h-5" />;
  }
  if (notif.type === "presensi") {
    return <ClockAmberDuotoneIcon className="w-5 h-5" />;
  }
  if (notif.type === "akun") {
    return <UsersDuotoneIcon className="w-5 h-5" />;
  }

  // Fallback pengajuan izin/sakit
  if (notif.category === "success" || notif.status_pengajuan === "Disetujui") {
    return <CheckEmeraldDuotoneIcon className="w-5 h-5" />;
  }
  if (notif.category === "danger" || notif.status_pengajuan === "Ditolak") {
    return <AlpaRoseDuotoneIcon className="w-5 h-5" />;
  }
  return <ClockAmberDuotoneIcon className="w-5 h-5" />;
}

interface SwipeableNotificationItemProps {
  notif: NotificationItemData;
  unread: boolean;
  isPiket: boolean;
  onMarkAsRead: (id: string | number) => void;
  onDelete: (id: string | number) => void;
  onActionClick?: (notif: NotificationItemData) => void;
  onNavigate?: (target?: any) => void;
  setIsOpen: (open: boolean) => void;
}

/**
 * Notifikasi dengan gesture geser (geser kanan: hapus, geser kiri: tandai dibaca)
 */
function SwipeableNotificationItem({
  notif,
  unread,
  isPiket,
  onMarkAsRead,
  onDelete,
  onActionClick,
  onNavigate,
  setIsOpen,
}: SwipeableNotificationItemProps): React.JSX.Element {
  const [offsetX, setOffsetX] = useState(0);
  const [isRemoving, setIsRemoving] = useState(false);
  const touchStartRef = useRef<{
    x: number;
    y: number;
    locked: "horizontal" | "vertical" | null;
  }>({
    x: 0,
    y: 0,
    locked: null,
  });

  const dot = getCategoryDot(notif);
  const isDisetujui = notif.status_pengajuan === "Disetujui";
  const isDitolak = notif.status_pengajuan === "Ditolak";

  // Touch handlers untuk HP & tablet
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      locked: null,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isRemoving) return;
    const currentX = e.touches[0].clientX;
    const currentY = e.touches[0].clientY;
    const diffX = currentX - touchStartRef.current.x;
    const diffY = currentY - touchStartRef.current.y;

    // Deteksi arah dominan pertama kali
    if (touchStartRef.current.locked === null) {
      if (Math.abs(diffX) > 8 || Math.abs(diffY) > 8) {
        if (Math.abs(diffX) > Math.abs(diffY)) {
          touchStartRef.current.locked = "horizontal";
        } else {
          touchStartRef.current.locked = "vertical";
        }
      }
    }

    if (touchStartRef.current.locked === "horizontal") {
      // Batasi jarak geser maksimum 110px
      const clampedX = Math.max(-110, Math.min(110, diffX));
      setOffsetX(clampedX);
    }
  };

  const handleTouchEnd = () => {
    if (touchStartRef.current.locked === "horizontal") {
      if (offsetX > 55) {
        // Geser ke kanan -> hapus
        setIsRemoving(true);
        setTimeout(() => {
          onDelete(notif.id);
        }, 220);
      } else if (offsetX < -55) {
        // Geser ke kiri -> tandai dibaca
        if (unread) {
          onMarkAsRead(notif.id);
        }
        setOffsetX(0);
      } else {
        setOffsetX(0);
      }
    } else {
      setOffsetX(0);
    }
    touchStartRef.current = { x: 0, y: 0, locked: null };
  };

  const handleTouchCancel = () => {
    setOffsetX(0);
    touchStartRef.current = { x: 0, y: 0, locked: null };
  };

  return (
    <div className="relative overflow-hidden group">
      {/* Latar aksi untuk gesture geser */}
      <div className="absolute inset-0 flex items-center justify-between pointer-events-none select-none">
        {/* Kiri: hapus (muncul saat digeser ke kanan) */}
        <div
          className={`h-full w-1/2 bg-rose-600 flex items-center justify-start pl-4 gap-1.5 text-white font-medium text-xs transition-opacity duration-150 ${
            offsetX > 15 ? "opacity-100" : "opacity-0"
          }`}
        >
          <Trash2 className="w-4 h-4 shrink-0" />
          <span>Hapus</span>
        </div>

        {/* Kanan: tandai dibaca (muncul saat digeser ke kiri) */}
        <div
          className={`h-full w-1/2 bg-slate-800 flex items-center justify-end pr-4 gap-1.5 text-white font-medium text-xs transition-opacity duration-150 ${
            offsetX < -15 ? "opacity-100" : "opacity-0"
          }`}
        >
          <span>Tandai dibaca</span>
          <Check className="w-4 h-4 shrink-0" />
        </div>
      </div>

      {/* Kartu depan yang bergeser */}
      <div
        role="button"
        tabIndex={0}
        style={{
          transform: isRemoving
            ? "translateX(100%)"
            : `translateX(${offsetX}px)`,
          opacity: isRemoving ? 0 : 1,
          transition:
            isRemoving || offsetX === 0
              ? "transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.22s ease-out"
              : "none",
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        onClick={() => {
          if (unread) {
            onMarkAsRead(notif.id);
          }
        }}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && unread) {
            e.preventDefault();
            onMarkAsRead(notif.id);
          }
        }}
        className={`relative px-4 py-3.5 transition-colors select-none cursor-pointer touch-pan-y ${
          unread
            ? "bg-slate-50 hover:bg-slate-100/80"
            : "bg-white hover:bg-slate-50"
        }`}
      >
        <div className="flex items-start gap-3">
          {/* Ikon */}
          <div className="w-8 h-8 rounded-md bg-white border border-slate-200 text-slate-500 grid place-items-center shrink-0 mt-0.5">
            {renderNotifIcon(notif)}
          </div>

          <div className="flex-1 min-w-0 space-y-1 text-left">
            {/* Guru piket / admin: tampilkan nama siswa dan kelas */}
            {isPiket && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-900 truncate">
                  {notif.nama || "Siswa"}
                </span>
                <span className="text-[11px] text-slate-500 shrink-0">
                  {notif.kelas || "-"}
                </span>
              </div>
            )}

            {/* Judul + label */}
            <div className="flex items-start justify-between gap-2">
              <p
                className={`text-sm leading-snug ${
                  unread
                    ? "font-semibold text-slate-900"
                    : "font-medium text-slate-700"
                }`}
              >
                <span
                  className={`inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle ${dot}`}
                  aria-hidden
                />
                {notif.judul ||
                  (isDisetujui
                    ? isPiket
                      ? "Telah disetujui"
                      : "Surat telah disetujui"
                    : isDitolak
                      ? "Pengajuan ditolak"
                      : "Menunggu verifikasi guru")}
              </p>

              {(notif.badge || notif.jenis) && (
                <span className="text-[11px] text-slate-500 border border-slate-200 rounded px-1.5 py-px shrink-0">
                  {notif.badge || notif.jenis}
                </span>
              )}
            </div>

            {/* Pesan utama */}
            {(notif.pesan || notif.tanggal_mulai) && (
              <p className="text-xs text-slate-600 leading-relaxed">
                {notif.pesan ||
                  (notif.tanggal_mulai ? (
                    <>
                      Periode{" "}
                      <span className="font-medium text-slate-800">
                        {notif.tanggal_mulai} s/d {notif.tanggal_selesai}
                      </span>
                    </>
                  ) : null)}
              </p>
            )}

            {/* Alasan legacy jika pesan tidak ada */}
            {notif.alasan && !notif.pesan && (
              <p className="text-xs text-slate-500 line-clamp-2">
                &ldquo;{notif.alasan}&rdquo;
              </p>
            )}

            {/* Catatan dari guru / pihak sekolah */}
            {(notif.catatan || notif.catatan_guru) && !isPiket && (
              <div className="mt-1 rounded-md bg-white border border-slate-200 px-2.5 py-2 text-xs text-slate-700">
                <span className="block text-[11px] text-slate-500 mb-0.5">
                  Catatan pihak sekolah
                </span>
                &ldquo;{notif.catatan || notif.catatan_guru}&rdquo;
              </div>
            )}

            {/* Waktu */}
            {notif.waktu && (
              <p className="text-[11px] text-slate-400 pt-0.5">
                {formatWaktu(notif.waktu)}
              </p>
            )}

            {/* Aksi cepat */}
            {notif.action_label && (
              <div className="pt-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 truncate">
                  {notif.type === "pjj"
                    ? "Presensi tanpa batasan lokasi"
                    : "Tindakan diperlukan"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    if (onActionClick) {
                      onActionClick(notif);
                    } else if (onNavigate) {
                      onNavigate(notif.action_url || notif);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100/70 text-xs font-semibold text-blue-700 transition-colors cursor-pointer shrink-0"
                >
                  <span>{notif.action_label}</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export interface NotificationDropdownProps {
  notifications?: NotificationItemData[];
  dismissedIds?: (string | number)[];
  onDismiss?: (id: string | number) => void;
  onDismissAll?: () => void;
  variant?: "header" | "navbar" | "pill";
  align?: "right" | "left";
  role?: "siswa" | "piket" | "admin" | string;
  userId?: string | number;
  onNavigate?: (target?: any) => void;
  onActionClick?: (notif: NotificationItemData) => void;
}

/**
 * NotificationDropdown Component
 */
export default function NotificationDropdown({
  notifications = [],
  dismissedIds: propDismissedIds,
  onDismiss: propOnDismiss,
  onDismissAll: propOnDismissAll,
  variant = "header", // "header" (kepala halaman portal) | "navbar" (lebih kecil)
  align = "right",
  role = "siswa", // "siswa" | "piket" | "admin"
  userId,
  onNavigate,
  onActionClick,
}: NotificationDropdownProps): React.JSX.Element {
  const [isOpen, setIsOpen] = useState(false);
  const isDesktop = useMediaQuery("(min-width: 640px)");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const isPiket = role === "piket" || role === "admin";

  const storageKeyRead = userId
    ? `smkn21_read_notifs_${role}_${userId}`
    : `smkn21_read_notifs_${role}`;
  const storageKeyDeleted = userId
    ? `smkn21_deleted_notifs_${role}_${userId}`
    : `smkn21_deleted_notifs_${role}`;

  // Notifikasi yang sudah dibaca (tetap ada di riwayat, penanda hilang)
  const [readIds, setReadIds] = useState<(string | number)[]>(() => {
    try {
      const raw = localStorage.getItem(storageKeyRead);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Notifikasi yang dihapus dari daftar
  const [deletedIds, setDeletedIds] = useState<(string | number)[]>(() => {
    try {
      const raw = localStorage.getItem(storageKeyDeleted);
      const initial = raw ? JSON.parse(raw) : [];
      if (Array.isArray(propDismissedIds)) {
        return Array.from(new Set([...initial, ...propDismissedIds]));
      }
      return initial;
    } catch {
      return propDismissedIds || [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKeyRead, JSON.stringify(readIds));
    } catch {
      // ignore
    }
  }, [readIds, storageKeyRead]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKeyDeleted, JSON.stringify(deletedIds));
    } catch {
      // ignore
    }
  }, [deletedIds, storageKeyDeleted]);

  const [activeTab, setActiveTab] = useState<"semua" | "unread">("semua");

  // Notifikasi yang belum dihapus
  const visibleList = useMemo(() => {
    return notifications.filter((item) => !deletedIds.includes(item.id));
  }, [notifications, deletedIds]);

  // Apakah item belum dibaca
  const isItemUnread = useCallback(
    (item: NotificationItemData) => {
      if (readIds.includes(item.id)) return false;
      if (isPiket && item.status_pengajuan === "Menunggu") {
        return true;
      }
      return !readIds.includes(item.id);
    },
    [readIds, isPiket],
  );

  const unreadCount = useMemo(() => {
    return visibleList.filter(isItemUnread).length;
  }, [visibleList, isItemUnread]);

  const displayedList = useMemo(() => {
    if (activeTab === "unread") {
      return visibleList.filter(isItemUnread);
    }
    return visibleList;
  }, [visibleList, activeTab, isItemUnread]);

  const handleMarkAsRead = (id: string | number) => {
    setReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleMarkAllAsRead = () => {
    const allIds = visibleList.map((item) => item.id);
    setReadIds((prev) => Array.from(new Set([...prev, ...allIds])));
  };

  const handleDeleteNotif = (id: string | number) => {
    setDeletedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    if (propOnDismiss) {
      propOnDismiss(id);
    }
  };

  const handleDeleteAllNotif = () => {
    const allIds = visibleList.map((item) => item.id);
    setDeletedIds((prev) => Array.from(new Set([...prev, ...allIds])));
    if (propOnDismissAll) {
      propOnDismissAll();
    }
  };

  // Tombol lonceng: selaras dengan tombol aksi SMKN 21
  const buttonClasses =
    variant === "pill"
      ? `relative grid h-10 w-10 place-items-center rounded-full border shadow-[0_4px_16px_rgba(37,99,235,0.08)] backdrop-blur-xs transition-all cursor-pointer ${
          isOpen
            ? "bg-blue-50 text-[#2563EB] border-blue-200"
            : "bg-white/95 hover:bg-white text-[#172554] border-white/95 hover:border-blue-200"
        }`
      : variant === "header"
        ? `relative p-2.5 rounded-xl border shadow-2xs transition-colors cursor-pointer ${
            isOpen
              ? "bg-blue-50 text-blue-700 border-blue-200"
              : "bg-white hover:bg-slate-50 text-slate-700 border-slate-200"
          }`
        : `relative p-2 rounded-xl border shadow-2xs transition-colors cursor-pointer ${
            isOpen
              ? "bg-blue-50 text-blue-700 border-blue-200"
              : "bg-white hover:bg-slate-50 text-slate-600 border-slate-200"
          }`;

  const heading =
    role === "admin"
      ? "Notifikasi administrator"
      : role === "piket"
        ? "Notifikasi guru piket"
        : "Notifikasi";

  const renderNotificationContent = () => (
    <>
      {/* Header */}
      <div className="border-b border-slate-100 bg-white">
        <div className="px-4 pt-4 pb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h4
              id="notif-header-title"
              className="text-sm font-extrabold text-[#172554] truncate"
            >
              {heading}
            </h4>
            <p className="text-xs text-slate-500 truncate">
              {isPiket
                ? "Izin menunggu, keterlambatan & dispensasi"
                : "Pemberitahuan resmi sekolah & kehadiran"}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 pt-0.5">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                title="Tandai semua sebagai sudah dibaca"
              >
                Baca semua
              </button>
            )}

            {visibleList.length > 0 && (
              <button
                type="button"
                onClick={handleDeleteAllNotif}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                title="Hapus semua notifikasi dari daftar"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Hapus</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab */}
        <div className="px-4 flex items-center gap-5" role="tablist">
          {(
            [
              { id: "semua", label: "Semua", count: visibleList.length },
              { id: "unread", label: "Belum dibaca", count: unreadCount },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`py-2.5 -mb-px text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === tab.id
                  ? "border-blue-600 text-blue-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <span>{tab.label}</span>
              {tab.count > 0 && (
                <span
                  className={`tabular-nums px-1.5 py-0.5 rounded-md text-[11px] ${
                    tab.id === "unread"
                      ? "bg-rose-50 text-rose-600"
                      : activeTab === tab.id
                        ? "bg-blue-50 text-blue-700"
                        : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Daftar notifikasi */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 custom-scrollbar max-h-[60vh] sm:max-h-96">
        {displayedList.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-bold text-[#172554]">
              {activeTab === "unread"
                ? "Semua sudah dibaca"
                : isPiket
                  ? "Belum ada aktivitas piket"
                  : "Tidak ada notifikasi"}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto leading-relaxed">
              {activeTab === "unread"
                ? "Tidak ada pemberitahuan baru yang perlu perhatian Anda."
                : isPiket
                  ? "Izin yang menunggu verifikasi atau keterlambatan siswa hari ini akan tampil di sini."
                  : "Semua pemberitahuan sekolah telah dibersihkan."}
            </p>
          </div>
        ) : (
          displayedList.map((notif) => (
            <SwipeableNotificationItem
              key={notif.id}
              notif={notif}
              unread={isItemUnread(notif)}
              isPiket={isPiket}
              onMarkAsRead={handleMarkAsRead}
              onDelete={handleDeleteNotif}
              onActionClick={onActionClick}
              onNavigate={onNavigate}
              setIsOpen={setIsOpen}
            />
          ))
        )}
      </div>
    </>
  );

  return (
    <div className="relative inline-block text-left">
      {/* Tombol lonceng */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        title={
          isPiket
            ? "Verifikasi izin & sakit siswa"
            : "Pemberitahuan & pusat notifikasi"
        }
        className={buttonClasses}
        aria-expanded={isOpen}
        aria-label="Notifikasi"
      >
        <Bell className="w-5 h-5" />

        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-[18px] min-w-[18px] px-1 items-center justify-center rounded-full bg-rose-500 text-[10px] font-semibold tabular-nums text-white ring-2 ring-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {/* Popover desktop (sm+) memakai FloatingPanel portal agar tidak terpotong overflow-hidden maupun tertindih elemen di bawahnya */}
      {isDesktop ? (
        <FloatingPanel
          anchorRef={triggerRef}
          open={isOpen}
          onClose={() => setIsOpen(false)}
          align={align}
          width={384}
          maxHeight={520}
          className="overflow-hidden! flex flex-col text-slate-900"
        >
          {renderNotificationContent()}
        </FloatingPanel>
      ) : (
        /* Bottom sheet mobile (< sm) */
        <Sheet
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
          labelledBy="notif-header-title"
          size="md"
        >
          {renderNotificationContent()}
        </Sheet>
      )}
    </div>
  );
}
