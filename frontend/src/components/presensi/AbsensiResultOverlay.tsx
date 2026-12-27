import React from "react";
import { Loader2 } from "lucide-react";
import presensiBerhasilImg from "../../assets/kunjungan berhasil dicatat.webp";
import presensiTerlambatImg from "../../assets/belum-waktunya.webp";
import presensiGagalImg from "../../assets/permission-camera.webp";
import permissionOutsideImg from "../../assets/permission-outside.webp";
import permissionLocationImg from "../../assets/permission-location.webp";
import {
  RESULT_TONES,
  resolveResultToneKey,
  type AttendanceErrorType,
  type AttendanceResult,
} from "./absensiHarianTypes";

function inferErrorType(result: AttendanceResult): AttendanceErrorType {
  if (result.errorType) return result.errorType;
  const msg = (result.message || "").toLowerCase();
  if (/jam.*selisih|jam hp|jam perangkat|waktu otomatis|ntp/.test(msg)) {
    return "time_tampered";
  }
  if (/di luar area|luar lingkungan|luar kawasan|luar wilayah/.test(msg)) {
    return "outside_school";
  }
  if (
    /lokasi palsu|fake gps|mock|akses lokasi|akurasi gps|sinyal gps|gps terlalu lemah|sinyal lokasi|sensor gps|koordinat/.test(
      msg,
    )
  ) {
    return "location";
  }
  return "face_mismatch";
}

function resolveResultIllustration(result: AttendanceResult | null): {
  src: string;
  alt: string;
} {
  if (!result) {
    return {
      src: presensiBerhasilImg,
      alt: "Ilustrasi presensi berhasil tercatat tepat waktu",
    };
  }

  const toneKey = resolveResultToneKey(result);
  if (toneKey === "emerald") {
    return {
      src: presensiBerhasilImg,
      alt: "Ilustrasi presensi berhasil tercatat tepat waktu",
    };
  }
  if (toneKey === "amber") {
    return {
      src: presensiTerlambatImg,
      alt: "Ilustrasi presensi terlambat atau tersimpan pada buffer offline",
    };
  }

  const errType = inferErrorType(result);
  if (errType === "outside_school") {
    return {
      src: permissionOutsideImg,
      alt: "Ilustrasi lokasi berada di luar lingkungan SMKN 21",
    };
  }
  if (errType === "location") {
    return {
      src: permissionLocationImg,
      alt: "Ilustrasi lokasi atau GPS tidak valid",
    };
  }
  if (errType === "time_tampered") {
    return {
      src: presensiTerlambatImg,
      alt: "Ilustrasi jam perangkat tidak sesuai waktu server",
    };
  }
  return {
    src: presensiGagalImg,
    alt: "Ilustrasi pemindaian wajah belum berhasil",
  };
}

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
  const resultIllustration = resolveResultIllustration(result);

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
            <div className="flex justify-center">
              <img
                src={resultIllustration.src}
                alt={resultIllustration.alt}
                className="mx-auto h-32 sm:h-40 w-auto object-contain select-none pointer-events-none"
              />
            </div>

            {/* Nama siswa (hanya tampil bila identitas siswa diketahui) */}
            {result.nama && (
              <h1 className="max-w-full truncate px-2 text-2xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-4xl">
                {result.nama}
              </h1>
            )}

            {/* Status, kelas & waktu */}
            {(result.success || result.kelas || result.waktuAbsen) && (
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold tabular-nums sm:text-sm">
                {result.success && (
                  <span
                    className={`rounded-xl border px-3 py-1 font-bold ${resultTone.badge}`}
                  >
                    {result.isOfflineBuffer
                      ? "Buffer Offline Kiosk"
                      : result.statusKehadiran || "Tepat Waktu"}
                  </span>
                )}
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

            {/* Keterangan utama */}
            <p
              className={
                result.success
                  ? "mx-auto max-w-md text-sm leading-relaxed text-slate-600"
                  : "mx-auto max-w-md text-base font-semibold leading-relaxed text-slate-800 sm:text-lg"
              }
            >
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
