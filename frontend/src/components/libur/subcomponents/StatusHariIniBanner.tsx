import React from "react";
import type { HolidayStatusResponse } from "../types";
import { UI_CLASSES } from "../constants";

interface StatusHariIniBannerProps {
  statusToday: HolidayStatusResponse | null;
  onTriggerOverride: (action: "libur" | "masuk_khusus") => void;
}

export default function StatusHariIniBanner({
  statusToday,
  onTriggerOverride,
}: StatusHariIniBannerProps): React.JSX.Element | null {
  if (!statusToday) return null;

  // Cek status operasional: prioritas libur terjadwal, weekend alami, atau flag is_holiday
  const isLibur = Boolean(
    statusToday.is_holiday ||
      statusToday.is_weekend ||
      !statusToday.is_school_day
  );

  return (
    <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm font-medium text-slate-900">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isLibur ? "bg-rose-500" : "bg-emerald-500"
            }`}
            aria-hidden
          />
          <span>
            Hari ini
            {statusToday.nama_hari ? ` (${statusToday.nama_hari})` : ""}:{" "}
            {isLibur ? "sekolah libur" : "sekolah aktif"}
          </span>
        </p>
        <p className="text-xs text-slate-500 mt-0.5 pl-4 truncate">
          {statusToday.holiday_event?.nama ||
            statusToday.message ||
            (isLibur
              ? "Presensi ditutup otomatis sesuai kalender"
              : "Presensi dan KBM tatap muka berlangsung normal")}
        </p>
      </div>

      {isLibur ? (
        <button
          type="button"
          onClick={() => onTriggerOverride("masuk_khusus")}
          className={`${UI_CLASSES.outlineButton} bg-white shrink-0`}
          title="Buka presensi dan wajibkan siswa masuk hari ini"
        >
          Buka presensi hari ini
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onTriggerOverride("libur")}
          className={`${UI_CLASSES.outlineButton} bg-white text-rose-700 shrink-0`}
          title="Liburkan sekolah secara mendadak hari ini"
        >
          Liburkan hari ini
        </button>
      )}
    </div>
  );
}

