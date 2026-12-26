import React from "react";
import { PenLine } from "lucide-react";
import type { HolidayStatusResponse } from "../../types/libur";
import { PIKET_OUTLINE_BTN, PIKET_SOLID_BTN } from "./portalPiketTypes";

interface PiketNoticeProps {
  dot: string;
  title: React.ReactNode;
  tag?: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}

function PiketNotice({
  dot,
  title,
  children,
  action,
}: PiketNoticeProps): React.JSX.Element {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-white/95 rounded-[20px] px-4 py-3.5 bg-white/95 shadow-[0_8px_24px_rgba(37,99,235,0.06)]">
      <div className="flex items-start gap-3 min-w-0">
        <span
          className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${dot}`}
          aria-hidden
        />
        <div className="min-w-0">
          <p className="text-sm font-bold text-[#172554]">{title}</p>
          {children && (
            <div className="mt-0.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
              {children}
            </div>
          )}
        </div>
      </div>
      {action && <div className="shrink-0 pl-5 sm:pl-0">{action}</div>}
    </div>
  );
}

export interface PortalPiketNoticesProps {
  hasSignature: boolean;
  liburStatus: HolidayStatusResponse | null;
  onOpenSignatureModal: () => void;
  onPreviewSurat: (event: any) => void;
}

export default function PortalPiketNotices({
  hasSignature,
  liburStatus,
  onOpenSignatureModal,
  onPreviewSurat,
}: PortalPiketNoticesProps): React.JSX.Element | null {
  const showNotices =
    !hasSignature ||
    liburStatus?.is_holiday ||
    liburStatus?.is_special_school_day;

  if (!showNotices) return null;

  return (
    <div className="relative z-20 space-y-2.5">
      {!hasSignature && (
        <PiketNotice
          dot="bg-amber-500"
          title="Tanda tangan digital belum tersedia"
          tag="Wajib"
          action={
            <button
              type="button"
              onClick={onOpenSignatureModal}
              className={PIKET_SOLID_BTN}
            >
              <PenLine className="w-3.5 h-3.5" />
              Buat tanda tangan
            </button>
          }
        >
          Setiap surat izin masuk dan meninggalkan kelas wajib ditandatangani
          Guru Piket agar penerbitan slip sah.
        </PiketNotice>
      )}

      {liburStatus?.is_holiday && (
        <PiketNotice
          dot="bg-rose-500"
          title={liburStatus.holiday_event?.nama || "Hari libur sekolah"}
          tag={
            liburStatus.holiday_event?.kategori === "libur_semester"
              ? "Libur semester"
              : "Libur resmi"
          }
          action={
            liburStatus.holiday_event?.lampiran_surat ? (
              <button
                type="button"
                onClick={() => onPreviewSurat(liburStatus.holiday_event)}
                className={PIKET_OUTLINE_BTN}
              >
                Surat edaran
              </button>
            ) : undefined
          }
        >
          {liburStatus.message ||
            "Kegiatan sekolah dan presensi harian hari ini libur."}
        </PiketNotice>
      )}

      {liburStatus?.is_special_school_day && (
        <PiketNotice
          dot="bg-amber-500"
          title={`Wajib hadir: ${liburStatus.holiday_event?.nama || "Kegiatan khusus sekolah"}`}
          tag="Masuk khusus"
          action={
            liburStatus.holiday_event?.lampiran_surat ? (
              <button
                type="button"
                onClick={() => onPreviewSurat(liburStatus.holiday_event)}
                className={PIKET_OUTLINE_BTN}
              >
                Surat edaran
              </button>
            ) : undefined
          }
        >
          {liburStatus.holiday_event?.keterangan ||
            "Hari masuk khusus sekolah. Siswa dan guru diwajibkan hadir."}
        </PiketNotice>
      )}
    </div>
  );
}
