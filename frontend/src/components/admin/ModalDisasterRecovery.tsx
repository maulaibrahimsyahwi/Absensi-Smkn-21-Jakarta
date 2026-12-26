import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  Loader2,
} from "lucide-react";
import api from "../../services/api";
import Sheet, { SheetBody, SheetFooter, SheetHeader } from "../ui/Sheet";
import Button from "../ui/Button";

interface BackupItem {
  filename: string;
  size_kb?: number;
  created_at?: string;
  modified_at?: string;
}

interface ModalDisasterRecoveryProps {
  isOpen: boolean;
  onClose: () => void;
  embedded?: boolean;
}

/** Cadangan harian berjalan pukul 02.00 WIB; lebih dari 36 jam berarti ada yang terlewat. */
const STALE_AFTER_HOURS = 36;

function parseWaktu(value?: string): Date | null {
  if (!value) return null;
  // Safari tidak menerima spasi sebagai pemisah tanggal dan jam.
  const d = new Date(value.includes("T") ? value : value.replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatWaktu(value?: string): string {
  const d = parseWaktu(value);
  if (!d) return value || "-";
  return `${d.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })} WIB`;
}

function formatUkuran(kb?: number): string {
  if (!kb && kb !== 0) return "-";
  if (kb < 1024) return `${kb.toLocaleString("id-ID")} KB`;
  return `${(kb / 1024).toLocaleString("id-ID", { maximumFractionDigits: 1 })} MB`;
}

function formatUsia(d: Date, now: Date = new Date()): string {
  const menit = Math.max(0, Math.round((now.getTime() - d.getTime()) / 60000));
  if (menit < 1) return "baru saja";
  if (menit < 60) return `${menit} menit lalu`;
  const jam = Math.round(menit / 60);
  if (jam < 24) return `${jam} jam lalu`;
  return `${Math.round(jam / 24)} hari lalu`;
}

const waktuItem = (b: BackupItem): Date | null =>
  parseWaktu(b.created_at || b.modified_at);

export default function ModalDisasterRecovery({
  isOpen,
  onClose,
  embedded = false,
}: ModalDisasterRecoveryProps) {
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const fetchBackups = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/backup/list");
      if (res.data?.success) {
        setBackups(res.data?.backups || res.data?.data?.backups || []);
      }
    } catch (err) {
      console.error("Gagal mengambil daftar backup:", err);
      setNotification({
        type: "error",
        message: "Riwayat cadangan tidak dapat dimuat.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setNotification(null);
      void fetchBackups();
    }
  }, [isOpen, fetchBackups]);

  // Notifikasi sukses hilang sendiri; galat tetap tampil sampai ditutup atau diganti.
  useEffect(() => {
    if (notification?.type !== "success") return;
    const t = window.setTimeout(() => setNotification(null), 6000);
    return () => window.clearTimeout(t);
  }, [notification]);

  const sorted = useMemo(
    () =>
      [...backups].sort(
        (a, b) =>
          (waktuItem(b)?.getTime() ?? 0) - (waktuItem(a)?.getTime() ?? 0),
      ),
    [backups],
  );

  const latestDate = sorted.length > 0 ? waktuItem(sorted[0]) : null;
  const isStale =
    sorted.length > 0 &&
    latestDate !== null &&
    Date.now() - latestDate.getTime() > STALE_AFTER_HOURS * 3600 * 1000;

  const handleCreateBackup = async () => {
    setCreating(true);
    setNotification(null);
    try {
      const res = await api.post("/admin/backup/create");
      if (res.data?.success) {
        setNotification({
          type: "success",
          message: res.data.message || "Cadangan database berhasil dibuat.",
        });
        void fetchBackups();
      } else {
        setNotification({
          type: "error",
          message: res.data?.message || "Gagal membuat cadangan database.",
        });
      }
    } catch (err: unknown) {
      setNotification({
        type: "error",
        message:
          (err as { response?: { data?: { message?: string } } })?.response
            ?.data?.message || "Terjadi kesalahan saat membuat cadangan.",
      });
    } finally {
      setCreating(false);
    }
  };

  const handleDownload = async (filename: string) => {
    setDownloading(filename);
    try {
      const res = await api.get(
        `/admin/backup/download/${encodeURIComponent(filename)}`,
        {
          responseType: "blob",
        },
      );
      const blob = new Blob([res.data], { type: "application/octet-stream" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Gagal mengunduh berkas backup:", err);
      setNotification({
        type: "error",
        message:
          "Berkas tidak dapat diunduh. Pastikan sesi admin masih aktif lalu coba lagi.",
      });
    } finally {
      setDownloading(null);
    }
  };

  if (!isOpen) return null;

  const bodyContent = (
    <>
        {notification && (
          <div
            role={notification.type === "error" ? "alert" : "status"}
            className={`flex items-start gap-2.5 rounded-xl border p-3 text-sm ${
              notification.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {notification.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
            )}
            <span>{notification.message}</span>
          </div>
        )}

        <section
          aria-label="Status cadangan"
          className={`rounded-2xl border p-4 ${
            isStale
              ? "border-amber-300 bg-amber-50"
              : "border-purple-200 bg-purple-50/60"
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Cadangan terakhir
              </p>
              {latestDate ? (
                <p className="text-sm font-bold text-slate-900">
                  {formatUsia(latestDate)}
                  <span className="ml-2 text-xs font-medium text-slate-500">
                    {formatWaktu(sorted[0].created_at || sorted[0].modified_at)}
                  </span>
                </p>
              ) : (
                <p className="text-sm font-bold text-slate-900">
                  Belum ada cadangan
                </p>
              )}
              <p className="text-xs leading-relaxed text-slate-600">
                Otomatis setiap hari pukul 02.00 WIB, disimpan 30 hari bergulir.
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              onClick={handleCreateBackup}
              disabled={creating}
              icon={
                creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : undefined
              }
              className="w-full shrink-0 bg-purple-600 hover:bg-purple-700 sm:w-auto"
            >
              {creating ? "Membuat..." : "Buat cadangan sekarang"}
            </Button>
          </div>
          {isStale && (
            <p className="mt-3 flex items-start gap-2 text-xs font-semibold text-amber-800">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Cadangan terakhir lebih dari {STALE_AFTER_HOURS} jam lalu. Periksa
              penjadwal cadangan otomatis atau buat cadangan manual sekarang.
            </p>
          )}
        </section>

        <section aria-labelledby="dr-list" className="space-y-2">
          <div className="flex items-center justify-between">
            <h4
              id="dr-list"
              className="text-xs font-bold uppercase tracking-wider text-slate-500"
            >
              Riwayat cadangan ({sorted.length})
            </h4>
          </div>

          {loading && sorted.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-sm text-slate-500">
              <Loader2 className="h-6 w-6 animate-spin text-purple-600" />
              <span>Memuat riwayat cadangan...</span>
            </div>
          ) : sorted.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 py-10 text-center">
              <Archive className="mx-auto mb-2 h-8 w-8 text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">
                Belum ada berkas cadangan
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Pilih &quot;Buat cadangan sekarang&quot; untuk membuat yang
                pertama.
              </p>
            </div>
          ) : (
            <ul
              className={`${
                embedded ? "max-h-[480px]" : "max-h-80"
              } divide-y divide-slate-100 overflow-y-auto rounded-2xl border border-slate-200`}
            >
              {sorted.map((b, idx) => (
                <li key={b.filename} className="flex items-center gap-3 p-3">
                  <HardDrive
                    className="h-4 w-4 shrink-0 text-purple-600"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate font-mono text-xs font-semibold text-slate-800"
                      title={b.filename}
                    >
                      {b.filename}
                      {idx === 0 && (
                        <span className="ml-2 rounded bg-purple-100 px-1.5 py-0.5 font-sans text-[11px] font-bold text-purple-700">
                          Terbaru
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatUkuran(b.size_kb)} &middot;{" "}
                      {formatWaktu(b.created_at || b.modified_at)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDownload(b.filename)}
                    disabled={downloading !== null}
                    aria-label={`Unduh ${b.filename}`}
                    className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3 text-xs font-bold text-purple-700 hover:bg-purple-100 disabled:opacity-50 cursor-pointer"
                  >
                    {downloading === b.filename ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    <span>Unduh</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs leading-relaxed text-slate-500">
            Unduh salinan secara berkala dan simpan di luar server, misalnya di
            penyimpanan cloud sekolah, supaya data tetap aman bila server
            bermasalah.
          </p>
        </section>
    </>
  );

  if (embedded) {
    return (
      <section
        aria-label="Cadangan Basis Data"
        className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-5 sm:p-6 space-y-5 animate-in fade-in duration-200"
      >
        {bodyContent}
      </section>
    );
  }

  return (
    <Sheet isOpen={isOpen} onClose={onClose} size="md" labelledBy="dr-title">
      <SheetHeader
        id="dr-title"
        title="Cadangan Basis Data"
        subtitle="Buat dan unduh salinan data untuk pemulihan bencana"
        icon={<Database className="h-5 w-5 text-purple-600" />}
        onClose={onClose}
      />
      <SheetBody className="space-y-4">{bodyContent}</SheetBody>
      <SheetFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          className="w-full sm:w-auto"
        >
          Tutup
        </Button>
      </SheetFooter>
    </Sheet>
  );
}
