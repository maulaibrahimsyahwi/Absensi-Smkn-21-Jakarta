import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import Sheet, { SheetBody, SheetFooter, SheetHeader } from "../ui/Sheet";
import Button from "../ui/Button";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";
import {
  OfflineAttendanceEntry,
  syncOfflineQueueToServer,
  clearOfflineQueue,
  getOfflineQueue,
} from "../../services/offlineQueue";

const QUEUE_EVENTS = [
  "offline-attendance-queued",
  "offline-attendance-synced",
  "offline-attendance-cleared",
];

interface OfflineQueueModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSynced?: (count: number) => void;
}

export default function OfflineQueueModal({
  isOpen,
  onClose,
  onSynced,
}: OfflineQueueModalProps) {
  const online = useOnlineStatus();
  const [queue, setQueue] = useState<OfflineAttendanceEntry[]>(() =>
    getOfflineQueue(),
  );
  const [syncing, setSyncing] = useState(false);
  const [status, setStatus] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const refresh = useCallback(() => setQueue(getOfflineQueue()), []);

  useEffect(() => {
    if (!isOpen) return;
    refresh();
    setStatus(null);
    setConfirmClear(false);
    QUEUE_EVENTS.forEach((e) => window.addEventListener(e, refresh));
    return () =>
      QUEUE_EVENTS.forEach((e) => window.removeEventListener(e, refresh));
  }, [isOpen, refresh]);

  const handleSync = async () => {
    setSyncing(true);
    setStatus(null);
    try {
      const res = await syncOfflineQueueToServer();
      if (res.success) {
        setStatus({
          type: "success",
          message: `${res.count ?? 0} presensi berhasil dikirim ke server.`,
        });
        refresh();
        if (onSynced && res.count) onSynced(res.count);
      } else {
        setStatus({
          type: "error",
          message: res.message || res.error || "Gagal menyinkronkan ke server.",
        });
      }
    } catch {
      setStatus({
        type: "error",
        message: "Terjadi kesalahan jaringan saat sinkronisasi.",
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleClear = () => {
    void clearOfflineQueue();
    refresh();
    setConfirmClear(false);
    setStatus({ type: "success", message: "Antrean offline dikosongkan." });
  };

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      labelledBy="offline-queue-title"
    >
      <SheetHeader
        id="offline-queue-title"
        title="Buffer presensi offline"
        subtitle={`${queue.length} presensi menunggu dikirim`}
        onClose={onClose}
      />
      <SheetBody>
        <p className="mb-4 flex items-center gap-2 text-xs text-slate-600">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              online ? "bg-emerald-500" : "bg-rose-500"
            }`}
          />
          {online ? "Online, siap disinkronkan" : "Offline, menunggu jaringan"}
        </p>

        {status && (
          <div
            role="status"
            className={`mb-4 border-l-2 py-1 pl-3 text-sm ${
              status.type === "success"
                ? "border-emerald-500 text-slate-700"
                : "border-rose-500 text-rose-700"
            }`}
          >
            {status.message}
          </div>
        )}

        {queue.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-slate-900">
              Semua presensi sudah tersinkron
            </p>
            <p className="mx-auto mt-1 max-w-xs text-xs text-slate-500">
              Tidak ada data tertunda di perangkat ini.
            </p>
          </div>
        ) : (
          <>
            <ul className="m-0 list-none divide-y divide-slate-100 border-y border-slate-200 p-0">
              {queue.map((item, idx) => (
                <li
                  key={item.id || idx}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {item.nama ||
                        (item.mode === "kiosk"
                          ? "Presensi Wajah Kiosk"
                          : `Presensi Siswa (${item.expected_siswa_id || "Mandiri"})`)}
                    </p>
                    <p className="mt-0.5 flex items-center gap-2 text-xs tabular-nums text-slate-500">
                      {item.nis ? (
                        <span className="font-mono">{item.nis}</span>
                      ) : null}
                      <span>
                        {item.waktu ||
                          (item.captured_at
                            ? new Date(item.captured_at).toLocaleTimeString(
                                "id-ID",
                                { timeZone: "Asia/Jakarta" },
                              )
                            : "-")}
                      </span>
                    </p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1.5 text-xs text-slate-600">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    {item.status || "Antrean Darurat"}
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              disabled={syncing}
              className="mt-4 min-h-10 cursor-pointer text-xs text-slate-500 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-rose-600 hover:decoration-rose-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Kosongkan antrean
            </button>
          </>
        )}
      </SheetBody>

      {confirmClear ? (
        <div className="space-y-3 border-t border-slate-200 bg-white px-5 py-4">
          <div>
            <p className="text-sm font-medium text-slate-900">
              Hapus {queue.length} presensi yang belum terkirim?
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Data ini hanya ada di perangkat ini dan tidak bisa dipulihkan.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => setConfirmClear(false)}>
              Batal
            </Button>
            <Button variant="danger" onClick={handleClear}>
              Ya, hapus
            </Button>
          </div>
        </div>
      ) : (
        <SheetFooter>
          <Button variant="outline" onClick={onClose}>
            Tutup
          </Button>
          <Button
            variant="primary"
            loading={syncing}
            disabled={!online || queue.length === 0}
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={handleSync}
          >
            {online ? "Sinkronkan" : "Menunggu jaringan"}
          </Button>
        </SheetFooter>
      )}
    </Sheet>
  );
}
