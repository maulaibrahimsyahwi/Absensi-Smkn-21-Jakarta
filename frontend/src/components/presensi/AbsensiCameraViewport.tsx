import React from "react";
import Webcam from "react-webcam";
import { RefreshCw } from "lucide-react";
import FaceSilhouetteGuide from "../FaceSilhouetteGuide";
import permissionCameraImg from "../../assets/permission-camera.webp";
import { ABSENSI_UI_CLASSES } from "./absensiHarianTypes";

export interface AbsensiCameraViewportProps {
  webcamRef: React.RefObject<Webcam | null>;
  camError: string | null;
  onCameraError: (err: string | DOMException) => void;
  onGoBack: () => void;
  isFaceDetected: boolean;
  countdown: number;
  loading: boolean;
  isLiveVerified: boolean;
  eyeState: string;
  isOfflineFallback: boolean;
  livenessHint: { kind: string; message: string } | null;
}

export default function AbsensiCameraViewport({
  webcamRef,
  camError,
  onCameraError,
  onGoBack,
  isFaceDetected,
  countdown,
  loading,
  isLiveVerified,
  eyeState,
  isOfflineFallback,
  livenessHint,
}: AbsensiCameraViewportProps): React.JSX.Element {
  const { btnPrimary, btnOutline, cardCls } = ABSENSI_UI_CLASSES;

  if (camError) {
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#F3F7FF] p-4 overflow-y-auto">
        <div className={`${cardCls} text-center`}>
          <div className="flex justify-center">
            <img
              src={permissionCameraImg}
              alt="Ilustrasi kamera tidak dapat diakses"
              className="mx-auto h-36 sm:h-44 w-auto object-contain select-none pointer-events-none"
            />
          </div>
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFEFF2] px-3 py-1 text-xs font-bold text-rose-700">
              Izin Kamera Diperlukan
            </span>
            <h2 className="text-xl font-extrabold tracking-tight text-[#172554]">
              Kamera Tidak Dapat Diakses
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              {camError}. Pastikan izin kamera sudah diaktifkan pada browser
              lalu muat ulang halaman.
            </p>
          </div>
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className={btnPrimary}
            >
              <RefreshCw className="h-4 w-4" />
              <span>Muat Ulang Halaman</span>
            </button>
            <button type="button" onClick={onGoBack} className={btnOutline}>
              <span>Kembali</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* 1. Kamera Fullscreen Memenuhi Layar */}
      <Webcam
        audio={false}
        ref={webcamRef}
        mirrored={false}
        screenshotFormat="image/jpeg"
        onUserMediaError={onCameraError}
        videoConstraints={{
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 720 },
        }}
        className="h-full w-full -scale-x-100 object-cover"
      />

      {/* 2. Garis Laser Pemindai Animasi */}
      {!isLiveVerified && !loading && <div className="scanner-line"></div>}

      {/* 3. Presisi Siluet Kontur Wajah Manusia */}
      <FaceSilhouetteGuide
        isDetected={isFaceDetected}
        theme="blue"
        countdown={countdown}
        loading={loading}
        isLiveVerified={isLiveVerified}
        eyeState={eyeState}
        isOfflineFallback={isOfflineFallback}
        hint={livenessHint}
      />
    </>
  );
}
