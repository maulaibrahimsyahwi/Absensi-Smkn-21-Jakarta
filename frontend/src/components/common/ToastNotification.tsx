import React, { useEffect, useRef } from "react";
import {
  CheckCircle2,
  AlertCircle,
  Info,
  AlertTriangle,
  X,
} from "lucide-react";

export type ToastType = "success" | "error" | "info" | "warning";

export interface ToastNotificationData {
  type: ToastType | string;
  message: string;
}

export interface ToastNotificationProps {
  notification: ToastNotificationData | null;
  onClose?: () => void;
  autoCloseMs?: number;
}

/**
 * ToastNotification: Komponen notifikasi CRUD terpadu sesuai tema SMKN 21.
 * - HP & Tablet (< lg): posisi atas tengah (seperti awal)
 * - Desktop (>= lg): pojok kanan bawah
 */
export default function ToastNotification({
  notification,
  onClose,
  autoCloseMs = 4000,
}: ToastNotificationProps) {
  // Simpan onClose di ref agar callback inline tidak mengulang timer tiap render
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!notification) return;
    // Error butuh waktu baca lebih lama (minimal 6 detik)
    const ms =
      notification.type === "error"
        ? Math.max(autoCloseMs, 6000)
        : autoCloseMs;
    const timer = setTimeout(() => {
      onCloseRef.current?.();
    }, ms);
    return () => clearTimeout(timer);
  }, [notification, autoCloseMs]);

  if (!notification || !notification.message) return null;

  const isSuccess = notification.type === "success";
  const isError = notification.type === "error";
  const isWarning = notification.type === "warning";

  const tone = isSuccess
    ? {
        card: "border-emerald-200 bg-white/95 text-slate-800 shadow-slate-900/10",
        iconWrap: "bg-emerald-50 text-emerald-600 border-emerald-100",
        label: "Berhasil",
        labelColor: "text-emerald-700",
      }
    : isError
      ? {
          card: "border-rose-200 bg-white/95 text-slate-800 shadow-slate-900/10",
          iconWrap: "bg-rose-50 text-rose-600 border-rose-100",
          label: "Perhatian",
          labelColor: "text-rose-700",
        }
      : isWarning
        ? {
            card: "border-amber-200 bg-white/95 text-slate-800 shadow-slate-900/10",
            iconWrap: "bg-amber-50 text-amber-600 border-amber-100",
            label: "Peringatan",
            labelColor: "text-amber-700",
          }
        : {
            card: "border-blue-200 bg-white/95 text-slate-800 shadow-slate-900/10",
            iconWrap: "bg-blue-50 text-blue-600 border-blue-100",
            label: "Informasi",
            labelColor: "text-blue-700",
          };

  return (
    <aside
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      aria-label="Notifikasi sistem"
      className="pointer-events-auto fixed left-1/2 top-[max(1.25rem,env(safe-area-inset-top))] z-[80] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 select-none sm:w-auto sm:min-w-[340px] lg:left-auto lg:top-auto lg:right-6 lg:bottom-6 lg:translate-x-0 lg:min-w-[360px] lg:max-w-md"
    >
      <div
        className={`flex items-start gap-3 px-4 py-3.5 rounded-[20px] border backdrop-blur-md shadow-[0_14px_36px_rgba(37,99,235,0.14),0_2px_8px_rgba(15,23,42,0.06)] text-xs sm:text-sm animate-in fade-in slide-in-from-top-3 lg:slide-in-from-bottom-4 duration-200 ${tone.card}`}
      >
        <div
          className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl border ${tone.iconWrap}`}
        >
          {isSuccess && <CheckCircle2 className="w-4 h-4" />}
          {isError && <AlertCircle className="w-4 h-4" />}
          {isWarning && <AlertTriangle className="w-4 h-4" />}
          {!isSuccess && !isError && !isWarning && <Info className="w-4 h-4" />}
        </div>

        <div className="flex-1 min-w-0 pr-1 pt-0.5 leading-snug">
          <p className={`text-[11px] font-bold uppercase tracking-wider ${tone.labelColor}`}>
            {tone.label}
          </p>
          <p className="mt-0.5 text-xs sm:text-sm font-medium text-slate-700 break-words">
            {notification.message}
          </p>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            title="Tutup notifikasi"
            aria-label="Tutup notifikasi"
            className="press grid h-8 w-8 shrink-0 place-items-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </aside>
  );
}
