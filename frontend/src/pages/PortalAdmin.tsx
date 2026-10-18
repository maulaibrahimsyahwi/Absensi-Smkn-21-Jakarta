import React, { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  UserPlus,
  BarChart3,
  ClipboardCheck,
  ShieldAlert,
  Camera,
  BookOpen,
  CalendarDays,
  Laptop,
  GraduationCap,
  Database,
  HardDrive,
  Building2,
  ChevronRight,
  UserRound,
  Clock,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";
import ProfileModal from "../components/ProfileModal";
import ToastNotification, {
  ToastNotificationProps,
} from "../components/common/ToastNotification";
import NotificationDropdown from "../components/NotificationDropdown";
import ModalPengaturanPJJ from "../components/pjj/ModalPengaturanPJJ";
import ModalKalenderLibur from "../components/libur/ModalKalenderLibur";
import ModalTahunAjaran from "../components/admin/ModalTahunAjaran";
import ModalDisasterRecovery from "../components/admin/ModalDisasterRecovery";
import ModalHousekeepingStorage from "../components/admin/ModalHousekeepingStorage";
import ModalExportLaporanSudin from "../components/admin/ModalExportLaporanSudin";
import { liburService } from "../services/liburService";
import { useRealtimeSubscription } from "../services/realtimeService";
import { HolidayStatusResponse } from "../types/libur";
import {
  getStoredIdleTimeout,
  IdleTimeoutOption,
  IDLE_TIMEOUT_CHANGE_EVENT,
} from "../utils/idleTimeout";

interface SummaryData {
  total_siswa: number;
  siswa_aktif: number;
  siswa_alumni: number;
  siswa_biometrik: number;
  persentase_biometrik: number;
  total_hadir_today: number;
  tepat_waktu: number;
  terlambat: number;
  sakit: number;
  izin: number;
  persentase_kehadiran: number;
  izin_menunggu: number;
  pelanggaran_bulan_ini: number;
  recent_presensi: Array<{
    id: number | string;
    nama: string;
    kelas: string;
    waktu?: string;
    status: string;
    [key: string]: any;
  }>;
}

/* ------------------------------------------------------------------ */
/* Komponen kecil                                                      */
/* ------------------------------------------------------------------ */

function StatLink({
  to,
  label,
  value,
  hint,
}: {
  to: string;
  label: string;
  value: React.ReactNode;
  hint?: string;
}) {
  return (
    <Link
      to={to}
      className="group bg-white p-4 sm:p-5 hover:bg-slate-50 transition-colors"
    >
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">{label}</p>
        <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-600 group-hover:translate-x-0.5 transition" />
      </div>
      <p className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-slate-900">
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </Link>
  );
}

interface MenuRowProps {
  icon: React.ElementType;
  title: string;
  desc: string;
  to?: string;
  onClick?: () => void;
  dot?: string;
  action?: string;
}

function MenuRow({
  icon: Icon,
  title,
  desc,
  to,
  onClick,
  dot,
  action,
}: MenuRowProps) {
  const cls =
    "group w-full flex items-center gap-3 py-3.5 text-left border-b border-slate-200 cursor-pointer";
  const content = (
    <>
      <span className="w-9 h-9 rounded-md bg-slate-100 text-slate-600 grid place-items-center shrink-0 group-hover:bg-slate-900 group-hover:text-white transition-colors">
        <Icon className="w-4 h-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-sm font-medium text-slate-900">
          <span className="truncate">{title}</span>
          {dot && (
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`}
              aria-hidden
            />
          )}
        </span>
        <span className="block text-xs text-slate-500 truncate">{desc}</span>
      </span>
      {action && (
        <span className="hidden sm:inline text-xs text-slate-400 group-hover:text-slate-700 transition-colors">
          {action}
        </span>
      )}
      <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-700 group-hover:translate-x-0.5 transition shrink-0" />
    </>
  );
  return to ? (
    <Link to={to} className={cls}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {content}
    </button>
  );
}

const statusDot = (status: string) =>
  status === "Tepat Waktu"
    ? "bg-emerald-500"
    : status === "Terlambat"
      ? "bg-amber-500"
      : "bg-blue-500";

/* ------------------------------------------------------------------ */

export default function PortalAdmin() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [loading, setLoading] = useState<boolean>(true);
  const [summaryData, setSummaryData] = useState<SummaryData>({
    total_siswa: 0,
    siswa_aktif: 0,
    siswa_alumni: 0,
    siswa_biometrik: 0,
    persentase_biometrik: 0,
    total_hadir_today: 0,
    tepat_waktu: 0,
    terlambat: 0,
    sakit: 0,
    izin: 0,
    persentase_kehadiran: 0,
    izin_menunggu: 0,
    pelanggaran_bulan_ini: 0,
    recent_presensi: [],
  });

  const [pengajuanList, setPengajuanList] = useState<any[]>([]);

  // Modal Profile & PJJ States
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [profileModalTab, setProfileModalTab] = useState<string>("profil");
  const [isPjjModalOpen, setIsPjjModalOpen] = useState<boolean>(false);
  const [pjjActiveInfo, setPjjActiveInfo] = useState<any>(null);
  const [isLiburModalOpen, setIsLiburModalOpen] = useState<boolean>(false);
  const [liburModalTab, setLiburModalTab] = useState<string>("daftar");
  const [liburStatusToday, setLiburStatusToday] =
    useState<HolidayStatusResponse | null>(null);
  const [isTahunAjaranModalOpen, setIsTahunAjaranModalOpen] =
    useState<boolean>(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState<boolean>(false);
  const [isHousekeepingOpen, setIsHousekeepingOpen] = useState<boolean>(false);
  const [isSudinModalOpen, setIsSudinModalOpen] = useState<boolean>(false);
  const [notification, setNotification] =
    useState<ToastNotificationProps["notification"]>(null);

  // Pengaturan Waktu Idle Layar
  const [idleTimeoutMinutes, setIdleTimeoutMinutes] =
    useState<IdleTimeoutOption>(() => getStoredIdleTimeout());

  useEffect(() => {
    const handleSync = (e: Event) => {
      const custom = e as CustomEvent<IdleTimeoutOption>;
      if (custom.detail !== undefined) {
        setIdleTimeoutMinutes(custom.detail);
      } else {
        setIdleTimeoutMinutes(getStoredIdleTimeout());
      }
    };
    window.addEventListener(IDLE_TIMEOUT_CHANGE_EVENT, handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      window.removeEventListener(IDLE_TIMEOUT_CHANGE_EVENT, handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, []);

  // Live Clock (WIB)
  const [currentTimeStr, setCurrentTimeStr] = useState<string>("");

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTimeStr(
        now.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }) + " WIB",
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const todayIndoStr = new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  // Ringkasan statistik, notifikasi izin, status PJJ & hari libur
  const fetchSummary = useCallback(async () => {
    setLoading(true);
    try {
      const [resSummary, resNotif, resPjj, resLibur] = await Promise.allSettled(
        [
          api.get("/rekap/admin_summary"),
          api.get("/piket/notifikasi"),
          api.get("/pjj/status"),
          liburService.getStatusToday(),
        ],
      );

      if (
        resSummary.status === "fulfilled" &&
        resSummary.value.data?.success &&
        resSummary.value.data.data
      ) {
        setSummaryData(resSummary.value.data.data);
      }
      if (
        resNotif.status === "fulfilled" &&
        resNotif.value.data?.success &&
        Array.isArray(resNotif.value.data.notifikasi)
      ) {
        setPengajuanList(resNotif.value.data.notifikasi);
      }
      if (
        resPjj.status === "fulfilled" &&
        resPjj.value.data?.success &&
        resPjj.value.data.data
      ) {
        setPjjActiveInfo(resPjj.value.data.data);
      }
      if (resLibur.status === "fulfilled" && resLibur.value?.success) {
        setLiburStatusToday(resLibur.value as HolidayStatusResponse);
      }
    } catch (err) {
      console.error("Gagal memuat ringkasan admin:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  // Sinkronisasi realtime lintas tab & perangkat admin
  useRealtimeSubscription(
    ["presensi", "izin", "pelanggaran", "piket", "siswa", "libur", "pjj"],
    () => {
      fetchSummary();
    },
  );

  const openProfile = (tab = "profil") => {
    setProfileModalTab(tab);
    setIsProfileModalOpen(true);
  };

  // Status operasional hari ini -> titik + teks
  const liburBadge = liburStatusToday
    ? liburStatusToday.is_holiday
      ? {
          dot: "bg-rose-500",
          label: liburStatusToday.holiday_event?.nama
            ? `Libur: ${liburStatusToday.holiday_event.nama}`
            : "Sekolah libur",
        }
      : liburStatusToday.is_special_school_day
        ? {
            dot: "bg-amber-500",
            label: `Masuk khusus: ${liburStatusToday.holiday_event?.nama || "Kegiatan"}`,
          }
        : liburStatusToday.is_weekend
          ? { dot: "bg-slate-400", label: "Akhir pekan" }
          : { dot: "bg-emerald-500", label: "Aktif pembelajaran" }
    : null;

  const val = (v: React.ReactNode) => (loading ? "–" : v);

  return (
    <div className="min-h-screen max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-10">
      <ToastNotification
        notification={notification}
        onClose={() => setNotification(null)}
      />

      {/* Identitas */}
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-slate-100 text-slate-400 grid place-items-center shrink-0 overflow-hidden">
              {user?.foto_profil ? (
                <img
                  src={user.foto_profil}
                  alt={user?.nama || "Admin"}
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserRound className="w-6 h-6" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Administrator</p>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 truncate">
                {user?.nama || "Administrator SMKN 21"}
              </h1>
            </div>
          </div>

          {/* Varian "header" NotificationDropdown dibuat untuk latar gelap */}
          <div className="rounded-lg bg-slate-900 shrink-0">
            <NotificationDropdown
              notifications={pengajuanList}
              variant="header"
              align="right"
              role="admin"
              userId={user?.id}
              onNavigate={() => navigate("/dashboard")}
            />
          </div>
        </div>

        <p className="flex items-center gap-x-3 gap-y-1 flex-wrap text-sm text-slate-500">
          <span>{todayIndoStr}</span>
          <span className="tabular-nums text-slate-900 font-medium">
            {currentTimeStr}
          </span>
          {liburBadge && (
            <button
              type="button"
              onClick={() => setIsLiburModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-slate-700 hover:text-slate-900 underline underline-offset-4 decoration-slate-300 hover:decoration-slate-900 transition-colors cursor-pointer"
              title="Buka pengaturan kalender & hari libur"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${liburBadge.dot}`}
                aria-hidden
              />
              {liburBadge.label}
            </button>
          )}
        </p>
      </header>

      {/* Statistik */}
      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Statistik hari ini
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Siswa, biometrik wajah, kehadiran, dan perizinan
          </p>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden">
          <StatLink
            to="/registrasi"
            label="Siswa aktif"
            value={val(summaryData.siswa_aktif)}
            hint="siswa"
          />
          <StatLink
            to="/registrasi"
            label="Biometrik wajah"
            value={val(`${summaryData.persentase_biometrik}%`)}
            hint={`${summaryData.siswa_biometrik} siswa terdaftar`}
          />
          <StatLink
            to="/dashboard?tab=rekap_siswa"
            label="Kehadiran"
            value={val(`${summaryData.persentase_kehadiran}%`)}
          />
          <StatLink
            to="/dashboard?tab=verifikasi_izin"
            label="Izin menunggu"
            value={val(summaryData.izin_menunggu)}
            hint="perlu verifikasi"
          />
        </div>
      </section>

      {/* Layanan harian */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Layanan harian</h2>
        <div className="grid sm:grid-cols-2 sm:gap-x-10 border-t border-slate-200">
          <MenuRow
            icon={UserPlus}
            title="Data siswa"
            desc="Registrasi & biometrik wajah"
            to="/registrasi"
          />
          <MenuRow
            icon={BarChart3}
            title="Rekap presensi"
            desc="Laporan & verifikasi"
            to="/dashboard"
          />
          <MenuRow
            icon={ClipboardCheck}
            title="Meja guru piket"
            desc="Izin masuk & keluar"
            to="/piket"
          />
          <MenuRow
            icon={ShieldAlert}
            title="Buku pelanggaran"
            desc="Tata tertib & sanksi"
            to="/pelanggaran"
          />
          <MenuRow
            icon={Camera}
            title="Presensi harian"
            desc="Kiosk scan wajah"
            to="/harian"
          />
          <MenuRow
            icon={BookOpen}
            title="Perpustakaan"
            desc="Kunjungan & peminjaman"
            to="/perpus"
          />
        </div>
      </section>

      {/* Pengaturan sekolah */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          Pengaturan sekolah
        </h2>
        <div className="grid sm:grid-cols-2 sm:gap-x-10 border-t border-slate-200">
          <MenuRow
            icon={CalendarDays}
            title="Kalender & libur sekolah"
            desc={
              liburStatusToday?.is_holiday
                ? liburStatusToday.holiday_event?.nama || "Libur sekolah"
                : "Kalender SKB & hari libur sekolah"
            }
            dot={liburStatusToday?.is_holiday ? "bg-rose-500" : undefined}
            action="Kelola"
            onClick={() => {
              setLiburModalTab("daftar");
              setIsLiburModalOpen(true);
            }}
          />
          <MenuRow
            icon={Laptop}
            title="Mode daring (PJJ)"
            desc={
              pjjActiveInfo?.is_active_today
                ? "Mode daring sedang aktif"
                : "Atur jadwal & kelas pembelajaran jarak jauh"
            }
            dot={pjjActiveInfo?.is_active_today ? "bg-emerald-500" : undefined}
            action="Kelola"
            onClick={() => setIsPjjModalOpen(true)}
          />
          <MenuRow
            icon={GraduationCap}
            title="Tahun ajaran & semester"
            desc="Semester & toleransi jam masuk"
            action="Kelola"
            onClick={() => setIsTahunAjaranModalOpen(true)}
          />
          <MenuRow
            icon={Database}
            title="Cadangan basis data"
            desc="Backup otomatis & unduh berkas"
            action="Kelola"
            onClick={() => setIsBackupModalOpen(true)}
          />
          <MenuRow
            icon={HardDrive}
            title="Housekeeping storage"
            desc="Pangkas audit log & VACUUM DB"
            action="Kelola"
            onClick={() => setIsHousekeepingOpen(true)}
          />
          <MenuRow
            icon={Building2}
            title="Laporan bulanan Sudin"
            desc="Ekspor PDF & Excel resmi Sudin"
            action="Cetak"
            onClick={() => setIsSudinModalOpen(true)}
          />
        </div>
      </section>

      {/* Aktivitas presensi */}
      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Presensi terkini
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Scan wajah dan kehadiran siswa hari ini
            </p>
          </div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 underline underline-offset-4 decoration-slate-300 hover:decoration-slate-900 shrink-0"
          >
            Lihat semua rekap
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {summaryData.recent_presensi.length === 0 ? (
          <div className="py-10 text-center border-t border-b border-slate-200">
            <p className="text-sm font-medium text-slate-900">
              Belum ada presensi hari ini
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Siswa yang scan wajah akan tampil di sini.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 border-t border-b border-slate-200">
            {summaryData.recent_presensi.map((item) => (
              <li
                key={item.id}
                className="py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {item.nama}
                  </p>
                  <p className="text-xs text-slate-500">
                    {item.kelas} · {item.waktu ? item.waktu.split(" ")[1] : "-"}{" "}
                    WIB
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 shrink-0">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${statusDot(item.status)}`}
                    aria-hidden
                  />
                  {item.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Modal */}
      <ProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        initialTab={profileModalTab}
      />

      <ModalPengaturanPJJ
        isOpen={isPjjModalOpen}
        onClose={() => setIsPjjModalOpen(false)}
        onUpdated={fetchSummary}
      />

      <ModalKalenderLibur
        isOpen={isLiburModalOpen}
        onClose={() => setIsLiburModalOpen(false)}
        onRefreshStatus={fetchSummary}
        initialTab={liburModalTab}
      />

      <ModalTahunAjaran
        isOpen={isTahunAjaranModalOpen}
        onClose={() => setIsTahunAjaranModalOpen(false)}
        onUpdated={fetchSummary}
      />

      <ModalDisasterRecovery
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
      />

      <ModalHousekeepingStorage
        isOpen={isHousekeepingOpen}
        onClose={() => setIsHousekeepingOpen(false)}
        onSuccess={(msg) =>
          setNotification({
            type: "success",
            message: msg,
          })
        }
      />

      <ModalExportLaporanSudin
        isOpen={isSudinModalOpen}
        onClose={() => setIsSudinModalOpen(false)}
      />
    </div>
  );
}
