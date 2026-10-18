import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Calendar,
  Download,
  ExternalLink,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  FileText,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { liburService } from "../services/liburService";
import { useRealtimeSubscription } from "../services/realtimeService";
import ProfileModal from "../components/ProfileModal";
import HolidayCalendarView from "../components/libur/HolidayCalendarView";
import Sheet from "../components/ui/Sheet";
import logoSMKN21 from "../assets/Logo SMKN21.png";
import { HolidayEvent, HolidayStatusResponse } from "../types/libur";

/** Format "2026-10-17" -> "17 Oktober 2026". Jika format tak dikenali, tampilkan apa adanya. */
const formatTanggal = (value?: string): string => {
  if (!value) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value);
  if (isNaN(date.getTime())) return value;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const formatKategori = (kat?: string): string => {
  switch (kat) {
    case "libur_nasional":
      return "Hari Libur Nasional";
    case "cuti_bersama":
      return "Cuti Bersama";
    case "libur_semester":
      return "Libur Akhir Semester";
    case "kegiatan_khusus":
      return "Hari Khusus Sekolah";
    default:
      return "Agenda Kalender Pendidikan";
  }
};

export default function HalamanLibur() {
  const navigate = useNavigate();
  const { user, role, todayStatus, refreshTodayStatus } = useAuth();

  const [statusData, setStatusData] = useState<HolidayStatusResponse | null>(
    (todayStatus as HolidayStatusResponse) || null,
  );
  const [, setLoading] = useState<boolean>(!todayStatus);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [profileModalTab, setProfileModalTab] = useState<string>("profil");

  const todayLabel = useMemo(() => {
    return new Date().toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }, []);

  // PDF preview
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState<boolean>(true);
  const [pdfCurrentPage, setPdfCurrentPage] = useState<number>(1);
  const [pdfTotalPages, setPdfTotalPages] = useState<number>(1);

  // Kalender
  const [showCalendarModal, setShowCalendarModal] = useState<boolean>(false);
  const [calendarEvents, setCalendarEvents] = useState<HolidayEvent[]>([]);
  const [calendarYear, setCalendarYear] = useState<string>(
    String(new Date().getFullYear()),
  );
  const [calendarMonth, setCalendarMonth] = useState<number>(
    new Date().getMonth(),
  );

  const fetchCalendarEvents = useCallback(async (year: string) => {
    try {
      const res = await liburService.getHariLiburList({ tahun: year });
      if (Array.isArray(res)) {
        setCalendarEvents(res);
      } else if (res && (res as any).data && Array.isArray((res as any).data)) {
        setCalendarEvents((res as any).data);
      }
      setCalendarYear(year);
    } catch (e) {
      console.warn("Gagal mengambil kalender libur:", e);
    }
  }, []);

  useEffect(() => {
    if (showCalendarModal) {
      fetchCalendarEvents(calendarYear);
    }
  }, [showCalendarModal, calendarYear, fetchCalendarEvents]);

  // Status operasional hari ini
  const fetchStatus = useCallback(async () => {
    try {
      const data = await liburService.getStatusToday();
      if (data && data.success) {
        setStatusData(data);
        if (refreshTodayStatus) {
          refreshTodayStatus();
        }

        // Jika akun admin tidak sengaja berada di halaman libur, segera alihkan ke Portal Admin
        if (role === "admin") {
          navigate("/portal-admin", { replace: true });
          return;
        }

        // Jika hari ini ternyata hari sekolah aktif (misal admin membatalkan libur)
        if (data.is_school_day) {
          if (role === "siswa") {
            navigate("/portal-siswa", { replace: true });
          } else if (role === "piket") {
            navigate("/portal-piket", { replace: true });
          }
        }
      }
    } catch (err) {
      console.warn("Gagal memperbarui status hari libur:", err);
    } finally {
      setLoading(false);
    }
  }, [navigate, role, refreshTodayStatus]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  // Sinkronisasi realtime saat kalender admin berubah
  useRealtimeSubscription(["libur", "presensi"], () => {
    fetchStatus();
  });

  const holidayEvent = statusData?.holiday_event;
  const suratUrl = holidayEvent?.lampiran_surat || "";
  const namaFileSurat =
    holidayEvent?.nama_file_surat || "Surat_Edaran_Resmi.pdf";
  const isPdf = suratUrl.toLowerCase().includes(".pdf");

  // Jumlah halaman PDF
  useEffect(() => {
    if (holidayEvent?.total_pages && Number(holidayEvent.total_pages) > 0) {
      setPdfTotalPages(Number(holidayEvent.total_pages));
    } else if (isPdf && suratUrl) {
      const filename = suratUrl.split("/").pop();
      if (filename) {
        liburService
          .getDokumenInfo(filename)
          .then((res: any) => {
            if (res?.total_pages && Number(res.total_pages) > 0) {
              setPdfTotalPages(Number(res.total_pages));
            }
          })
          .catch(() => {});
      }
    }
  }, [holidayEvent, isPdf, suratUrl]);

  const judulLibur =
    holidayEvent?.nama ||
    (statusData?.is_weekend
      ? `Libur Akhir Pekan (${statusData?.nama_hari || "Sabtu/Minggu"})`
      : "Hari Libur Sekolah");

  const deskripsi =
    holidayEvent?.keterangan ||
    statusData?.message ||
    "Presensi dan kegiatan belajar mengajar di SMKN 21 Jakarta diliburkan.";

  const isRange =
    !!holidayEvent?.tanggal_selesai &&
    holidayEvent.tanggal_mulai !== holidayEvent.tanggal_selesai;

  const roleLabel =
    role === "siswa" ? "Siswa" : role === "piket" ? "Guru Piket" : "Admin";

  const linkBtn =
    "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors";

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-5 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={logoSMKN21}
              alt="Logo SMKN 21 Jakarta"
              className="w-7 h-7 object-contain shrink-0"
            />
            <span className="text-sm font-semibold truncate">
              SMKN 21 Jakarta
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {role === "admin" && (
              <button
                type="button"
                onClick={() => navigate("/portal-admin")}
                className={`${linkBtn} cursor-pointer`}
              >
                Portal Admin
              </button>
            )}

            {user ? (
              <button
                type="button"
                onClick={() => {
                  setProfileModalTab("profil");
                  setIsProfileModalOpen(true);
                }}
                className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
                title="Lihat profil"
              >
                <span className="w-7 h-7 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-semibold overflow-hidden shrink-0">
                  {user.foto_profil ? (
                    <img
                      src={user.foto_profil}
                      alt={user.nama}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    user.nama?.charAt(0) || "U"
                  )}
                </span>
                <span className="hidden sm:block text-left leading-tight max-w-[140px]">
                  <span className="block text-xs font-medium truncate">
                    {user.nama}
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    {roleLabel}
                  </span>
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate("/login")}
                className="px-3.5 py-1.5 rounded-md bg-slate-900 hover:bg-slate-700 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                Masuk
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-5 py-12 sm:py-20">
        {/* Status */}
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" aria-hidden />
          <span>Libur</span>
          <span aria-hidden>·</span>
          <span>{todayLabel}</span>
        </p>

        {/* Judul */}
        <h1 className="mt-4 text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-balance">
          {judulLibur}
        </h1>
        <p className="mt-5 text-base text-slate-600 leading-relaxed max-w-xl">
          {deskripsi}
        </p>

        {/* Detail */}
        {(holidayEvent?.kategori || holidayEvent?.tanggal_mulai) && (
          <dl className="mt-10 border-t border-slate-200 text-sm">
            {holidayEvent?.tanggal_mulai && (
              <div className="flex gap-4 py-3 border-b border-slate-200">
                <dt className="w-24 shrink-0 text-slate-500">
                  {isRange ? "Periode" : "Tanggal"}
                </dt>
                <dd className="font-medium">
                  {isRange
                    ? `${formatTanggal(holidayEvent.tanggal_mulai)} – ${formatTanggal(holidayEvent.tanggal_selesai)}`
                    : formatTanggal(holidayEvent.tanggal_mulai)}
                </dd>
              </div>
            )}
            {holidayEvent?.kategori && (
              <div className="flex gap-4 py-3 border-b border-slate-200">
                <dt className="w-24 shrink-0 text-slate-500">Kategori</dt>
                <dd className="font-medium">
                  {formatKategori(holidayEvent.kategori)}
                </dd>
              </div>
            )}
          </dl>
        )}

        <button
          type="button"
          onClick={() => setShowCalendarModal(true)}
          className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-slate-900 underline underline-offset-4 decoration-slate-300 hover:decoration-slate-900 transition-colors cursor-pointer"
        >
          <Calendar className="w-4 h-4" />
          Lihat kalender libur
        </button>

        {/* Surat edaran */}
        <section className="mt-14">
          {suratUrl ? (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-5 h-5 text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <h2 className="text-sm font-medium">Surat edaran</h2>
                    <p className="text-xs text-slate-500 truncate">
                      {namaFileSurat}
                      {isPdf ? ` · ${pdfTotalPages} halaman` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-center shrink-0">
                  <a
                    href={suratUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={linkBtn}
                    title="Buka di tab baru"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Buka</span>
                  </a>
                  <a
                    href={suratUrl}
                    download
                    className={linkBtn}
                    title="Unduh surat"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Unduh</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setIsPdfPreviewOpen((prev) => !prev)}
                    aria-expanded={isPdfPreviewOpen}
                    aria-label={
                      isPdfPreviewOpen
                        ? "Sembunyikan pratinjau"
                        : "Tampilkan pratinjau"
                    }
                    className={`${linkBtn} cursor-pointer ${isPdf ? "hidden md:inline-flex" : ""}`}
                  >
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-200 ${
                        isPdfPreviewOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>
              </div>

              {isPdfPreviewOpen &&
                (isPdf ? (
                  // PDF: pratinjau hanya di layar md ke atas; di HP cukup tombol Buka / Unduh
                  <div className="hidden md:block border-t border-slate-200">
                    <div className="flex items-center justify-center gap-1 px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                      <button
                        type="button"
                        onClick={() =>
                          setPdfCurrentPage((p) => Math.max(1, p - 1))
                        }
                        disabled={pdfCurrentPage <= 1}
                        className="p-1.5 rounded-md hover:bg-slate-200/70 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        title="Halaman sebelumnya"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={pdfTotalPages}
                        value={pdfCurrentPage}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          if (!isNaN(val) && val >= 1 && val <= pdfTotalPages) {
                            setPdfCurrentPage(val);
                          }
                        }}
                        className="w-10 text-center bg-white border border-slate-300 rounded-md py-0.5 font-medium text-slate-900 focus:outline-hidden focus:border-slate-900"
                        aria-label="Nomor halaman"
                      />
                      <span className="px-1">dari {pdfTotalPages}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPdfCurrentPage((p) =>
                            Math.min(pdfTotalPages, p + 1),
                          )
                        }
                        disabled={pdfCurrentPage >= pdfTotalPages}
                        className="p-1.5 rounded-md hover:bg-slate-200/70 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        title="Halaman selanjutnya"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <iframe
                      key={`pdf-page-${pdfCurrentPage}`}
                      src={`${suratUrl}#page=${pdfCurrentPage}&toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
                      title="Pratinjau surat edaran"
                      className="w-full h-[70vh] min-h-[480px] border-none block bg-slate-100"
                    />
                  </div>
                ) : (
                  <div className="border-t border-slate-200 bg-slate-50 p-3 flex justify-center">
                    <img
                      src={suratUrl}
                      alt="Pratinjau surat edaran"
                      className="max-w-full max-h-[750px] rounded-md object-contain"
                    />
                  </div>
                ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 leading-relaxed max-w-xl border-t border-slate-200 pt-4">
              Tidak ada surat edaran khusus untuk agenda ini. Libur mengikuti
              Kalender Pendidikan resmi Dinas Pendidikan DKI Jakarta.
            </p>
          )}
        </section>
      </main>

      {/* Modal Profil */}
      {isProfileModalOpen && (
        <ProfileModal
          isOpen={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
          initialTab={profileModalTab}
        />
      )}

      {/* Kalender lengkap */}
      <Sheet
        isOpen={showCalendarModal}
        onClose={() => setShowCalendarModal(false)}
        labelledBy="calendar-modal-title"
        size="xl"
        tall
      >
        <div className="flex flex-col h-full overflow-hidden bg-white">
          <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
            <div>
              <h2
                id="calendar-modal-title"
                className="text-base font-semibold tracking-tight"
              >
                Kalender libur
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Libur nasional, libur semester, dan agenda khusus sekolah
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCalendarModal(false)}
              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              title="Tutup"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <HolidayCalendarView
              events={calendarEvents}
              selectedYear={calendarYear}
              onSelectYear={(y) => fetchCalendarEvents(y)}
              selectedMonth={calendarMonth}
              onSelectMonth={(m) => setCalendarMonth(m)}
              isAdmin={role === "admin"}
            />
          </div>
        </div>
      </Sheet>
    </div>
  );
}
