import React, { useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  CheckCircle2,
  Loader2,
  Send,
  AlertTriangle,
} from "lucide-react";
import {
  getPushDiagnostics,
  subscribeToPush,
  unsubscribeFromPush,
  testPushNotification,
  PushDiagnostics,
} from "../../services/pushNotificationService";

export default function TabNotifikasiPush(): React.JSX.Element {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [diag, setDiag] = useState<PushDiagnostics>({
    supported: true,
    permission: "default",
    subscribed: false,
    swBlockedBySsl: false,
  });
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const refresh = async () => {
    setLoading(true);
    try {
      const next = await getPushDiagnostics();
      setDiag(next);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const handleToggle = async () => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      if (diag.subscribed) {
        const res = await unsubscribeFromPush();
        setFeedback({
          type: res.success ? "success" : "error",
          text: res.message,
        });
      } else {
        const res = await subscribeToPush();
        setFeedback({
          type: res.success ? "success" : "error",
          text: res.message,
        });
      }
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    if (testing) return;
    setTesting(true);
    setFeedback(null);
    try {
      const res = await testPushNotification();
      setFeedback({
        type: res.success ? "success" : "error",
        text: res.message,
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              diag.subscribed
                ? "bg-emerald-50 text-emerald-600"
                : "bg-blue-50 text-blue-600"
            }`}
          >
            {diag.subscribed ? (
              <Bell className="w-5 h-5" />
            ) : (
              <BellOff className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <h5 className="font-bold text-slate-800 text-xs sm:text-sm flex items-center gap-2 flex-wrap">
              <span>Notifikasi Push (PWA)</span>
              {!loading && diag.subscribed && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  <CheckCircle2 className="w-3 h-3" />
                  Aktif
                </span>
              )}
            </h5>
            <p className="text-[11px] text-slate-500">
              Terima pemberitahuan presensi, verifikasi izin, dan persetujuan
              PKL langsung di perangkat ini
            </p>
          </div>
        </div>

        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin text-slate-400 shrink-0 mt-1" />
        ) : diag.supported ? (
          <button
            type="button"
            disabled={busy || diag.swBlockedBySsl}
            onClick={handleToggle}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
              diag.subscribed
                ? "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                : "bg-blue-600 text-white hover:bg-blue-700 shadow-2xs"
            }`}
          >
            {busy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : diag.subscribed ? (
              "Matikan"
            ) : (
              "Aktifkan"
            )}
          </button>
        ) : null}
      </div>

      {!loading && !diag.supported && (
        <p className="text-xs text-slate-500 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2">
          Browser pada perangkat ini belum mendukung Web Push Notification.
        </p>
      )}

      {!loading && diag.swBlockedBySsl && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 flex items-start gap-2.5 text-xs text-amber-900 leading-relaxed">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            Service Worker diblokir karena sertifikat HTTPS lokal
            (self-signed). Untuk memakai Web Push, buka lewat domain HTTPS resmi
            (produksi / Cloudflare Tunnel) atau jalankan lokal via{" "}
            <code className="font-mono font-semibold">http://localhost:5173</code>{" "}
            dengan <code className="font-mono font-semibold">VITE_NO_SSL=1</code>.
          </span>
        </div>
      )}

      {!loading && diag.subscribed && (
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <span className="text-[11px] text-slate-500">
            Perangkat ini terdaftar menerima notifikasi push.
          </span>
          <button
            type="button"
            disabled={testing}
            onClick={handleTest}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            {testing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>Kirim Uji Coba</span>
          </button>
        </div>
      )}

      {feedback && (
        <p
          className={`text-xs rounded-xl px-3 py-2 border leading-relaxed ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.text}
        </p>
      )}
    </div>
  );
}
