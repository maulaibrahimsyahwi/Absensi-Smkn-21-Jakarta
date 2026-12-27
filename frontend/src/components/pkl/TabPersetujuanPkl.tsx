import React, { useMemo, useState } from "react";
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  Search,
  UserCheck,
  XCircle,
} from "lucide-react";
import api from "../../services/api";
import Sheet, { SheetBody, SheetFooter, SheetHeader } from "../ui/Sheet";
import Button from "../ui/Button";
import { INPUT_CLASS } from "../ui/Field";

export interface PengajuanPklRow {
  id: number;
  siswa_id: number;
  nis: string;
  nama_siswa: string;
  kelas: string;
  nama_perusahaan: string;
  alamat_perusahaan?: string;
  kota_perusahaan?: string;
  tahun_ajaran: string;
  tanggal_mulai: string | null;
  tanggal_selesai: string | null;
  pembimbing_sekolah?: string;
  pembimbing_dudi?: string;
  catatan?: string;
  surat_penerimaan?: string | null;
  has_surat_penerimaan?: boolean;
  created_at?: string | null;
}

interface TabPersetujuanPklProps {
  pendingList: PengajuanPklRow[];
  loading: boolean;
  formatDateIndo: (dateStr?: string | null) => string;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
  onUpdated: () => void;
}

export default function TabPersetujuanPkl({
  pendingList,
  loading,
  formatDateIndo,
  onSuccess,
  onError,
  onUpdated,
}: TabPersetujuanPklProps) {
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [processing, setProcessing] = useState(false);

  // Sheet penolakan
  const [rejectTargets, setRejectTargets] = useState<PengajuanPklRow[]>([]);
  const [rejectReason, setRejectReason] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return pendingList;
    return pendingList.filter((p) =>
      `${p.nama_siswa} ${p.nis} ${p.kelas} ${p.nama_perusahaan} ${p.kota_perusahaan || ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [pendingList, search]);

  const allVisibleSelected =
    filtered.length > 0 && filtered.every((p) => selectedIds.includes(p.id));

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectAll = () => {
    const visIds = filtered.map((p) => p.id);
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visIds])));
    }
  };

  const handleApprove = async (ids: number[]) => {
    if (ids.length === 0 || processing) return;
    setProcessing(true);
    try {
      const res = await api.post("/pkl/penempatan/approve", {
        ids,
        action: "approve",
      });
      if (res.data?.success) {
        onSuccess(
          res.data.message || `${ids.length} pengajuan PKL berhasil disetujui.`,
        );
        setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
        onUpdated();
      } else {
        onError(res.data?.message || "Gagal menyetujui pengajuan PKL.");
      }
    } catch (err: any) {
      onError(
        err?.response?.data?.message || "Gagal menyetujui pengajuan PKL.",
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmReject = async () => {
    if (rejectTargets.length === 0 || processing) return;
    if (rejectReason.trim().length < 3) {
      onError("Tuliskan alasan penolakan minimal 3 karakter.");
      return;
    }
    setProcessing(true);
    try {
      const ids = rejectTargets.map((r) => r.id);
      const res = await api.post("/pkl/penempatan/approve", {
        ids,
        action: "reject",
        alasan_penolakan: rejectReason.trim(),
      });
      if (res.data?.success) {
        onSuccess(res.data.message || `${ids.length} pengajuan PKL ditolak.`);
        setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
        setRejectTargets([]);
        setRejectReason("");
        onUpdated();
      } else {
        onError(res.data?.message || "Gagal menolak pengajuan PKL.");
      }
    } catch (err: any) {
      onError(err?.response?.data?.message || "Gagal menolak pengajuan PKL.");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar Persetujuan & Aksi Massal */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari siswa, kelas, atau perusahaan yang diajukan..."
            className={`${INPUT_CLASS} min-h-10 pl-9 text-xs`}
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {filtered.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <span
                className={`w-4 h-4 rounded border flex items-center justify-center ${
                  allVisibleSelected
                    ? "bg-blue-600 border-blue-600 text-white"
                    : "border-slate-300 bg-white"
                }`}
              >
                {allVisibleSelected && <Check className="w-3 h-3" />}
              </span>
              <span>Pilih Semua ({filtered.length})</span>
            </button>
          )}

          {selectedIds.length > 0 && (
            <>
              <button
                type="button"
                disabled={processing}
                onClick={() => handleApprove(selectedIds)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs transition cursor-pointer disabled:opacity-50"
              >
                {processing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>Setujui Terpilih ({selectedIds.length})</span>
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() => {
                  const targets = pendingList.filter((p) =>
                    selectedIds.includes(p.id),
                  );
                  setRejectTargets(targets);
                  setRejectReason("");
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Tolak ({selectedIds.length})</span>
              </button>
            </>
          )}
        </div>
      </section>

      {/* Daftar Antrean Pengajuan */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-amber-50/50">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900">
            Antrean Pengajuan Mandiri PKL Siswa Kelas XII
          </h2>
          <span className="text-xs font-semibold text-amber-800 tabular-nums">
            {filtered.length} menunggu persetujuan
          </span>
        </div>

        {loading ? (
          <div className="py-12 px-4 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            <span>Memuat antrean pengajuan PKL...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-1.5">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
            <p className="text-sm font-bold text-slate-900">
              Tidak ada pengajuan PKL yang menunggu persetujuan
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Pengajuan mandiri dari siswa Kelas XII melalui menu PKL akan
              muncul di sini untuk ditinjau dan disetujui oleh Administrator.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((p) => {
              const checked = selectedIds.includes(p.id);
              return (
                <div
                  key={p.id}
                  className={`p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 transition-colors ${
                    checked ? "bg-blue-50/40" : "hover:bg-slate-50/60"
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleSelect(p.id)}
                      aria-label={`Pilih ${p.nama_siswa}`}
                      className={`mt-1 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition cursor-pointer ${
                        checked
                          ? "bg-blue-600 border-blue-600 text-white"
                          : "border-slate-300 bg-white hover:border-blue-400"
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5" />}
                    </button>

                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900">
                          {p.nama_siswa}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold">
                          {p.kelas}
                        </span>
                        <span className="text-xs font-mono text-slate-400">
                          {p.nis}
                        </span>
                      </div>

                      <div className="flex items-center gap-x-3 gap-y-1 flex-wrap text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1 font-bold text-blue-700">
                          <Building2 className="w-3.5 h-3.5" />
                          {p.nama_perusahaan}
                          {p.kota_perusahaan ? ` · ${p.kota_perusahaan}` : ""}
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-500 tabular-nums">
                          <Calendar className="w-3.5 h-3.5" />
                          {formatDateIndo(p.tanggal_mulai)} s/d{" "}
                          {formatDateIndo(p.tanggal_selesai)}
                        </span>
                      </div>

                      {p.alamat_perusahaan && (
                        <p className="text-xs text-slate-500">
                          {p.alamat_perusahaan}
                        </p>
                      )}

                      {(p.pembimbing_sekolah || p.pembimbing_dudi) && (
                        <p className="text-xs text-slate-500 flex items-center gap-1 flex-wrap">
                          <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>
                            {[
                              p.pembimbing_sekolah
                                ? `Sekolah: ${p.pembimbing_sekolah}`
                                : "",
                              p.pembimbing_dudi
                                ? `DUDI: ${p.pembimbing_dudi}`
                                : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </p>
                      )}

                      {p.catatan && (
                        <p className="text-xs text-slate-600 italic">
                          &ldquo;{p.catatan}&rdquo;
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0 pl-8 lg:pl-0">
                    {p.surat_penerimaan && (
                      <a
                        href={p.surat_penerimaan}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Surat</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => handleApprove([p.id])}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs transition cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Setujui</span>
                    </button>
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => {
                        setRejectTargets([p]);
                        setRejectReason("");
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Tolak</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Sheet Alasan Penolakan */}
      <Sheet
        isOpen={rejectTargets.length > 0}
        onClose={() => {
          if (!processing) {
            setRejectTargets([]);
            setRejectReason("");
          }
        }}
        size="sm"
      >
        <SheetHeader
          title={
            rejectTargets.length === 1
              ? "Tolak Pengajuan PKL"
              : `Tolak ${rejectTargets.length} Pengajuan PKL`
          }
          subtitle={
            rejectTargets.length === 1
              ? `${rejectTargets[0].nama_siswa} · ${rejectTargets[0].nama_perusahaan}`
              : "Alasan penolakan akan terlihat oleh siswa terkait"
          }
          icon={<XCircle className="w-5 h-5 text-rose-600" />}
          onClose={() => {
            if (!processing) {
              setRejectTargets([]);
              setRejectReason("");
            }
          }}
        />
        <SheetBody className="space-y-3">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="pkl-reject-reason"
                className="block text-xs font-bold text-slate-700"
              >
                Alasan Penolakan <span className="text-rose-500">*</span>
              </label>
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  rejectReason.length >= 250
                    ? "text-rose-600 font-bold"
                    : "text-slate-400"
                }`}
              >
                {rejectReason.length}/250
              </span>
            </div>
            <textarea
              id="pkl-reject-reason"
              rows={3}
              required
              maxLength={250}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Contoh: Tanggal mulai PKL belum sesuai jadwal sekolah / lampirkan surat balasan resmi."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 resize-none"
            />
          </div>
        </SheetBody>
        <SheetFooter>
          <Button
            type="button"
            variant="outline"
            disabled={processing}
            onClick={() => {
              setRejectTargets([]);
              setRejectReason("");
            }}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={processing || rejectReason.trim().length < 3}
            onClick={handleConfirmReject}
            className="bg-rose-600 hover:bg-rose-700"
          >
            {processing ? "Memproses..." : "Konfirmasi Penolakan"}
          </Button>
        </SheetFooter>
      </Sheet>
    </div>
  );
}
