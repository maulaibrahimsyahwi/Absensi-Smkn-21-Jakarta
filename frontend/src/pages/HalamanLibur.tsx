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
  Clock,
  Info,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { liburService } from "../services/liburService";
import { useRealtimeSubscription } from "../services/realtimeService";
import HolidayCalendarView from "../components/libur/HolidayCalendarView";
import Sheet from "../components/ui/Sheet";
import holidayAbsensiImg from "../assets/holiday absensi.webp";
import { HolidayEvent, HolidayStatusResponse } from "../types/libur";

/** Format "2026-10-17" -> "17 Oktober 2026". */
const formatTanggal = (value?: string): string => {
  if (!value) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

export default function HalamanLibur() {
  const navigate = useNavigate();
  const { role, isPiket, todayStatus, refreshTodayStatus } = useAuth();

  const [statusData, setStatusData] = useState<HolidayStatusResponse | null>(
    (todayStatus as HolidayStatusResponse) || null,
  );
  const [, setLoading] = useState<boolean>(!todayStatus);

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
      void fetchCalendarEvents(calendarYear);
    }
  }, [showCalendarModal, calendarYear, fetchCalendarEvents]);

  const fetchStatus = useCallback(async () => {
    try {
      const data = await liburService.getStatusToday();
      if (data && data.success) {
        setStatusData(data);
        if (refreshTodayStatus) {
          void refreshTodayStatus();
        }

        if (role === "admin") {
          navigate("/portal-admin", { replace: true });
          return;
        }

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
    void fetchStatus();
  }, [fetchStatus]);

  useRealtimeSubscription(["libur", "presensi"], () => {
    void fetchStatus();
  });

  const holidayEvent = statusData?.holiday_event;
  const suratUrl = holidayEvent?.lampiran_surat || "";
  const namaFileSurat =
    holidayEvent?.nama_file_surat || "Surat_Edaran_Resmi.pdf";
  const isPdf = suratUrl.toLowerCase().includes(".pdf");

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
      ? `Hari Libur Akhir Pekan (${statusData?.nama_hari || "Sabtu/Minggu"})`
      : "Hari Libur Sekolah");

  const deskripsi =
    holidayEvent?.keterangan ||
    statusData?.message ||
    "Kegiatan belajar dan presensi harian SMKN 21 Jakarta hari ini libur.";

  const isRange =
    !!holidayEvent?.tanggal_selesai &&
    holidayEvent.tanggal_mulai !== holidayEvent.tanggal_selesai;

  const isSemesterBreak = holidayEvent?.kategori === "libur_semester";
  const isOfficialHoliday = Boolean(statusData?.is_holiday || holidayEvent);

  const badgeCls = isOfficialHoliday
    ? isSemesterBreak
      ? "bg-purple-50 text-purple-700 border-purple-200"
      : "bg-rose-50 text-rose-700 border-rose-200"
    : "bg-amber-50 text-amber-700 border-amber-200";

  const roleNote = isPiket
    ? "Meja layanan Guru Piket, verifikasi pengajuan izin harian, serta pencatatan presensi siswa ditutup sementara selama hari libur dan akan aktif otomatis pada hari sekolah berikutnya."
    : "Siswa tidak perlu melakukan scan wajah presensi kehadiran maupun mengajukan surat izin pada hari libur. Presensi dibuka kembali pada hari sekolah aktif pukul 05:00 WIB.";

  return (
    <div className="w-full max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5">
      {/* Kartu Utama Pengumuman Libur (Selaras Tema Soft-Blue SaaS SMKN 21) */}
      <section className="p-6 sm:p-8 lg:p-10">
        <div className="flex flex-col items-center text-center max-w-2xl mx-auto space-y-4">
          {/* Ilustrasi di Tengah */}
          <img
            src={holidayAbsensiImg}
            alt="Ilustrasi Hari Libur Sekolah"
            className="mx-auto h-62 sm:h-82 w-auto object-contain select-none pointer-events-none"
          />

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172554]">
              {judulLibur}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              {deskripsi}
            </p>
          </div>

          {/* Detail Periode & Keterangan Sesuai Peran (Siswa / Guru Piket) */}
          <div className="w-full rounded-[22px] bg-white border border-white/95 shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] p-5 text-left space-y-3 mt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-slate-100 text-xs sm:text-sm">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {isRange ? "Periode Libur" : "Tanggal"}
                </p>
                <p className="font-bold text-[#172554] mt-0.5">
                  {holidayEvent?.tanggal_mulai
                    ? isRange
                      ? `${formatTanggal(holidayEvent.tanggal_mulai)} – ${formatTanggal(holidayEvent.tanggal_selesai)}`
                      : formatTanggal(holidayEvent.tanggal_mulai)
                    : todayLabel}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Status Presensi
                </p>
                <p className="font-bold text-[#172554] mt-0.5">Diliburkan</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
              <Info className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
              <span>{roleNote}</span>
            </div>
          </div>

          {/* Tombol Aksi */}
          <div className="w-full sm:w-auto flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowCalendarModal(true)}
              className="press w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white text-xs sm:text-sm font-bold transition cursor-pointer shadow-[0_8px_20px_rgba(37,99,235,0.26)]"
            >
              <Calendar className="w-4 h-4" />
              <span>Lihat Kalender</span>
            </button>

            {suratUrl && (
              <a
                href={suratUrl}
                download
                className="press w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full border border-white/95 bg-white hover:bg-[#F3F7FF] text-[#172554] text-xs sm:text-sm font-bold shadow-[0_4px_14px_rgba(37,99,235,0.08)] transition"
              >
                <Download className="w-4 h-4 text-[#2563EB]" />
                <span>Unduh Surat Edaran</span>
              </a>
            )}
          </div>
        </div>
      </section>

      {/* Kartu Lampiran Surat Edaran Resmi */}
      {suratUrl ? (
        <section className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-100">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 border border-blue-200/70 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900">
                  Lampiran Surat Edaran Resmi
                </h2>
                <p className="text-xs text-slate-500 truncate">
                  {namaFileSurat}
                  {isPdf ? ` · ${pdfTotalPages} halaman` : ""}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={suratUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
                title="Buka di tab baru"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka</span>
              </a>
              <a
                href={suratUrl}
                download
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
                title="Unduh surat"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Unduh</span>
              </a>
              <button
                type="button"
                onClick={() => setIsPdfPreviewOpen((prev) => !prev)}
                aria-expanded={isPdfPreviewOpen}
                className={`inline-flex items-center justify-center w-8 h-8 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer ${
                  isPdf ? "hidden md:inline-flex" : ""
                }`}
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
              <div className="hidden md:block">
                <div className="flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-50 border-b border-slate-200/80 text-xs text-slate-600">
                  <button
                    type="button"
                    onClick={() => setPdfCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={pdfCurrentPage <= 1}
                    className="p-1.5 rounded-lg hover:bg-slate-200/70 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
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
                      const val = Number.parseInt(e.target.value, 10);
                      if (!Number.isNaN(val) && val >= 1 && val <= pdfTotalPages) {
                        setPdfCurrentPage(val);
                      }
                    }}
                    className="w-11 text-center bg-white border border-slate-200 rounded-lg py-0.5 font-semibold text-slate-900 focus:outline-hidden focus:border-blue-500"
                    aria-label="Nomor halaman"
                  />
                  <span className="px-1">dari {pdfTotalPages}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setPdfCurrentPage((p) => Math.min(pdfTotalPages, p + 1))
                    }
                    disabled={pdfCurrentPage >= pdfTotalPages}
                    className="p-1.5 rounded-lg hover:bg-slate-200/70 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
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
              <div className="bg-slate-50 p-4 flex justify-center">
                <img
                  src={suratUrl}
                  alt="Pratinjau surat edaran"
                  className="max-w-full max-h-[720px] rounded-xl object-contain border border-slate-200 bg-white"
                />
              </div>
            ))}
        </section>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/90 px-5 py-4 flex items-center gap-3 text-xs sm:text-sm text-slate-500">
          <FileText className="w-4 h-4 text-slate-400 shrink-0" />
          <span>
            Tidak ada lampiran surat edaran khusus untuk agenda ini. Ketentuan
            libur mengacu pada Kalender Pendidikan Dinas Pendidikan Provinsi DKI
            Jakarta.
          </span>
        </div>
      )}

      {/* Sheet Kalender Lengkap */}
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
                className="text-base font-bold text-slate-900 tracking-tight"
              >
                Kalender Akademik & Hari Libur
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Libur nasional, cuti bersama, libur semester, dan agenda khusus
                SMKN 21 Jakarta
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCalendarModal(false)}
              className="p-1.5 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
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
