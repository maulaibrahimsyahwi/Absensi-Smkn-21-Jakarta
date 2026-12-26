import React from "react";
import { Loader2, CheckCircle2, Clock, AlertTriangle } from "lucide-react";
import {
  RESULT_TONES,
  resolveResultToneKey,
  type AttendanceResult,
} from "./absensiHarianTypes";

export interface AbsensiResultOverlayProps {
  loading: boolean;
  result: AttendanceResult | null;
}

export default function AbsensiResultOverlay({
  loading,
  result,
}: AbsensiResultOverlayProps): React.JSX.Element | null {
  const resultToneKey = resolveResultToneKey(result);
  const resultTone = RESULT_TONES[resultToneKey];

  return (
    <>
      {/* 5. Memverifikasi */}
      {loading && (
        <div
          role="status"
          className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/70 p-4 text-center text-white"
        >
          <Loader2 className="h-9 w-9 animate-spin text-white sm:h-10 sm:w-10" />
          <span className="text-sm font-medium sm:text-base">
            Mencocokkan wajah...
          </span>
        </div>
      )}

      {/* 6. Kartu hasil kiosk (terbaca dari 3–5 meter, selaras tema SMKN 21) */}
      {result && (
        <div
          role="status"
          aria-live="assertive"
          className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-slate-900/75 backdrop-blur-xs p-4 animate-in fade-in duration-150 sm:p-6"
        >
          <div className="flex w-full max-w-lg flex-col items-center gap-4 rounded-2xl border border-slate-200/90 bg-white p-6 text-center shadow-xl sm:max-w-xl sm:p-8">
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-2xl border ${resultTone.iconWrap}`}
            >
              {resultToneKey === "emerald" ? (
                <CheckCircle2 className="h-7 w-7" />
              ) : resultToneKey === "amber" ? (
                <Clock className="h-7 w-7" />
              ) : (
                <AlertTriangle className="h-7 w-7" />
              )}
            </div>

            {/* Status Pill */}
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-bold sm:text-sm ${resultTone.badge}`}
            >
              <span className={`h-2 w-2 rounded-full ${resultTone.dot}`} />
              {result.isOfflineBuffer
                ? "Buffer Offline Kiosk"
                : result.success
                  ? result.statusKehadiran || "Tepat Waktu"
                  : "Presensi Gagal"}
            </span>

            {/* Nama */}
            <h1 className="max-w-full truncate px-2 text-2xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-4xl">
              {result.nama ||
                (result.success ? "Siswa SMKN 21" : "Tidak Teridentifikasi")}
            </h1>

            {/* Kelas & waktu */}
            {(result.kelas || result.waktuAbsen) && (
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold tabular-nums sm:text-sm">
                {result.kelas && (
                  <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 text-slate-700">
                    Kelas {result.kelas}
                  </span>
                )}
                {result.waktuAbsen && (
                  <span className="rounded-xl border border-blue-100 bg-blue-50 px-3 py-1 text-blue-700">
                    {result.waktuAbsen} WIB
                  </span>
                )}
              </div>
            )}

            {/* Keterangan */}
            <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-600">
              {result.message}
            </p>

            {result.is_medical_exempt && (
              <p className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Pengecualian medis biometrik aktif
              </p>
            )}

            {result.is_flagged_proxy && (
              <p className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                {result.proxy_note || "Peringatan: 1 HP terdeteksi bergantian"}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
