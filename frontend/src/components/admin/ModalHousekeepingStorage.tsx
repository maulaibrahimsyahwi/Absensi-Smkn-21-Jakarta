import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Database,
  FileImage,
  HardDrive,
  Loader2,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import api from "../../services/api";
import Sheet, { SheetBody, SheetFooter, SheetHeader } from "../ui/Sheet";
import Button from "../ui/Button";
import CustomDropdown from "../CustomDropdown";

interface StorageStats {
  dbBytes: number;
  uploadsBytes: number;
  uploadsCount: number;
  backupsBytes: number;
  backupsCount: number;
  auditCount: number;
  /** Null bila server tidak menyertakan jumlah log yang melewati batas retensi. */
  auditOldCount: number | null;
}

interface ModalHousekeepingStorageProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
  embedded?: boolean;
}

const RETENTION_OPTIONS = [
  { days: 30, label: "30 hari" },
  { days: 60, label: "60 hari" },
  { days: 90, label: "90 hari" },
  { days: 180, label: "180 hari (6 bulan)" },
] as const;

type Raw = Record<string, unknown>;
const asObj = (v: unknown): Raw =>
  v && typeof v === "object" ? (v as Raw) : {};
const num = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) ? v : 0;

/**
 * Menerima dua bentuk respons: bentuk backend saat ini
 * ({ database, surat_uploads, backups, audit_logs }) dan bentuk lama
 * ({ data: { database_size_mb, ... } }).
 */
function normalizeStats(raw: unknown): StorageStats | null {
  const root = asObj(raw);
  if (root.database || root.surat_uploads || root.backups || root.audit_logs) {
    const audit = asObj(root.audit_logs);
    return {
      dbBytes: num(asObj(root.database).size_bytes),
      uploadsBytes: num(asObj(root.surat_uploads).size_bytes),
      uploadsCount: num(asObj(root.surat_uploads).count),
      backupsBytes: num(asObj(root.backups).size_bytes),
      backupsCount: num(asObj(root.backups).count),
      auditCount: num(audit.count),
      auditOldCount:
        typeof audit.old_count === "number" ? audit.old_count : null,
    };
  }
  const legacy = asObj(root.data);
  if (Object.keys(legacy).length === 0) return null;
  const MB = 1024 * 1024;
  return {
    dbBytes: num(legacy.database_size_mb) * MB,
    uploadsBytes: num(legacy.uploads_size_mb) * MB,
    uploadsCount: num(legacy.uploads_file_count),
    backupsBytes: num(legacy.backups_size_mb) * MB,
    backupsCount: num(legacy.backups_count),
    auditCount: num(legacy.audit_logs_count),
    auditOldCount:
      typeof legacy.audit_logs_old_count === "number"
        ? legacy.audit_logs_old_count
        : null,
  };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default function ModalHousekeepingStorage({
  isOpen,
  onClose,
  onSuccess,
  embedded = false,
}: ModalHousekeepingStorageProps) {
  const [stats, setStats] = useState<StorageStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [daysToKeep, setDaysToKeep] = useState<number>(90);
  const [runVacuum, setRunVacuum] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [resultMsg, setResultMsg] = useState("");

  const fetchStats = useCallback(async () => {
    setLoadingStats(true);
    setErrorMsg("");
    try {
      const res = await api.get("/admin/storage/stats");
      const parsed =
        res.data?.success === false ? null : normalizeStats(res.data);
      if (parsed) {
        setStats(parsed);
      } else {
        setStats(null);
        setErrorMsg(
          res.data?.message || "Statistik penyimpanan tidak dapat dibaca.",
        );
      }
    } catch (err: unknown) {
      setStats(null);
      setErrorMsg(
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Terjadi kesalahan saat memuat kapasitas penyimpanan.",
      );
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setConfirming(false);
      setResultMsg("");
      void fetchStats();
    }
  }, [isOpen, fetchStats]);

  const runCleanup = async () => {
    setCleaning(true);
    setErrorMsg("");
    setResultMsg("");
    try {
      const res = await api.post("/admin/storage/cleanup", {
        prune_audit: true,
        audit_days_keep: daysToKeep,
        vacuum_db: runVacuum,
      });
      if (res.data?.success) {
        const message: string =
          res.data.message ||
          `Pembersihan selesai. ${res.data.pruned_audit_logs ?? 0} log audit lama dihapus.`;
        setResultMsg(message);
        onSuccess(message);
        setConfirming(false);
        void fetchStats();
      } else {
        setErrorMsg(res.data?.message || "Gagal menjalankan pembersihan.");
      }
    } catch (err: unknown) {
      setErrorMsg(
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Terjadi kesalahan saat menjalankan pembersihan.",
      );
    } finally {
      setCleaning(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (cleaning || loadingStats) return;
    if (!confirming) {
      setConfirming(true);
      return;
    }
    void runCleanup();
  };

  const total = stats
    ? stats.dbBytes + stats.uploadsBytes + stats.backupsBytes
    : 0;
  const segments = stats
    ? [
        {
          key: "db",
          label: "Basis data",
          bytes: stats.dbBytes,
          color: "bg-blue-500",
        },
        {
          key: "up",
          label: "Berkas unggahan",
          bytes: stats.uploadsBytes,
          color: "bg-emerald-500",
        },
        {
          key: "bk",
          label: "Cadangan",
          bytes: stats.backupsBytes,
          color: "bg-amber-500",
        },
      ]
    : [];

  if (!isOpen) return null;

  const bodyContent = (
    <>
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {resultMsg && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{resultMsg}</span>
        </div>
      )}

      <section aria-labelledby="hk-usage" className="space-y-3">
        <div className="flex items-center justify-between">
          <h4
            id="hk-usage"
            className="text-xs font-bold uppercase tracking-wider text-slate-500"
          >
            Penggunaan saat ini
          </h4>
        </div>

        {loadingStats && !stats ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            <span>Menghitung penggunaan penyimpanan...</span>
          </div>
        ) : stats ? (
          <>
            <div
              className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
              role="img"
              aria-label={`Total ${formatBytes(total)}`}
            >
              {total > 0 &&
                segments.map((s) => (
                  <div
                    key={s.key}
                    className={s.color}
                    style={{ width: `${(s.bytes / total) * 100}%` }}
                    title={`${s.label}: ${formatBytes(s.bytes)}`}
                  />
                ))}
            </div>

            <div
              className={`grid grid-cols-2 gap-2.5 ${
                embedded ? "lg:grid-cols-4 sm:gap-3" : ""
              }`}
            >
              <StatCard
                icon={<Database className="h-4 w-4 text-blue-600" />}
                label="Basis data"
                value={formatBytes(stats.dbBytes)}
              />
              <StatCard
                icon={<FileImage className="h-4 w-4 text-emerald-600" />}
                label="Berkas unggahan"
                value={formatBytes(stats.uploadsBytes)}
                hint={`${stats.uploadsCount} berkas`}
              />
              <StatCard
                icon={<Archive className="h-4 w-4 text-amber-600" />}
                label="Cadangan"
                value={formatBytes(stats.backupsBytes)}
                hint={`${stats.backupsCount} arsip`}
              />
              <StatCard
                icon={<ShieldAlert className="h-4 w-4 text-purple-600" />}
                label="Log audit"
                value={stats.auditCount.toLocaleString("id-ID")}
                hint={
                  stats.auditOldCount !== null
                    ? `${stats.auditOldCount.toLocaleString("id-ID")} lewat 90 hari`
                    : undefined
                }
              />
            </div>
          </>
        ) : null}
      </section>

      <section
        aria-labelledby="hk-clean"
        className="space-y-3 border-t border-slate-100 pt-4"
      >
        <h4
          id="hk-clean"
          className="text-xs font-bold uppercase tracking-wider text-slate-500"
        >
          Pembersihan
        </h4>

        <div className="space-y-1.5">
          <label
            htmlFor="hk-days"
            className="text-sm font-semibold text-slate-800"
          >
            Simpan log audit selama
          </label>
          <CustomDropdown
            value={daysToKeep}
            onChange={(val) => {
              setDaysToKeep(Number(val));
              setConfirming(false);
            }}
            options={RETENTION_OPTIONS.map((o) => ({
              value: o.days,
              label: `${o.label}${o.days === 90 ? " (standar)" : ""}`,
            }))}
            size="md"
          />
          <p className="text-xs text-slate-500">
            Log yang lebih lama dari batas ini dihapus permanen. Log yang lebih
            baru tetap tersimpan untuk penelusuran.
          </p>
        </div>

        <label
          htmlFor="hk-vacuum"
          className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
        >
          <input
            id="hk-vacuum"
            type="checkbox"
            checked={runVacuum}
            onChange={(e) => {
              setRunVacuum(e.target.checked);
              setConfirming(false);
            }}
            className="mt-0.5 h-4 w-4 cursor-pointer rounded text-blue-600"
          />
          <span className="text-sm">
            <span className="block font-semibold text-slate-900">
              Optimasi basis data setelah pembersihan
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">
              Merapikan ruang yang terpakai dan menyegarkan statistik query.
              Aman dijalankan, tetapi sebaiknya di luar jam presensi pagi.
            </span>
          </span>
        </label>

        {confirming && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="space-y-1">
              <p>
                Log audit lebih lama dari <strong>{daysToKeep} hari</strong>{" "}
                akan dihapus permanen
                {runVacuum ? " dan basis data dioptimasi" : ""}. Tindakan ini
                tidak dapat dibatalkan.
              </p>
              <p className="text-xs text-amber-800">
                Disarankan membuat cadangan terlebih dahulu di menu Cadangan
                Basis Data.
              </p>
            </div>
          </div>
        )}
      </section>
    </>
  );

  if (embedded) {
    return (
      <section
        aria-label="Penyimpanan dan Pembersihan"
        className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] overflow-hidden animate-in fade-in duration-200"
      >
        <form onSubmit={handleSubmit}>
          <div className="p-5 sm:p-6 space-y-5">{bodyContent}</div>
          <div className="px-5 sm:px-6 py-4 bg-[#F8FAFC] border-t border-slate-100 flex items-center justify-end gap-3">
            <Button
              type="submit"
              variant="primary"
              disabled={cleaning || loadingStats}
              icon={
                cleaning ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )
              }
              className="bg-rose-600 hover:bg-rose-700"
            >
              {cleaning
                ? "Membersihkan..."
                : confirming
                  ? "Ya, hapus sekarang"
                  : "Bersihkan"}
            </Button>
          </div>
        </form>
      </section>
    );
  }

  return (
    <Sheet isOpen={isOpen} onClose={onClose} size="md" labelledBy="hk-title">
      <SheetHeader
        id="hk-title"
        title="Penyimpanan & Pembersihan"
        subtitle="Pantau kapasitas dan hapus log audit yang sudah melewati masa simpan"
        icon={<HardDrive className="h-5 w-5 text-blue-600" />}
        onClose={onClose}
      />
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <SheetBody className="space-y-5">{bodyContent}</SheetBody>

        <SheetFooter>
          <Button
            type="button"
            variant="outline"
            onClick={confirming ? () => setConfirming(false) : onClose}
            disabled={cleaning}
            className="w-full sm:w-auto"
          >
            {confirming ? "Kembali" : "Tutup"}
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={cleaning || loadingStats}
            icon={
              cleaning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )
            }
            className="w-full bg-rose-600 hover:bg-rose-700 sm:w-auto"
          >
            {cleaning
              ? "Membersihkan..."
              : confirming
                ? "Ya, hapus sekarang"
                : "Bersihkan"}
          </Button>
        </SheetFooter>
      </form>
    </Sheet>
  );
}

function StatCard({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
        {icon}
        <span>{label}</span>
      </div>
      <p className="text-lg font-black leading-tight text-slate-900">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
