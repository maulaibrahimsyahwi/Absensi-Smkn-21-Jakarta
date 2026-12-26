import React from "react";

export interface FaceSilhouetteGuideProps {
  isDetected?: boolean;
  theme?: "blue" | "emerald";
  countdown?: number | null;
  loading?: boolean;
  isLiveVerified?: boolean;
  eyeState?: "UNKNOWN" | "OPEN" | "CLOSED" | string;
  progress?: number;
  isOfflineFallback?: boolean;
  /** Petunjuk dari server (silau, gambar buram, wajah tidak cocok, offline). Mengalahkan petunjuk "berkedip". */
  hint?: { kind: string; message: string } | null;
}

export default function FaceSilhouetteGuide({
  isDetected = false,
  theme = "blue",
  countdown = null,
  loading = false,
  isLiveVerified = false,
  eyeState = "UNKNOWN",
  progress,
  isOfflineFallback = false,
  hint = null,
}: FaceSilhouetteGuideProps) {
  const isBlue = theme === "blue";

  // Hirarki warna ring (di atas video kamera, jadi harus kontras tinggi):
  // 1. Live Verified            -> hijau
  // 2. Mata terpejam            -> kuning
  // 3. Wajah terdeteksi         -> putih solid (tema biru) / hijau muda (tema emerald)
  // 4. Standby / mencari wajah  -> putih pudar putus-putus
  let activeColor = "rgba(255, 255, 255, 0.5)";
  let strokeDash = "12 8";
  let strokeWidth = "2.5";

  if (isLiveVerified) {
    activeColor = "#34d399";
    strokeDash = "none";
    strokeWidth = "3.5";
  } else if (isDetected) {
    strokeDash = "none";
    strokeWidth = "3.5";
    if (hint) {
      activeColor = hint.kind === "mismatch" ? "#fb7185" : "#fbbf24";
    } else if (eyeState === "CLOSED") {
      activeColor = "#fbbf24";
    } else {
      activeColor = isBlue ? "#ffffff" : "#34d399";
    }
  }

  // Kalkulasi progress lingkaran countdown (radius = 44)
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const computedProgress =
    progress !== undefined
      ? progress
      : countdown !== null
        ? Math.max(0, Math.min(1, (4 - countdown) / 3))
        : 0;
  const strokeDashoffset = circumference * (1 - computedProgress);

  // Chip petunjuk: satu bentuk, hanya titik status yang berbeda
  const promptCls =
    "inline-flex items-center gap-2 rounded-md border border-white/15 bg-black/70 px-3.5 py-2 text-xs font-medium text-white sm:text-sm";

  const hintDot = hint?.kind === "mismatch" ? "bg-rose-400" : "bg-amber-400";

  const prompt = isLiveVerified
    ? { dot: "bg-emerald-400", text: "Wajah teridentifikasi" }
    : hint
      ? { dot: hintDot, text: hint.message }
      : !isDetected
        ? { dot: "bg-white/40", text: "Arahkan wajah ke dalam siluet" }
        : isOfflineFallback
          ? { dot: "bg-amber-400", text: "Mode offline: tahan posisi wajah" }
          : eyeState === "CLOSED"
            ? { dot: "bg-amber-400", text: "Buka mata Anda kembali" }
            : { dot: "bg-white", text: "Silakan berkedip" };

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex select-none items-center justify-center px-4">
      <div className="relative flex flex-col items-center justify-center">
        {/* Siluet wajah, proporsional untuk tablet landscape 10" dan HP */}
        <svg
          viewBox="0 0 380 500"
          role="img"
          aria-label="Siluet panduan posisi wajah"
          className={`h-auto max-h-[58dvh] w-[82vw] max-w-[320px] transition-all duration-300 sm:max-h-[62dvh] sm:max-w-[380px] lg:max-w-[420px] ${
            isDetected ? "scale-100 opacity-100" : "scale-[0.98] opacity-80"
          }`}
          style={{ filter: "drop-shadow(0 2px 10px rgba(0,0,0,0.45))" }}
        >
          <path
            d="M 190 32
               C 275 32, 332 85, 332 178
               C 332 268, 298 348, 248 402
               C 220 432, 206 442, 190 442
               C 174 442, 160 432, 132 402
               C 82 348, 48 268, 48 178
               C 48 85, 105 32, 190 32 Z"
            fill="none"
            stroke={activeColor}
            strokeWidth={strokeWidth}
            strokeDasharray={strokeDash}
            strokeLinecap="round"
            className="transition-all duration-300"
          />
        </svg>

        {/* Hitung mundur dengan ring progres */}
        {isDetected && isLiveVerified && countdown !== null && !loading && (
          <div className="pointer-events-none absolute top-[38%] flex flex-col items-center justify-center animate-in zoom-in-95 duration-200">
            <div className="relative flex items-center justify-center">
              <svg
                className="h-24 w-24 -rotate-90 transform sm:h-28 sm:w-28"
                viewBox="0 0 100 100"
                aria-hidden="true"
              >
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.25)"
                  strokeWidth="5"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="5"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  className="transition-all duration-300 ease-out"
                />
              </svg>

              <div className="absolute inset-3 flex items-center justify-center rounded-full bg-white text-3xl font-semibold tabular-nums text-slate-900 sm:text-4xl">
                {countdown}
              </div>
            </div>
          </div>
        )}

        {/* Petunjuk di atas siluet (live region) */}
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute inset-x-0 -top-10 z-20 px-4 text-center sm:-top-12"
        >
          <span className={`${promptCls} max-w-full text-left`}>
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${prompt.dot}`} />
            <span>{prompt.text}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
