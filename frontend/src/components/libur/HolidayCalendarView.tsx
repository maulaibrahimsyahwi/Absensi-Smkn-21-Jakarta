import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Search,
  FileText,
  Edit2,
  Trash2,
  Lock,
  Download,
  X,
  Plus,
} from "lucide-react";
import { HolidayEvent } from "../../types/libur";
import Sheet from "../ui/Sheet";
import CustomDropdown from "../CustomDropdown";

export interface HolidayCalendarViewProps {
  events: HolidayEvent[];
  selectedYear: string;
  onSelectYear: (year: string) => void;
  selectedMonth?: number;
  onSelectMonth?: (month: number) => void;
  isAdmin?: boolean;
  onAddNewHoliday?: (prefilledDate?: string) => void;
  onEditEvent?: (event: HolidayEvent) => void;
  onDeleteEvent?: (event: HolidayEvent) => void;
  onPreviewSurat?: (event: HolidayEvent) => void;
}

const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const MONTH_SHORT_ID = MONTH_NAMES_ID.map((m) => m.slice(0, 3));

const WEEKDAY_NAMES_ID = [
  { short: "Sen", full: "Senin" },
  { short: "Sel", full: "Selasa" },
  { short: "Rab", full: "Rabu" },
  { short: "Kam", full: "Kamis" },
  { short: "Jum", full: "Jumat" },
  { short: "Sab", full: "Sabtu", isWeekend: true },
  { short: "Min", full: "Minggu", isWeekend: true },
];

/** Satu-satunya pembeda antar kategori: titik warna + label. */
interface CategoryTheme {
  label: string;
  dot: string;
}

const KATEGORI_CONFIG: Record<string, CategoryTheme> = {
  libur_nasional: { label: "Libur Nasional", dot: "bg-rose-500" },
  cuti_bersama: { label: "Cuti Bersama", dot: "bg-amber-500" },
  libur_semester: { label: "Libur Semester", dot: "bg-violet-500" },
  khusus: { label: "Libur Khusus", dot: "bg-emerald-500" },
  masuk_khusus: { label: "Masuk Khusus", dot: "bg-blue-500" },
};

const FALLBACK_THEME: CategoryTheme = {
  label: "Agenda Sekolah",
  dot: "bg-slate-400",
};

const STATUS_DOT: Record<string, string> = {
  libur: "bg-rose-500",
  masuk_khusus: "bg-blue-500",
  weekend: "bg-slate-400",
  normal: "bg-emerald-500",
};

const getCategoryTheme = (
  kategori?: string,
  tipeHari?: string,
): CategoryTheme => {
  if (tipeHari === "masuk_khusus") return KATEGORI_CONFIG.masuk_khusus;
  if (kategori && KATEGORI_CONFIG[kategori]) return KATEGORI_CONFIG[kategori];
  return FALLBACK_THEME;
};

const formatDateYMD = (year: number, month: number, day: number): string => {
  const m = String(month + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
};

const parseDateYMD = (ymdStr: string) => {
  if (!ymdStr) return null;
  const parts = ymdStr.split("-");
  if (parts.length !== 3) return null;
  return {
    year: Number.parseInt(parts[0], 10),
    month: Number.parseInt(parts[1], 10) - 1,
    day: Number.parseInt(parts[2], 10),
  };
};

const formatShort = (ymd?: string): string => {
  if (!ymd) return "";
  const p = parseDateYMD(ymd);
  if (!p) return ymd;
  return `${p.day} ${MONTH_SHORT_ID[p.month]} ${p.year}`;
};

/** "17–19 Okt 2026" bila satu bulan, selain itu "30 Des 2026 – 2 Jan 2027". */
const formatRange = (start?: string, end?: string): string => {
  if (!start) return "";
  if (!end || end === start) return formatShort(start);
  const a = parseDateYMD(start);
  const b = parseDateYMD(end);
  if (!a || !b) return `${start} – ${end}`;
  if (a.year === b.year && a.month === b.month) {
    return `${a.day}–${b.day} ${MONTH_SHORT_ID[a.month]} ${a.year}`;
  }
  return `${formatShort(start)} – ${formatShort(end)}`;
};

const iconBtn =
  "p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer";
const textLink =
  "inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline transition-colors cursor-pointer";
const selectCls =
  "h-9 px-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-hidden cursor-pointer";

/* ------------------------------------------------------------------ */
/* Satu agenda (dipakai di mode daftar dan di detail tanggal)          */
/* ------------------------------------------------------------------ */
interface EventItemProps {
  ev: HolidayEvent;
  isAdmin: boolean;
  clamp?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  onPreview?: () => void;
}

function EventItem({
  ev,
  isAdmin,
  clamp,
  onEdit,
  onDelete,
  onPreview,
}: EventItemProps): React.JSX.Element {
  const theme = getCategoryTheme(ev.kategori, ev.tipe_hari);
  const isBuiltin = Boolean(ev.is_builtin);
  const isMasukKhusus = ev.tipe_hari === "masuk_khusus";
  const label = isBuiltin
    ? "Libur Nasional (SKB)"
    : isMasukKhusus
      ? "Masuk Khusus"
      : theme.label;

  return (
    <div className="flex items-start gap-3">
      <span
        className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${theme.dot}`}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h4 className="text-sm font-medium text-slate-900 leading-snug break-words">
            {ev.nama}
          </h4>

          {isAdmin && (
            <div className="flex items-center shrink-0 -mt-1 -mr-1.5">
              {onEdit && (
                <button
                  type="button"
                  onClick={onEdit}
                  className={iconBtn}
                  title="Edit agenda"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              )}
              {isBuiltin ? (
                <span
                  className="p-1.5 text-slate-300 inline-flex items-center cursor-not-allowed"
                  title="Libur nasional otomatis dari SKB"
                >
                  <Lock className="w-3.5 h-3.5" />
                </span>
              ) : (
                onDelete && (
                  <button
                    type="button"
                    onClick={onDelete}
                    className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    title="Hapus agenda"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )
              )}
            </div>
          )}
        </div>

        <p className="mt-0.5 text-xs text-slate-500">
          {formatRange(ev.tanggal_mulai || ev.tanggal, ev.tanggal_selesai)}
          {" · "}
          {label}
          {" · "}
          {isMasukKhusus ? "Presensi dibuka" : "Presensi ditutup"}
        </p>

        {ev.keterangan && (
          <p
            className={`mt-2 text-xs text-slate-600 leading-relaxed ${
              clamp ? "line-clamp-2" : ""
            }`}
          >
            {ev.keterangan}
          </p>
        )}

        {ev.lampiran_surat && (
          <div className="mt-2.5 flex items-center gap-4">
            {onPreview ? (
              <button type="button" onClick={onPreview} className={textLink}>
                <FileText className="w-3.5 h-3.5" />
                Surat edaran
              </button>
            ) : (
              <a
                href={ev.lampiran_surat}
                target="_blank"
                rel="noopener noreferrer"
                className={textLink}
              >
                <FileText className="w-3.5 h-3.5" />
                Surat edaran
              </a>
            )}
            <a href={ev.lampiran_surat} download className={textLink}>
              <Download className="w-3.5 h-3.5" />
              Unduh
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

export function HolidayCalendarView({
  events = [],
  selectedYear,
  onSelectYear,
  selectedMonth,
  onSelectMonth,
  isAdmin = true,
  onAddNewHoliday,
  onEditEvent,
  onDeleteEvent,
  onPreviewSurat,
}: HolidayCalendarViewProps): React.JSX.Element {
  const today = useMemo(() => new Date(), []);
  const todayYMD = useMemo(
    () => formatDateYMD(today.getFullYear(), today.getMonth(), today.getDate()),
    [today],
  );

  // Month navigation: controlled if parent passes selectedMonth, else internal
  const [internalMonth, setInternalMonth] = useState<number>(today.getMonth());
  const currentMonth =
    typeof selectedMonth === "number" ? selectedMonth : internalMonth;

  const setCurrentMonth = (val: number | ((prev: number) => number)) => {
    const nextMonth = typeof val === "function" ? val(currentMonth) : val;
    if (onSelectMonth) onSelectMonth(nextMonth);
    setInternalMonth(nextMonth);
  };

  // Year navigation
  const parsedPropYear = Number.parseInt(selectedYear, 10) || today.getFullYear();
  const [currentYear, setCurrentYear] = useState<number>(parsedPropYear);

  useEffect(() => {
    const y = Number.parseInt(selectedYear, 10);
    if (!Number.isNaN(y) && y !== currentYear) {
      setCurrentYear(y);
    }
  }, [selectedYear]);

  // Mode: "calendar" vs "list"
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");

  // Detail per tanggal
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(null);

  // Filter & search untuk mode daftar
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      const prevY = currentYear - 1;
      setCurrentMonth(11);
      setCurrentYear(prevY);
      onSelectYear(String(prevY));
    } else {
      setCurrentMonth(currentMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      const nextY = currentYear + 1;
      setCurrentMonth(0);
      setCurrentYear(nextY);
      onSelectYear(String(nextY));
    } else {
      setCurrentMonth(currentMonth + 1);
    }
  };

  const handleTodayClick = () => {
    const now = new Date();
    setCurrentMonth(now.getMonth());
    if (now.getFullYear() !== currentYear) {
      setCurrentYear(now.getFullYear());
      onSelectYear(String(now.getFullYear()));
    }
    setSelectedDateStr(todayYMD);
  };

  const handleMonthChange = (mIndex: number) => {
    setCurrentMonth(mIndex);
  };

  const handleYearChange = (yVal: number) => {
    setCurrentYear(yVal);
    onSelectYear(String(yVal));
  };

  // Swipe untuk ganti bulan di perangkat sentuh
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const diffX = e.changedTouches[0].clientX - touchStartX.current;
    const diffY = e.changedTouches[0].clientY - touchStartY.current;

    if (Math.abs(diffX) > 50 && Math.abs(diffX) > Math.abs(diffY)) {
      if (diffX > 0) {
        handlePrevMonth();
      } else {
        handleNextMonth();
      }
    }
    touchStartX.current = null;
    touchStartY.current = null;
  };

  // Sel kalender (Senin s/d Minggu)
  const gridCells = useMemo(() => {
    const firstDayDate = new Date(currentYear, currentMonth, 1);
    const startOffset = (firstDayDate.getDay() + 6) % 7;

    const daysInCurrentMonth = new Date(
      currentYear,
      currentMonth + 1,
      0,
    ).getDate();
    const daysInPrevMonth = new Date(currentYear, currentMonth, 0).getDate();

    const cells: Array<{
      dateStr: string;
      dayNum: number;
      month: number;
      year: number;
      isCurrentMonth: boolean;
      isWeekend: boolean;
      isToday: boolean;
    }> = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const prevM = currentMonth === 0 ? 11 : currentMonth - 1;
      const prevY = currentMonth === 0 ? currentYear - 1 : currentYear;
      const dStr = formatDateYMD(prevY, prevM, d);
      const dayOfWeek = (new Date(prevY, prevM, d).getDay() + 6) % 7;
      cells.push({
        dateStr: dStr,
        dayNum: d,
        month: prevM,
        year: prevY,
        isCurrentMonth: false,
        isWeekend: dayOfWeek >= 5,
        isToday: dStr === todayYMD,
      });
    }

    for (let d = 1; d <= daysInCurrentMonth; d++) {
      const dStr = formatDateYMD(currentYear, currentMonth, d);
      const dayOfWeek =
        (new Date(currentYear, currentMonth, d).getDay() + 6) % 7;
      cells.push({
        dateStr: dStr,
        dayNum: d,
        month: currentMonth,
        year: currentYear,
        isCurrentMonth: true,
        isWeekend: dayOfWeek >= 5,
        isToday: dStr === todayYMD,
      });
    }

    let remaining = (7 - (cells.length % 7)) % 7;
    if (cells.length + remaining < 35) {
      remaining += 7;
    }

    for (let d = 1; d <= remaining; d++) {
      const nextM = currentMonth === 11 ? 0 : currentMonth + 1;
      const nextY = currentMonth === 11 ? currentYear + 1 : currentYear;
      const dStr = formatDateYMD(nextY, nextM, d);
      const dayOfWeek = (new Date(nextY, nextM, d).getDay() + 6) % 7;
      cells.push({
        dateStr: dStr,
        dayNum: d,
        month: nextM,
        year: nextY,
        isCurrentMonth: false,
        isWeekend: dayOfWeek >= 5,
        isToday: dStr === todayYMD,
      });
    }

    return cells;
  }, [currentYear, currentMonth, todayYMD]);

  // Pemetaan cepat: tanggal -> daftar agenda
  const eventsByDate = useMemo(() => {
    const map = new Map<string, HolidayEvent[]>();

    events.forEach((ev) => {
      const start = (ev.tanggal_mulai || ev.tanggal || "").trim();
      const end = (
        ev.tanggal_selesai ||
        ev.tanggal_mulai ||
        ev.tanggal ||
        ""
      ).trim();
      if (!start) return;

      const pStart = parseDateYMD(start);
      const pEnd = parseDateYMD(end);

      if (!pStart || !pEnd) {
        const list = map.get(start) || [];
        list.push(ev);
        map.set(start, list);
        return;
      }

      const cur = new Date(pStart.year, pStart.month, pStart.day);
      const limit = new Date(pEnd.year, pEnd.month, pEnd.day);

      let count = 0;
      while (cur <= limit && count < 90) {
        const ymd = formatDateYMD(
          cur.getFullYear(),
          cur.getMonth(),
          cur.getDate(),
        );
        const list = map.get(ymd) || [];
        if (
          !list.some(
            (existing) => existing.id === ev.id && existing.nama === ev.nama,
          )
        ) {
          list.push(ev);
        }
        map.set(ymd, list);
        cur.setDate(cur.getDate() + 1);
        count++;
      }
    });

    return map;
  }, [events]);

  const handleCellClick = (cell: (typeof gridCells)[0]) => {
    if (!cell.isCurrentMonth) {
      setCurrentMonth(cell.month);
      if (cell.year !== currentYear) {
        setCurrentYear(cell.year);
        onSelectYear(String(cell.year));
      }
    }
    setSelectedDateStr(cell.dateStr);
  };

  const selectedDateEvents = useMemo(() => {
    if (!selectedDateStr) return [];
    return eventsByDate.get(selectedDateStr) || [];
  }, [selectedDateStr, eventsByDate]);

  const selectedDateInfo = useMemo(() => {
    if (!selectedDateStr) return null;
    const p = parseDateYMD(selectedDateStr);
    if (!p) return null;
    const dObj = new Date(p.year, p.month, p.day);
    const dayOfWeek = (dObj.getDay() + 6) % 7;
    const isWeekend = dayOfWeek >= 5;
    const weekdayName = WEEKDAY_NAMES_ID[dayOfWeek].full;
    const monthName = MONTH_NAMES_ID[p.month];
    const fullDateText = `${weekdayName}, ${p.day} ${monthName} ${p.year}`;

    const hasMasukKhusus = selectedDateEvents.some(
      (e) => e.tipe_hari === "masuk_khusus",
    );
    const hasLibur = selectedDateEvents.some(
      (e) => e.tipe_hari !== "masuk_khusus",
    );

    let statusText = "Hari sekolah aktif";
    let statusDesc = "Kegiatan belajar mengajar dan presensi berjalan normal.";
    let statusType: "normal" | "libur" | "masuk_khusus" | "weekend" = "normal";

    if (hasMasukKhusus) {
      statusText = "Wajib masuk khusus";
      statusDesc = "Presensi dibuka khusus (agenda resmi sekolah).";
      statusType = "masuk_khusus";
    } else if (hasLibur) {
      statusText = "Sekolah diliburkan";
      statusDesc = "Presensi ditutup untuk seluruh siswa.";
      statusType = "libur";
    } else if (isWeekend) {
      statusText = `Libur akhir pekan (${weekdayName})`;
      statusDesc = "Hari libur rutin akhir pekan.";
      statusType = "weekend";
    }

    return {
      fullDateText,
      statusText,
      statusDesc,
      statusType,
    };
  }, [selectedDateStr, selectedDateEvents]);

  // Filter daftar
  const filteredEventsForList = useMemo(() => {
    return events.filter((ev) => {
      const q = searchQuery.toLowerCase();
      const matchQuery =
        !q ||
        ev.nama?.toLowerCase().includes(q) ||
        ev.keterangan?.toLowerCase().includes(q) ||
        ev.kategori?.toLowerCase().includes(q) ||
        ev.tanggal_mulai?.includes(q) ||
        ev.tanggal_selesai?.includes(q);

      const matchCat =
        categoryFilter === "all" ||
        ev.kategori === categoryFilter ||
        (categoryFilter === "masuk_khusus" && ev.tipe_hari === "masuk_khusus");

      return matchQuery && matchCat;
    });
  }, [events, searchQuery, categoryFilter]);

  // Jumlah agenda per bulan di tahun aktif
  const monthEventCounts = useMemo(() => {
    const counts: number[] = Array(12).fill(0);
    const countedKeysByMonth = Array.from(
      { length: 12 },
      () => new Set<string>(),
    );

    events.forEach((ev) => {
      const start = (ev.tanggal_mulai || ev.tanggal || "").trim();
      const end = (
        ev.tanggal_selesai ||
        ev.tanggal_mulai ||
        ev.tanggal ||
        ""
      ).trim();
      if (!start) return;

      const pStart = parseDateYMD(start);
      const pEnd = parseDateYMD(end);
      if (!pStart || !pEnd) return;

      const cur = new Date(pStart.year, pStart.month, pStart.day);
      const limit = new Date(pEnd.year, pEnd.month, pEnd.day);

      let count = 0;
      while (cur <= limit && count < 90) {
        if (cur.getFullYear() === currentYear) {
          const m = cur.getMonth();
          const key = String(ev.id || ev.nama);
          if (!countedKeysByMonth[m].has(key)) {
            countedKeysByMonth[m].add(key);
            counts[m]++;
          }
        }
        cur.setDate(cur.getDate() + 1);
        count++;
      }
    });

    return counts;
  }, [events, currentYear]);

  // Ringkasan bulan terpilih
  const monthStats = useMemo(() => {
    let liburNasional = 0;
    let cutiBersama = 0;
    let liburSemester = 0;
    let masukKhusus = 0;

    const visitedEventIds = new Set<string | number>();

    gridCells
      .filter((c) => c.isCurrentMonth)
      .forEach((c) => {
        const evs = eventsByDate.get(c.dateStr) || [];
        evs.forEach((e) => {
          const key = e.id || e.nama;
          if (key && !visitedEventIds.has(key)) {
            visitedEventIds.add(key);
            if (e.tipe_hari === "masuk_khusus") masukKhusus++;
            else if (e.kategori === "libur_nasional") liburNasional++;
            else if (e.kategori === "cuti_bersama") cutiBersama++;
            else if (e.kategori === "libur_semester") liburSemester++;
          }
        });
      });

    return { liburNasional, cutiBersama, liburSemester, masukKhusus };
  }, [gridCells, eventsByDate]);

  const summaryItems = [
    {
      key: "nasional",
      count: monthStats.liburNasional,
      label: "libur nasional",
      dot: KATEGORI_CONFIG.libur_nasional.dot,
    },
    {
      key: "cuti",
      count: monthStats.cutiBersama,
      label: "cuti bersama",
      dot: KATEGORI_CONFIG.cuti_bersama.dot,
    },
    {
      key: "semester",
      count: monthStats.liburSemester,
      label: "libur semester",
      dot: KATEGORI_CONFIG.libur_semester.dot,
    },
    {
      key: "masuk",
      count: monthStats.masukKhusus,
      label: "masuk khusus",
      dot: KATEGORI_CONFIG.masuk_khusus.dot,
    },
  ].filter((item) => item.count > 0);

  const monthDropdownOptions = useMemo(() => {
    return MONTH_NAMES_ID.map((name, idx) => {
      const count = monthEventCounts[idx] || 0;
      return {
        value: idx,
        label: count > 0 ? `${name} (${count})` : name,
      };
    });
  }, [monthEventCounts]);

  const yearDropdownOptions = useMemo(() => {
    return [-1, 0, 1, 2].map((offset) => {
      const y = today.getFullYear() + offset;
      return {
        value: y,
        label: String(y),
      };
    });
  }, [today]);

  const categoryDropdownOptions = useMemo(
    () => [
      { value: "all", label: "Semua kategori" },
      { value: "libur_nasional", label: "Libur Nasional (SKB)" },
      { value: "cuti_bersama", label: "Cuti Bersama" },
      { value: "libur_semester", label: "Libur Semester" },
      { value: "khusus", label: "Khusus Sekolah" },
      { value: "masuk_khusus", label: "Wajib Masuk Khusus" },
    ],
    []
  );

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center">
            <button
              type="button"
              onClick={handlePrevMonth}
              className={iconBtn}
              title="Bulan sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              className={iconBtn}
              title="Bulan berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="w-36 sm:w-44">
            <CustomDropdown
              value={currentMonth}
              onChange={(val) => handleMonthChange(Number(val))}
              options={monthDropdownOptions}
              size="sm"
            />
          </div>

          <div className="w-24 sm:w-28">
            <CustomDropdown
              value={currentYear}
              onChange={(val) => handleYearChange(Number(val))}
              options={yearDropdownOptions}
              size="sm"
            />
          </div>

          <button
            type="button"
            onClick={handleTodayClick}
            className="h-8 px-3 rounded-xl text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors cursor-pointer"
            title="Kembali ke hari ini"
          >
            Hari ini
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Tampilan"
          className="inline-flex self-start sm:self-auto rounded-xl bg-slate-100 p-0.5 text-xs font-semibold"
        >
          {(
            [
              { id: "calendar", label: "Kalender" },
              { id: "list", label: "Daftar" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={viewMode === tab.id}
              onClick={() => setViewMode(tab.id)}
              className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                viewMode === tab.id
                  ? "bg-white text-blue-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ringkasan bulan */}
      <p className="flex items-center gap-x-4 gap-y-1 flex-wrap text-xs text-slate-500">
        <span className="font-medium text-slate-900">
          {MONTH_NAMES_ID[currentMonth]} {currentYear}
        </span>
        {summaryItems.length > 0 ? (
          summaryItems.map((item) => (
            <span key={item.key} className="inline-flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${item.dot}`}
                aria-hidden
              />
              {item.count} {item.label}
            </span>
          ))
        ) : (
          <span>Tidak ada agenda khusus</span>
        )}
      </p>

      {viewMode === "calendar" ? (
        /* KALENDER */
        <div
          className="border border-slate-200 rounded-2xl overflow-hidden select-none touch-pan-y shadow-2xs"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div className="grid grid-cols-7 border-b border-slate-200 text-center text-xs text-slate-500">
            {WEEKDAY_NAMES_ID.map((wd) => (
              <div key={wd.short} className="py-2">
                <span className="hidden sm:inline">{wd.full}</span>
                <span className="sm:hidden">{wd.short}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 bg-slate-200 gap-px">
            {gridCells.map((cell) => {
              const cellEvents = eventsByDate.get(cell.dateStr) || [];
              const hasEvents = cellEvents.length > 0;
              const isSelected = selectedDateStr === cell.dateStr;

              const cellLabel = `${cell.dayNum} ${MONTH_NAMES_ID[cell.month]} ${cell.year}${
                hasEvents
                  ? `, ${cellEvents.length} agenda: ${cellEvents.map((e) => e.nama).join(", ")}`
                  : ""
              }`;

              return (
                <button
                  type="button"
                  key={cell.dateStr}
                  onClick={() => handleCellClick(cell)}
                  aria-label={cellLabel}
                  className={`w-full text-left min-h-[60px] sm:min-h-[104px] p-1 sm:p-1.5 flex flex-col transition-colors cursor-pointer outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset ${
                    cell.isCurrentMonth
                      ? "bg-white hover:bg-slate-50"
                      : "bg-slate-50 hover:bg-slate-100"
                  } ${isSelected ? "ring-2 ring-inset ring-blue-600 bg-blue-50/30 z-10" : ""}`}
                >
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs tabular-nums ${
                      cell.isToday
                        ? "bg-blue-600 text-white font-bold shadow-2xs"
                        : cell.isCurrentMonth
                          ? cell.isWeekend
                            ? "text-slate-400"
                            : "text-slate-800"
                          : "text-slate-300"
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  {/* Mobile: titik */}
                  <div className="sm:hidden mt-1 pl-1 flex items-center gap-0.5 flex-wrap">
                    {cellEvents.slice(0, 3).map((ev, evIdx) => (
                      <span
                        key={`${ev.id || ev.nama}-${evIdx}`}
                        className={`w-1.5 h-1.5 rounded-full ${
                          getCategoryTheme(ev.kategori, ev.tipe_hari).dot
                        }`}
                      />
                    ))}
                    {cellEvents.length > 3 && (
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                    )}
                  </div>

                  {/* Tablet & desktop: judul agenda */}
                  <div className="hidden sm:block mt-1 space-y-0.5 overflow-hidden">
                    {cellEvents.slice(0, 2).map((ev, evIdx) => (
                      <div
                        key={`${ev.id || ev.nama}-${evIdx}`}
                        className="flex items-center gap-1.5 text-[11px] text-slate-700"
                        title={ev.nama}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            getCategoryTheme(ev.kategori, ev.tipe_hari).dot
                          }`}
                        />
                        <span className="truncate">{ev.nama}</span>
                      </div>
                    ))}
                    {cellEvents.length > 2 && (
                      <div className="text-[11px] text-slate-400 pl-3">
                        +{cellEvents.length - 2} lainnya
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* DAFTAR */
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama libur atau keterangan"
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50/70 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:outline-hidden transition-all"
              />
            </div>
            <div className="w-full sm:w-60">
              <CustomDropdown
                value={categoryFilter}
                onChange={(val) => setCategoryFilter(String(val))}
                options={categoryDropdownOptions}
                size="sm"
                placeholder="Pilih kategori..."
              />
            </div>
          </div>

          {filteredEventsForList.length === 0 ? (
            <div className="py-12 text-center border-t border-b border-slate-200">
              <p className="text-sm font-medium text-slate-900">
                Tidak ada agenda yang cocok
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Ubah kata kunci atau pilih kategori lain.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 border-t border-b border-slate-200">
              {filteredEventsForList.map((item) => (
                <li key={item.id || item.nama} className="py-4">
                  <EventItem
                    ev={item}
                    isAdmin={isAdmin}
                    clamp
                    onEdit={onEditEvent ? () => onEditEvent(item) : undefined}
                    onDelete={
                      onDeleteEvent ? () => onDeleteEvent(item) : undefined
                    }
                    onPreview={
                      onPreviewSurat ? () => onPreviewSurat(item) : undefined
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Detail tanggal */}
      <Sheet
        isOpen={Boolean(selectedDateStr && selectedDateInfo)}
        onClose={() => setSelectedDateStr(null)}
        labelledBy="date-detail-title"
        size="md"
      >
        {selectedDateInfo && (
          <div className="flex flex-col h-full overflow-hidden bg-white">
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3
                  id="date-detail-title"
                  className="text-base font-semibold text-slate-900"
                >
                  {selectedDateInfo.fullDateText}
                </h3>
                <p className="mt-1.5 flex items-center gap-2 text-sm font-medium text-slate-900">
                  <span
                    className={`w-2 h-2 rounded-full ${STATUS_DOT[selectedDateInfo.statusType]}`}
                    aria-hidden
                  />
                  {selectedDateInfo.statusText}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 pl-4">
                  {selectedDateInfo.statusDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDateStr(null)}
                className={`${iconBtn} shrink-0`}
                title="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5">
              {selectedDateEvents.length > 0 ? (
                <ul className="divide-y divide-slate-200">
                  {selectedDateEvents.map((ev, evIdx) => (
                    <li key={ev.id || `${ev.nama}-${evIdx}`} className="py-4">
                      <EventItem
                        ev={ev}
                        isAdmin={isAdmin}
                        onEdit={
                          onEditEvent
                            ? () => {
                                setSelectedDateStr(null);
                                onEditEvent(ev);
                              }
                            : undefined
                        }
                        onDelete={
                          onDeleteEvent
                            ? () => {
                                setSelectedDateStr(null);
                                onDeleteEvent(ev);
                              }
                            : undefined
                        }
                        onPreview={
                          onPreviewSurat ? () => onPreviewSurat(ev) : undefined
                        }
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="py-12 text-center">
                  <p className="text-sm font-medium text-slate-900">
                    Tidak ada agenda terjadwal
                  </p>
                  <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto leading-relaxed">
                    Hari sekolah biasa atau akhir pekan tanpa penetapan libur
                    khusus.
                  </p>
                  {isAdmin && onAddNewHoliday && (
                    <button
                      type="button"
                      onClick={() => {
                        const dateToSet = selectedDateStr || undefined;
                        setSelectedDateStr(null);
                        onAddNewHoliday(dateToSet);
                      }}
                      className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-2xs transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Buat agenda di tanggal ini
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
              {isAdmin && onAddNewHoliday && selectedDateEvents.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    const dateToSet = selectedDateStr || undefined;
                    setSelectedDateStr(null);
                    onAddNewHoliday(dateToSet);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-semibold text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Tambah agenda lain
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setSelectedDateStr(null)}
                className="px-4 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 shadow-2xs transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}

export default HolidayCalendarView;
