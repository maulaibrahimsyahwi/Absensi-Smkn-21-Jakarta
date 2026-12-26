import React, {
  useState,
  useRef,
  useEffect,
  useId,
  useMemo,
  useCallback,
} from "react";
import { Clock, ChevronDown, Check, X } from "lucide-react";
import { useMediaQuery } from "../hooks/useMediaQuery";
import Sheet, { SheetHeader, SheetBody, SheetFooter } from "./ui/Sheet";
import FloatingPanel from "./ui/FloatingPanel";
import Button from "./ui/Button";

export interface TimePreset {
  label: string;
  time: string;
}

export type TimeAccentColor = "blue" | "rose" | "emerald" | "amber" | "slate";

export interface CustomTimePickerProps {
  value?: string; // Format "HH:mm" misal "06:30"
  onChange?: (timeStr: string) => void;
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  disabled?: boolean;
  min?: string;
  max?: string;
  presets?: TimePreset[];
  size?: "sm" | "md" | "lg";
  align?: "left" | "right";
  id?: string;
  accentColor?: TimeAccentColor;
}

const DEFAULT_PRESETS: TimePreset[] = [
  { label: "Masuk", time: "06:45" },
  { label: "KBM", time: "07:00" },
  { label: "Istirahat", time: "12:00" },
  { label: "Pulang", time: "15:00" },
];

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0"),
);

export default function CustomTimePicker({
  value = "",
  onChange,
  placeholder = "Pilih jam...",
  className = "",
  buttonClassName = "",
  disabled = false,
  min = "00:00",
  max = "23:59",
  presets = DEFAULT_PRESETS,
  size = "md",
  align = "left",
  id,
  accentColor = "blue",
}: CustomTimePickerProps): React.JSX.Element {
  // Gunakan Sheet di HP & Tablet agar mudah di-scroll dan disentuh
  const isTouchOrSmallScreen = useMediaQuery("(max-width: 1023px)");
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const hoursColRef = useRef<HTMLDivElement>(null);
  const minutesColRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  // Parsing value "HH:mm"
  const [selectedHour, selectedMinute] = useMemo(() => {
    if (!value || !value.includes(":")) return ["07", "00"];
    const [h, m] = value.split(":");
    return [h.padStart(2, "0"), (m || "00").padStart(2, "0")];
  }, [value]);

  const isValidTime = Boolean(value && value.includes(":"));

  const error =
    value && (value < min || value > max)
      ? `Jam harus antara ${min} dan ${max} WIB.`
      : "";

  // Auto scroll kolom jam dan menit ke elemen yang aktif saat dropdown terbuka
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      if (hoursColRef.current) {
        const activeHourEl = hoursColRef.current.querySelector(
          `[data-hour="${selectedHour}"]`,
        ) as HTMLElement | null;
        if (activeHourEl) {
          hoursColRef.current.scrollTop =
            activeHourEl.offsetTop - hoursColRef.current.offsetTop - 50;
        }
      }
      if (minutesColRef.current) {
        const activeMinEl = minutesColRef.current.querySelector(
          `[data-minute="${selectedMinute}"]`,
        ) as HTMLElement | null;
        if (activeMinEl) {
          minutesColRef.current.scrollTop =
            activeMinEl.offsetTop - minutesColRef.current.offsetTop - 50;
        }
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [isOpen, selectedHour, selectedMinute]);

  const setTime = useCallback(
    (h: string, m: string) => {
      const formatted = `${h}:${m}`;
      onChange?.(formatted);
    },
    [onChange],
  );

  const handleHourSelect = (h: string) => {
    setTime(h, selectedMinute);
  };

  const handleMinuteSelect = (m: string) => {
    setTime(selectedHour, m);
  };

  const handleNow = () => {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, "0");
    const m = String(now.getMinutes()).padStart(2, "0");
    setTime(h, m);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange?.("");
  };

  const accentStyles = {
    blue: {
      activeRing: "border-blue-500 ring-2 ring-blue-500/20",
      activeItem: "bg-blue-600 text-white font-bold shadow-xs",
      activeText: "text-blue-600",
      activePill: "bg-blue-600 text-white border-blue-600 shadow-xs",
      nowButton: "text-blue-700 bg-blue-50 hover:bg-blue-100 border-blue-200",
    },
    rose: {
      activeRing: "border-rose-500 ring-2 ring-rose-500/20",
      activeItem: "bg-rose-600 text-white font-bold shadow-xs",
      activeText: "text-rose-600",
      activePill: "bg-rose-600 text-white border-rose-600 shadow-xs",
      nowButton: "text-rose-700 bg-rose-50 hover:bg-rose-100 border-rose-200",
    },
    emerald: {
      activeRing: "border-emerald-500 ring-2 ring-emerald-500/20",
      activeItem: "bg-emerald-600 text-white font-bold shadow-xs",
      activeText: "text-emerald-600",
      activePill: "bg-emerald-600 text-white border-emerald-600 shadow-xs",
      nowButton:
        "text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200",
    },
    amber: {
      activeRing: "border-amber-500 ring-2 ring-amber-500/20",
      activeItem: "bg-amber-600 text-white font-bold shadow-xs",
      activeText: "text-amber-600",
      activePill: "bg-amber-600 text-white border-amber-600 shadow-xs",
      nowButton:
        "text-amber-700 bg-amber-50 hover:bg-amber-100 border-amber-200",
    },
    slate: {
      activeRing: "border-slate-800 ring-2 ring-slate-800/10",
      activeItem: "bg-slate-900 text-white font-bold shadow-xs",
      activeText: "text-slate-900",
      activePill: "bg-slate-900 text-white border-slate-900 shadow-xs",
      nowButton:
        "text-slate-800 bg-slate-100 hover:bg-slate-200 border-slate-300",
    },
  }[accentColor];

  const sizeClasses = {
    sm: "h-9 px-3 text-xs rounded-xl",
    md: "h-11 px-3.5 text-xs sm:text-sm font-semibold rounded-xl",
    lg: "h-12 px-4 text-sm font-semibold rounded-xl",
  };

  const hasCustomWidth = /\b(?:[a-z0-9-]+:)?w-/.test(className);

  // Komponen Konten Pemilih Waktu Kustom
  const timePickerContent = (
    <div className="p-2 sm:p-2 space-y-3.5 select-none">
      {/* Display Jam Terpilih & Tombol Cepat Jam Sekarang */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <div className="flex items-center gap-1 font-mono text-xl sm:text-lg font-extrabold text-slate-900 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
          <span className={accentStyles.activeText}>{selectedHour}</span>
          <span className="text-slate-400">:</span>
          <span className={accentStyles.activeText}>{selectedMinute}</span>
          <span className="text-xs font-sans font-bold text-slate-500 ml-1">
            WIB
          </span>
        </div>

        <button
          type="button"
          onClick={handleNow}
          className={`press flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${accentStyles.nowButton}`}
        >
          <span>Waktu Sekarang</span>
        </button>
      </div>

      {/* Kolom Pemilih Jam & Menit */}
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        {/* Kolom Jam */}
        <div className="space-y-1">
          <div
            ref={hoursColRef}
            className="h-48 sm:h-52 overflow-y-auto no-scrollbar space-y-1 p-1 bg-slate-50/60 rounded-xl border border-slate-100"
          >
            {HOURS.map((h) => {
              const active = selectedHour === h;
              return (
                <button
                  key={h}
                  type="button"
                  data-hour={h}
                  onClick={() => handleHourSelect(h)}
                  className={`w-full py-2 rounded-lg text-center font-mono text-sm font-semibold transition-all cursor-pointer ${
                    active
                      ? accentStyles.activeItem
                      : "text-slate-700 hover:bg-slate-200/80 active:bg-slate-300"
                  }`}
                >
                  {h}
                </button>
              );
            })}
          </div>
        </div>

        {/* Kolom Menit */}
        <div className="space-y-1">
          <div
            ref={minutesColRef}
            className="h-48 sm:h-52 overflow-y-auto no-scrollbar space-y-1 p-1 bg-slate-50/60 rounded-xl border border-slate-100"
          >
            {MINUTES.map((m) => {
              const active = selectedMinute === m;
              const isFiveStep = Number(m) % 5 === 0;
              return (
                <button
                  key={m}
                  type="button"
                  data-minute={m}
                  onClick={() => handleMinuteSelect(m)}
                  className={`w-full py-2 rounded-lg text-center font-mono text-sm transition-all cursor-pointer flex items-center justify-center gap-1 ${
                    active
                      ? accentStyles.activeItem
                      : isFiveStep
                        ? "text-slate-900 font-bold hover:bg-slate-200/80 bg-slate-100/50"
                        : "text-slate-600 font-medium hover:bg-slate-200/80"
                  }`}
                >
                  <span>{m}</span>
                  {isFiveStep && !active && (
                    <span className="w-1 h-1 rounded-full bg-slate-400" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={`relative block ${hasCustomWidth ? "" : "w-full"} ${className}`}
    >
      {/* Tombol Input Trigger Kustom */}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className={`w-full flex items-center justify-between gap-2.5 rounded-xl border font-semibold transition-all cursor-pointer select-none ${
          sizeClasses[size]
        } ${
          disabled
            ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
            : isOpen
              ? `bg-white text-slate-900 ${accentStyles.activeRing} shadow-xs`
              : error
                ? "bg-white text-rose-700 border-rose-300 hover:border-rose-400"
                : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50/50"
        } ${buttonClassName}`}
      >
        <div className="flex items-center gap-2.5 truncate min-w-0 flex-1 text-left">
          <Clock
            className={`w-4 h-4 shrink-0 transition-colors ${
              disabled
                ? "text-slate-400"
                : isOpen
                  ? accentStyles.activeText
                  : "text-slate-500"
            }`}
          />
          {isValidTime ? (
            <span className="font-mono text-slate-900 font-bold tracking-wide">
              {value}
              <span className="text-[11px] font-sans font-semibold text-slate-400 ml-1">
                WIB
              </span>
            </span>
          ) : (
            <span className="text-slate-400 font-normal">{placeholder}</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isValidTime && !disabled && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Hapus jam"
              onClick={handleClear}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.stopPropagation();
                  onChange?.("");
                }
              }}
              className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
              isOpen ? `rotate-180 ${accentStyles.activeText}` : ""
            }`}
          />
        </div>
      </button>

      {error && (
        <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">
          {error}
        </p>
      )}

      {/* Modal Bottom Sheet untuk HP & Tablet (< 1024px) */}
      {isTouchOrSmallScreen ? (
        <Sheet
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
          size="sm"
          labelledBy={titleId}
        >
          <SheetHeader
            id={titleId}
            title={placeholder || "Pilih Jam"}
            onClose={() => setIsOpen(false)}
          />
          <SheetBody className="p-0">{timePickerContent}</SheetBody>
          <SheetFooter className="p-3 border-t border-slate-100">
            <Button
              type="button"
              variant="primary"
              className="w-full"
              onClick={() => setIsOpen(false)}
            >
              Terapkan Jam
            </Button>
          </SheetFooter>
        </Sheet>
      ) : (
        /* Floating Panel Popover untuk Layar Desktop Lebar (>= 1024px) */
        <FloatingPanel
          anchorRef={triggerRef}
          open={isOpen}
          onClose={() => setIsOpen(false)}
          align={align}
          width={300}
          maxHeight={460}
        >
          {timePickerContent}
        </FloatingPanel>
      )}
    </div>
  );
}
