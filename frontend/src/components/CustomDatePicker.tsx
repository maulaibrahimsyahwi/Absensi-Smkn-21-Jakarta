import React, { useState, useRef, useMemo, useId } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Calendar as CalendarIcon,
  X,
  RotateCcw,
} from "lucide-react";
import { useMediaQuery } from "../hooks/useMediaQuery";
import Sheet, { SheetHeader, SheetBody, SheetFooter } from "./ui/Sheet";
import FloatingPanel from "./ui/FloatingPanel";
import { todayWib } from "../utils/date";

export const NAMA_BULAN = [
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

export const NAMA_HARI_SINGKAT = [
  "Sen",
  "Sel",
  "Rab",
  "Kam",
  "Jum",
  "Sab",
  "Min",
];

export const NAMA_HARI_LENGKAP = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

/**
 * Format string "YYYY-MM-DD" menjadi tampilan tanggal bahasa Indonesia
 */
export function formatTanggalIndo(
  ymdStr?: string | null,
  includeDayName = true,
): string {
  if (!ymdStr) return "";
  try {
    const [year, month, day] = ymdStr.split("-").map(Number);
    if (!year || !month || !day) return ymdStr;
    const dateObj = new Date(year, month - 1, day);
    const hari = NAMA_HARI_LENGKAP[dateObj.getDay()];
    const bulan = NAMA_BULAN[month - 1];
    return includeDayName
      ? `${hari}, ${day} ${bulan} ${year}`
      : `${day} ${bulan} ${year}`;
  } catch {
    return ymdStr;
  }
}

export type AccentColor = "blue" | "rose" | "emerald" | "amber" | "slate";

export interface CustomDatePickerProps {
  value?: string;
  onChange: (dateYmd: string) => void;
  minDate?: string | null;
  maxDate?: string | null;
  placeholder?: string;
  disabled?: boolean;
  disableWeekends?: boolean;
  className?: string;
  align?: "left" | "right";
  size?: "sm" | "md" | "lg";
  showQuickPresets?: boolean;
  accentColor?: AccentColor;
}

export default function CustomDatePicker({
  value,
  onChange,
  minDate = null,
  maxDate = null,
  placeholder = "Pilih tanggal...",
  disabled = false,
  disableWeekends = false,
  className = "",
  align = "left",
  size = "md",
  showQuickPresets = true,
  accentColor = "blue",
}: CustomDatePickerProps) {
  // HP & Tablet (< 1024px) menggunakan Modal Sheet agar tidak terpotong viewport/keyboard
  const isTouchOrSmallScreen = useMediaQuery("(max-width: 1023px)");
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  const todayStr = todayWib();

  // Parse tanggal saat ini untuk inisialisasi view kalender
  const initialDate = useMemo(() => {
    if (value) {
      const [y, m, d] = value.split("-").map(Number);
      if (y && m && d) return new Date(y, m - 1, d);
    }
    return new Date();
  }, [value]);

  const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth()); // 0 - 11
  const [showMonthYearPicker, setShowMonthYearPicker] =
    useState<boolean>(false);

  const openDatePicker = () => {
    if (disabled) return;
    if (value) {
      const [y, m] = value.split("-").map(Number);
      if (y && m) {
        setViewYear(y);
        setViewMonth(m - 1);
      }
    }
    setIsOpen(true);
  };

  const close = () => {
    setIsOpen(false);
    setShowMonthYearPicker(false);
  };

  const formatYMD = (
    year: number,
    monthZeroIdx: number,
    day: number,
  ): string => {
    const mm = String(monthZeroIdx + 1).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    return `${year}-${mm}-${dd}`;
  };

  const isDateDisabled = (ymd: string): boolean => {
    if (minDate && ymd < minDate) return true;
    if (maxDate && ymd > maxDate) return true;
    if (disableWeekends) {
      const [y, m, d] = ymd.split("-").map(Number);
      const dayOfWeek = new Date(y, m - 1, d).getDay(); // 0: Min, 6: Sab
      if (dayOfWeek === 0 || dayOfWeek === 6) return true;
    }
    return false;
  };

  // Navigasi bulan
  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((prev) => prev - 1);
    } else {
      setViewMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((prev) => prev + 1);
    } else {
      setViewMonth((prev) => prev + 1);
    }
  };

  const handleSelectDate = (ymd: string) => {
    if (isDateDisabled(ymd)) return;
    onChange(ymd);
    close();
  };

  const handleQuickSelect = (daysOffset: number) => {
    const target = new Date();
    target.setDate(target.getDate() + daysOffset);
    const ymd = formatYMD(
      target.getFullYear(),
      target.getMonth(),
      target.getDate(),
    );
    if (!isDateDisabled(ymd)) {
      setViewYear(target.getFullYear());
      setViewMonth(target.getMonth());
      onChange(ymd);
      close();
    }
  };

  const handleClear = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    onChange("");
  };

  const availableYears = useMemo(() => {
    const currentY = new Date().getFullYear();
    const list: number[] = [];
    for (let i = currentY - 5; i <= currentY + 3; i++) {
      list.push(i);
    }
    return list;
  }, []);

  // Grid Hari
  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    let startDayOfWeek = firstDayOfMonth.getDay() - 1; // 0 = Senin, 6 = Minggu
    if (startDayOfWeek === -1) startDayOfWeek = 6;

    const daysInCurrentMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const days: Array<{
      day: number;
      ymd: string;
      isCurrentMonth: boolean;
      isPrevMonth: boolean;
      isNextMonth: boolean;
    }> = [];

    // Hari bulan sebelumnya
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const prevM = viewMonth === 0 ? 11 : viewMonth - 1;
      const prevY = viewMonth === 0 ? viewYear - 1 : viewYear;
      days.push({
        day: d,
        ymd: formatYMD(prevY, prevM, d),
        isCurrentMonth: false,
        isPrevMonth: true,
        isNextMonth: false,
      });
    }

    // Hari bulan ini
    for (let d = 1; d <= daysInCurrentMonth; d++) {
      days.push({
        day: d,
        ymd: formatYMD(viewYear, viewMonth, d),
        isCurrentMonth: true,
        isPrevMonth: false,
        isNextMonth: false,
      });
    }

    // Hari bulan berikutnya hingga kelipatan 7
    const remaining = (7 - (days.length % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      const nextM = viewMonth === 11 ? 0 : viewMonth + 1;
      const nextY = viewMonth === 11 ? viewYear + 1 : viewYear;
      days.push({
        day: d,
        ymd: formatYMD(nextY, nextM, d),
        isCurrentMonth: false,
        isPrevMonth: false,
        isNextMonth: true,
      });
    }

    return days;
  }, [viewYear, viewMonth]);

  // Styling sesuai accentColor
  const accentClasses = {
    blue: {
      selectedDay: "bg-blue-600 text-white font-bold shadow-xs",
      todayBorder: "border-blue-500 text-blue-700 font-bold bg-blue-50/50",
      activeRing: "border-blue-500 ring-2 ring-blue-500/20",
      iconColor: "text-blue-600",
      chipActive: "bg-blue-600 text-white border-blue-600 shadow-xs",
    },
    rose: {
      selectedDay: "bg-rose-600 text-white font-bold shadow-xs",
      todayBorder: "border-rose-500 text-rose-700 font-bold bg-rose-50/50",
      activeRing: "border-rose-500 ring-2 ring-rose-500/20",
      iconColor: "text-rose-600",
      chipActive: "bg-rose-600 text-white border-rose-600 shadow-xs",
    },
    emerald: {
      selectedDay: "bg-emerald-600 text-white font-bold shadow-xs",
      todayBorder:
        "border-emerald-500 text-emerald-700 font-bold bg-emerald-50/50",
      activeRing: "border-emerald-500 ring-2 ring-emerald-500/20",
      iconColor: "text-emerald-600",
      chipActive: "bg-emerald-600 text-white border-emerald-600 shadow-xs",
    },
    amber: {
      selectedDay: "bg-amber-600 text-white font-bold shadow-xs",
      todayBorder: "border-amber-500 text-amber-700 font-bold bg-amber-50/50",
      activeRing: "border-amber-500 ring-2 ring-amber-500/20",
      iconColor: "text-amber-600",
      chipActive: "bg-amber-600 text-white border-amber-600 shadow-xs",
    },
    slate: {
      selectedDay: "bg-slate-900 text-white font-bold shadow-xs",
      todayBorder: "border-slate-800 text-slate-900 font-bold bg-slate-100",
      activeRing: "border-slate-800 ring-2 ring-slate-800/10",
      iconColor: "text-slate-800",
      chipActive: "bg-slate-900 text-white border-slate-900 shadow-xs",
    },
  }[accentColor];

  const sizeClasses =
    {
      sm: "h-9 px-3 text-xs rounded-xl",
      md: "h-11 px-3.5 text-xs sm:text-sm font-semibold rounded-xl",
      lg: "h-12 px-4 text-sm font-semibold rounded-xl",
    }[size] ||
    "h-11 px-3.5 text-xs sm:text-sm font-semibold rounded-xl";

  const hasCustomWidth = /\b(?:[a-z0-9-]+:)?w-/.test(className);

  const calendarBody = (
    <div className="space-y-3.5">
      {/* Header Kalender: Bulan, Tahun & Navigasi */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
        <button
          type="button"
          onClick={() => setShowMonthYearPicker((prev) => !prev)}
          className="flex min-h-10 items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-bold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <span>
            {NAMA_BULAN[viewMonth]} {viewYear}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform ${
              showMonthYearPicker ? "rotate-180" : ""
            }`}
          />
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="grid h-10 w-10 place-items-center rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 active:scale-95 transition-all cursor-pointer"
            title="Bulan Sebelumnya"
            aria-label="Bulan Sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            className="grid h-10 w-10 place-items-center rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 active:scale-95 transition-all cursor-pointer"
            title="Bulan Berikutnya"
            aria-label="Bulan Berikutnya"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Quick Month & Year Picker Overlay */}
      {showMonthYearPicker ? (
        <div className="space-y-3 py-1 animate-in fade-in duration-150">
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
              Pilih Bulan
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {NAMA_BULAN.map((bulanName, idx) => {
                const isCurrent = viewMonth === idx;
                return (
                  <button
                    key={bulanName}
                    type="button"
                    onClick={() => {
                      setViewMonth(idx);
                      setShowMonthYearPicker(false);
                    }}
                    className={`min-h-11 py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer truncate ${
                      isCurrent
                        ? accentClasses.selectedDay
                        : "bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {bulanName}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
              Pilih Tahun
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {availableYears.map((yr) => {
                const isCurrent = viewYear === yr;
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => {
                      setViewYear(yr);
                      setShowMonthYearPicker(false);
                    }}
                    className={`min-h-11 py-2 px-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      isCurrent
                        ? accentClasses.selectedDay
                        : "bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Header Nama Hari */}
          <div className="grid grid-cols-7 gap-1 text-center font-bold text-[11px] text-slate-400 uppercase tracking-wider">
            {NAMA_HARI_SINGKAT.map((h, i) => (
              <div
                key={h}
                className={
                  i === 5 || i === 6 ? "text-rose-500 font-extrabold" : ""
                }
              >
                {h}
              </div>
            ))}
          </div>

          {/* Grid Hari Kalender (Touch targets 40px - 44px) */}
          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((item) => {
              const isSelected = item.ymd === value;
              const isToday = item.ymd === todayStr;
              const isDisabled = isDateDisabled(item.ymd);

              return (
                <button
                  key={item.ymd}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => handleSelectDate(item.ymd)}
                  aria-label={formatTanggalIndo(item.ymd)}
                  aria-pressed={isSelected}
                  aria-current={isToday ? "date" : undefined}
                  className={`press grid h-10 sm:h-10 place-items-center rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                    isSelected
                      ? accentClasses.selectedDay
                      : isToday
                        ? accentClasses.todayBorder
                        : !item.isCurrentMonth
                          ? "text-slate-300 hover:text-slate-600 hover:bg-slate-50"
                          : "text-slate-700 hover:bg-slate-100"
                  } ${isDisabled ? "text-slate-300 opacity-40 cursor-not-allowed hover:bg-transparent" : ""}`}
                >
                  <span>{item.day}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );

  return (
    <div
      className={`relative block ${hasCustomWidth ? "" : "w-full"} text-left ${className}`}
    >
      {/* Trigger Button Kalender (1 baris seragam dengan TimePicker & Dropdown) */}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && (isOpen ? close() : openDatePicker())}
        className={`w-full flex items-center justify-between gap-2 bg-white border text-left transition-all shadow-2xs focus:outline-none cursor-pointer ${sizeClasses} ${
          disabled
            ? "opacity-60 cursor-not-allowed bg-slate-100 border-slate-200"
            : isOpen
              ? `${accentClasses.activeRing} bg-white`
              : "border-slate-200 hover:border-slate-300 hover:bg-slate-50/50"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CalendarIcon
            className={`w-4 h-4 shrink-0 transition-colors ${
              disabled
                ? "text-slate-400"
                : isOpen
                  ? accentClasses.iconColor
                  : "text-slate-400"
            }`}
          />
          {value ? (
            <span className="truncate font-bold text-slate-900">
              {formatTanggalIndo(value, false)}
              <span className="ml-1.5 text-[11px] font-medium text-slate-400">
                ({formatTanggalIndo(value, true).split(",")[0].slice(0, 3)})
              </span>
            </span>
          ) : (
            <span className="truncate text-slate-400 font-normal">
              {placeholder}
            </span>
          )}
        </div>

        <ChevronDown
          className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${
            isOpen ? "rotate-180 text-slate-700" : ""
          }`}
        />
      </button>

      {/* Render HP & Tablet: Modal Sheet yang tidak terpotong tepi layar */}
      {isTouchOrSmallScreen ? (
        <Sheet isOpen={isOpen} onClose={close} size="sm" labelledBy={titleId}>
          <SheetHeader id={titleId} title="Pilih Tanggal" onClose={close} />
          <SheetBody className="p-4 sm:p-5">{calendarBody}</SheetBody>
          <SheetFooter className="p-3 border-t border-slate-100">
            <button
              type="button"
              onClick={close}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-2xs transition-colors cursor-pointer"
            >
              Terapkan Tanggal
            </button>
          </SheetFooter>
        </Sheet>
      ) : (
        /* Render Desktop Lebar (>= 1024px): FloatingPanel menempel langsung ke tombol */
        <FloatingPanel
          anchorRef={triggerRef}
          open={isOpen}
          onClose={close}
          width={340}
          maxHeight={480}
          align={align}
        >
          <div className="p-4">{calendarBody}</div>
        </FloatingPanel>
      )}
    </div>
  );
}
