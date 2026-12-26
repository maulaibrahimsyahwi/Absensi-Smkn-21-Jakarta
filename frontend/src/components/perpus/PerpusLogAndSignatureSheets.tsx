import React, { useMemo, useState } from "react";
import { BookOpen, Eye, Loader2, PenTool } from "lucide-react";
import Sheet, { SheetBody, SheetFooter, SheetHeader } from "../ui/Sheet";
import Button from "../ui/Button";
import LogoutConfirm from "../common/LogoutConfirm";
import type { PresensiPerpusRecord } from "../../types/presensi";

export interface SignaturePreviewState {
  loading: boolean;
  error?: string;
  record?: PresensiPerpusRecord | null;
}

interface PerpusLogAndSignatureSheetsProps {
  showLogSheet: boolean;
  onCloseLogSheet: () => void;
  todayLogs: PresensiPerpusRecord[];
  todayStats: { total: number; anggota: number; tamu: number };
  loadingLogs: boolean;
  onOpenSignature: (visitId: number) => void;
  signaturePreview: SignaturePreviewState | null;
  onCloseSignaturePreview: () => void;
  confirmLogout: boolean;
  onCloseLogout: () => void;
}

export default function PerpusLogAndSignatureSheets({
  showLogSheet,
  onCloseLogSheet,
  todayLogs,
  todayStats,
  loadingLogs,
  onOpenSignature,
  signaturePreview,
  onCloseSignaturePreview,
  confirmLogout,
  onCloseLogout,
}: PerpusLogAndSignatureSheetsProps) {
  const [logFilter, setLogFilter] = useState<"semua" | "anggota" | "tamu">(
    "semua",
  );

  const filteredTodayLogs = useMemo(() => {
    if (logFilter === "semua") return todayLogs;
    return todayLogs.filter((row) => {
      const isTamu = row.tipe_pengunjung === "tamu" || row.siswa_id == null;
      return logFilter === "tamu" ? isTamu : !isTamu;
    });
  }, [todayLogs, logFilter]);

  return (
    <>
      {/* Sheet Log Kunjungan Hari Ini */}
      <Sheet isOpen={showLogSheet} onClose={onCloseLogSheet} size="md">
        <SheetHeader
          title="Log Kunjungan Hari Ini"
          subtitle={`${todayStats.total} kunjungan tercatat (${todayStats.anggota} Anggota · ${todayStats.tamu} Tamu)`}
          icon={<BookOpen className="w-5 h-5 text-[#1769E8]" />}
          onClose={onCloseLogSheet}
        />
        <SheetBody className="space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100/90 border border-slate-200/70">
              {(
                [
                  { id: "semua", label: `Semua (${todayStats.total})` },
                  { id: "anggota", label: `Anggota (${todayStats.anggota})` },
                  { id: "tamu", label: `Tamu (${todayStats.tamu})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLogFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    logFilter === tab.id
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loadingLogs ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
              <p className="text-xs">Memuat data kunjungan...</p>
            </div>
          ) : filteredTodayLogs.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <BookOpen className="w-10 h-10 mx-auto mb-2 text-slate-300 stroke-1" />
              <p className="text-sm font-medium text-slate-600">
                Belum ada kunjungan{" "}
                {logFilter === "anggota"
                  ? "anggota sekolah"
                  : logFilter === "tamu"
                    ? "tamu sekolah"
                    : "hari ini"}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Presensi wajah anggota maupun buku tamu digital akan otomatis
                tercatat di sini.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
              {filteredTodayLogs.map((log) => {
                const isTamu =
                  log.tipe_pengunjung === "tamu" || log.siswa_id == null;
                return (
                  <div
                    key={log.id}
                    className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-slate-300 transition-colors flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-xs sm:text-sm font-bold text-slate-800 truncate">
                          {log.nama}
                        </p>
                        {isTamu ? (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-md bg-purple-50 text-[#7B52E6] border border-purple-200/80">
                            Tamu
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-md bg-blue-50 text-[#1769E8] border border-blue-200/80">
                            {log.kelas}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {isTamu
                          ? log.status_instansi || log.kelas
                          : `NIS ${log.nis}`}
                        {isTamu && log.kontak_tamu
                          ? ` · ${log.kontak_tamu}`
                          : ""}
                      </p>
                      <p className="text-xs text-slate-700 font-medium mt-1">
                        {log.keperluan}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span className="px-2 py-0.5 text-[11px] font-semibold tabular-nums rounded-lg bg-slate-100 text-slate-700 border border-slate-200/80">
                        {log.waktu?.slice(11, 16) || "-"} WIB
                      </span>
                      {log.has_signature && (
                        <button
                          type="button"
                          onClick={() => onOpenSignature(log.id)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md border transition cursor-pointer ${
                            isTamu
                              ? "text-[#7B52E6] bg-purple-50 hover:bg-purple-100 border-purple-200/70"
                              : "text-[#1769E8] bg-blue-50 hover:bg-blue-100 border-blue-200/70"
                          }`}
                        >
                          <Eye className="w-3 h-3" />
                          <span>TTD</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SheetBody>
        <SheetFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onCloseLogSheet}
            className="w-full"
          >
            Tutup
          </Button>
        </SheetFooter>
      </Sheet>

      {/* Sheet Preview Tanda Tangan Digital (Anggota Terdaftar & Tamu) */}
      <Sheet
        isOpen={Boolean(signaturePreview)}
        onClose={onCloseSignaturePreview}
        size="sm"
      >
        <SheetHeader
          title={
            signaturePreview?.record?.tipe_pengunjung === "tamu" ||
            signaturePreview?.record?.siswa_id == null
              ? "Tanda Tangan Tamu"
              : "Tanda Tangan Anggota"
          }
          subtitle={
            signaturePreview?.record
              ? `${signaturePreview.record.nama} · ${signaturePreview.record.waktu?.slice(0, 16) || ""} WIB`
              : "Memuat tanda tangan digital..."
          }
          icon={<PenTool className="w-5 h-5 text-[#1769E8]" />}
          onClose={onCloseSignaturePreview}
        />
        <SheetBody className="space-y-3">
          {signaturePreview?.loading ? (
            <div className="py-10 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#1769E8]" />
              <p className="text-xs">Memuat tanda tangan...</p>
            </div>
          ) : signaturePreview?.error ? (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {signaturePreview.error}
            </div>
          ) : signaturePreview?.record ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-[#F5F8FF] border border-[#A9C9FF]/50 p-3 text-xs space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Nama</span>
                  <span className="font-semibold text-[#101C3B] text-right">
                    {signaturePreview.record.nama}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">
                    {signaturePreview.record.tipe_pengunjung === "tamu" ||
                    signaturePreview.record.siswa_id == null
                      ? "Status / Instansi"
                      : "Kelas / NIS"}
                  </span>
                  <span className="font-medium text-slate-800 text-right">
                    {signaturePreview.record.tipe_pengunjung === "tamu" ||
                    signaturePreview.record.siswa_id == null
                      ? signaturePreview.record.status_instansi ||
                        signaturePreview.record.kelas
                      : `${signaturePreview.record.kelas}${signaturePreview.record.nis && signaturePreview.record.nis !== "-" ? ` · ${signaturePreview.record.nis}` : ""}`}
                  </span>
                </div>
                {signaturePreview.record.kontak_tamu && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Kontak</span>
                    <span className="font-medium text-slate-800 text-right">
                      {signaturePreview.record.kontak_tamu}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Keperluan</span>
                  <span className="font-medium text-[#1769E8] text-right">
                    {signaturePreview.record.keperluan}
                  </span>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col items-center justify-center min-h-[150px] gap-2">
                {signaturePreview.record.tanda_tangan_tamu ? (
                  <>
                    <img
                      src={signaturePreview.record.tanda_tangan_tamu}
                      alt={`Tanda tangan ${signaturePreview.record.nama}`}
                      className="max-h-40 w-auto object-contain"
                    />
                    {signaturePreview.record.tipe_pengunjung !== "tamu" &&
                      signaturePreview.record.siswa_id != null && (
                        <span className="text-[10px] font-semibold text-slate-400">
                          Tanda tangan digital terdaftar anggota sekolah
                        </span>
                      )}
                  </>
                ) : (
                  <p className="text-xs text-slate-400">
                    Tanda tangan tidak tersedia.
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </SheetBody>
        <SheetFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onCloseSignaturePreview}
            className="w-full"
          >
            Tutup
          </Button>
        </SheetFooter>
      </Sheet>

      <LogoutConfirm isOpen={confirmLogout} onClose={onCloseLogout} />
    </>
  );
}
