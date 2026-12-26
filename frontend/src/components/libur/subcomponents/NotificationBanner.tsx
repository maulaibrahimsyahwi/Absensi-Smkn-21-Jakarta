import React from "react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";
import type { NotificationState } from "../types";

interface NotificationBannerProps {
  notification: NotificationState | null;
  onClose: () => void;
}

export default function NotificationBanner({
  notification,
  onClose,
}: NotificationBannerProps): React.JSX.Element | null {
  if (!notification) return null;

  const isSuccess = notification.type === "success";

  return (
    <div
      role="status"
      className={`mx-5 mt-3 px-3.5 py-2.5 rounded-xl border text-sm flex items-center justify-between gap-3 shrink-0 ${
        isSuccess
          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
          : "bg-rose-50 text-rose-800 border-rose-200"
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {isSuccess ? (
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
        ) : (
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
        )}
        <span className="truncate">{notification.message}</span>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="opacity-60 hover:opacity-100 cursor-pointer shrink-0 p-1"
        title="Tutup pemberitahuan"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

