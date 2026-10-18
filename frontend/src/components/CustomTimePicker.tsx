import React, {
  useState,
  useRef,
  useEffect,
  useId,
  useMemo,
  useCallback,
} from "react";
import { Clock, ChevronDown, Check, X, Sparkles } from "lucide-react";
import { useMediaQuery } from "../hooks/useMediaQuery";
import Sheet, { SheetHeader, SheetBody, SheetFooter } from "./ui/Sheet";
import FloatingPanel from "./ui/FloatingPanel";
import Button from "./ui/Button";

export interface TimePreset {
  label: string;
  time: string;
}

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
}

const DEFAULT_PRESETS: TimePreset[] = [
  { label: "Masuk", time: "06:30" },
  { label: "KBM", time: "07:00" },
  { label: "Istirahat", time: "12:00" },
  { label: "Pulang", time: "15:00" },
];

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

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
}: CustomTimePickerProps): React.JSX.Element {
  const isMobile = useMediaQuery("(max-width: 639px)");
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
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
          `[data-hour="${selectedHour}"]`
        ) as HTMLElement | null;
        if (activeHourEl) {
          hoursColRef.current.scrollTop =
            activeHourEl.offsetTop - hoursColRef.current.offsetTop - 50;
        }
      }
      if (minutesColRef.current) {
        const activeMinEl = minutesColRef.current.querySelector(
          `[data-minute="${selectedMinute}"]`
        ) as HTMLElement | null;
        if (activeMinEl) {
          minutesColRef.current.scrollTop =
            activeMinEl.offsetTop - minutesColRef.current.offsetTop - 50;
        }
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [isOpen, selectedHour, selectedMinute]);

  const setTime = useCallback(
    (h: string, m: string) => {
      const formatted = `${h}:${m}`;
      onChange?.(formatted);
    },
    [onChange]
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

  const sizeClasses = {
    sm: "min-h-9 px-3 py-1.5 text-xs",
    md: "min-h-11 px-3.5 py-2.5 text-sm",
    lg: "min-h-12 px-4 py-3 text-base",
  };

  // Komponen Konten Pemilih Waktu Kustom
  const timePickerContent = (
    <div className="p-3 sm:p-4 space-y-3.5 select-none">
      {/* Display Jam Terpilih & Tombol Cepat Jam Sekarang */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-1.5 font-mono text-xl sm:text-2xl font-extrabold text-slate-900 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
          <span className="text-blue-600">{selectedHour}</span>
          <span className="text-slate-400">:</span>
          <span className="text-blue-600">{selectedMinute}</span>
          <span className="text-xs font-sans font-bold text-slate-500 ml-1">
            WIB
          </span>
        </div>

        <button
          type="button"
          onClick={handleNow}
          className="press flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-blue-600" />
          <span>Sekarang</span>
        </button>
      </div>

      {/* Preset Cepat (Pill Jam) */}
      {presets && presets.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Pilihan Cepat
          </div>
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => {
              const isActive = value === p.time;
              return (
                <button
                  key={p.time}
                  type="button"
                  onClick={() => {
                    onChange?.(p.time);
                  }}
                  className={`press px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                    isActive
                      ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <span>{p.label}</span>
                  <span
                    className={`ml-1 font-mono text-[10px] ${
                      isActive ? "text-blue-100" : "text-slate-400"
                    }`}
                  >
                    {p.time}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Kolom Pemilih Jam & Menit */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        {/* Kolom Jam */}
        <div className="space-y-1">
          <div className="text-center text-[11px] font-bold uppercase tracking-wider text-slate-500 py-1 bg-slate-50 rounded-lg border border-slate-100">
            Jam
          </div>
          <div
            ref={hoursColRef}
            className="h-44 sm:h-48 overflow-y-auto no-scrollbar space-y-1 p-1 bg-slate-50/60 rounded-xl border border-slate-100"
          >
            {HOURS.map((h) => {
              const active = selectedHour === h;
              return (
                <button
                  key={h}
                  type="button"
                  data-hour={h}
                  onClick={() => handleHourSelect(h)}
                  className={`w-full py-1.5 rounded-lg text-center font-mono text-sm font-semibold transition-all cursor-pointer ${
                    active
                      ? "bg-blue-600 text-white font-bold shadow-xs scale-102"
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
          <div className="text-center text-[11px] font-bold uppercase tracking-wider text-slate-500 py-1 bg-slate-50 rounded-lg border border-slate-100">
            Menit
          </div>
          <div
            ref={minutesColRef}
            className="h-44 sm:h-48 overflow-y-auto no-scrollbar space-y-1 p-1 bg-slate-50/60 rounded-xl border border-slate-100"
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
                  className={`w-full py-1.5 rounded-lg text-center font-mono text-sm transition-all cursor-pointer flex items-center justify-center gap-1 ${
                    active
                      ? "bg-blue-600 text-white font-bold shadow-xs scale-102"
                      : isFiveStep
                        ? "text-slate-900 font-bold hover:bg-slate-200/80"
                        : "text-slate-600 font-medium hover:bg-slate-200/80"
                  }`}
                >
                  <span>{m}</span>
                  {isFiveStep && !active && (
                    <span className="w-1 h-1 rounded-full bg-slate-300" />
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
    <div ref={containerRef} className={`relative inline-block w-full ${className}`}>
      {/* Tombol Input Trigger Kustom */}
      <button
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
              ? "bg-white text-slate-900 border-blue-500 ring-2 ring-blue-500/20 shadow-xs"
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
                  ? "text-blue-600"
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
              isOpen ? "rotate-180 text-blue-600" : ""
            }`}
          />
        </div>
      </button>

      {error && (
        <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">
          {error}
        </p>
      )}

      {/* Modal Bottom Sheet untuk Mobile (< 640px) */}
      {isMobile && (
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
          <SheetFooter className="p-3">
            <Button
              type="button"
              variant="primary"
              className="w-full"
              onClick={() => setIsOpen(false)}
            >
              <Check className="w-4 h-4 mr-1.5" />
              Selesai
            </Button>
          </SheetFooter>
        </Sheet>
      )}

      {/* Floating Panel Popover untuk Desktop & Tablet (>= 640px) */}
      {!isMobile && (
        <FloatingPanel
          anchorRef={containerRef}
          open={isOpen}
          onClose={() => setIsOpen(false)}
          align={align}
          width="w-72"
        >
          {timePickerContent}
          <div className="p-2 border-t border-slate-100 flex items-center justify-end bg-slate-50/70 rounded-b-2xl">
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setIsOpen(false)}
            >
              <Check className="w-3.5 h-3.5 mr-1" />
              Selesai
            </Button>
          </div>
        </FloatingPanel>
      )}
    </div>
  );
}
