import React from "react";
import { Bell, FileText, Loader2 } from "lucide-react";
import type { LiburEvent } from "../../types/libur";
import { Notice } from "./PortalSiswaPrimitives";
import {
  PORTAL_OUTLINE_BTN,
  PORTAL_SOLID_BTN,
  type AlumniExpiryInfo,
  type PersonalDataResponse,
  type PushSubscriptionStatus,
} from "./portalSiswaTypes";

export interface PortalSiswaNoticesProps {
  isAlumni: boolean;
  alumniExpInfo: AlumniExpiryInfo | null;
  isBiometricRegistered: boolean;
  hasSignature: boolean;
  statusHariIni?: PersonalDataResponse["status_hari_ini"];
  pushStatus: PushSubscriptionStatus;
  dismissedPushBanner: boolean;
  subscribingPush: boolean;
  onOpenSignModal: () => void;
  onPreviewSurat: (event: LiburEvent) => void;
  onDismissPushBanner: () => void;
  onEnablePush: () => void;
}

export default function PortalSiswaNotices({
  isAlumni,
  alumniExpInfo,
  isBiometricRegistered,
  hasSignature,
  statusHariIni,
  pushStatus,
  dismissedPushBanner,
  subscribingPush,
  onOpenSignModal,
  onPreviewSurat,
  onDismissPushBanner,
  onEnablePush,
}: PortalSiswaNoticesProps): React.JSX.Element | null {
  const showNotices =
    isAlumni ||
    (!isBiometricRegistered && !isAlumni) ||
    (!hasSignature && !isAlumni) ||
    statusHariIni?.is_holiday ||
    statusHariIni?.is_special_school_day ||
    (pushStatus === "unsubscribed" && !dismissedPushBanner);

  if (!showNotices) return null;

  return (
    <div className="relative z-20 space-y-2.5">
      {isAlumni && (
        <Notice
          dot="bg-amber-500"
          title="Alumni / telah lulus"
          tag={
            alumniExpInfo
              ? `${alumniExpInfo.sisaHari} hari tersisa (s/d ${alumniExpInfo.tanggalKadaluarsa})`
              : undefined
          }
        >
          Akun alumni aktif selama <strong>3 bulan (90 hari)</strong> untuk
          melihat arsip presensi, riwayat izin, dan catatan kedisiplinan sebelum
          akun dihapus otomatis.
        </Notice>
      )}

      {!isBiometricRegistered && !isAlumni && (
        <Notice dot="bg-rose-500" title="Biometrik wajah belum terdaftar">
          Akun belum memiliki rekaman biometrik wajah. Hubungi{" "}
          <strong>Admin atau Petugas Tata Usaha</strong> untuk aktivasi.
        </Notice>
      )}

      {!hasSignature && !isAlumni && (
        <Notice
          dot="bg-amber-500"
          title="Tanda tangan digital belum dibuat"
          tag="Wajib"
          action={
            <button
              type="button"
              onClick={onOpenSignModal}
              className={PORTAL_SOLID_BTN}
            >
              Buat sekarang
            </button>
          }
        >
          Dibutuhkan untuk pengajuan surat izin/sakit dan administrasi resmi.
        </Notice>
      )}

      {statusHariIni?.is_holiday && (
        <Notice
          dot="bg-rose-500"
          title={statusHariIni.holiday_event?.nama || "Hari libur sekolah"}
          tag={
            statusHariIni.holiday_event?.kategori === "libur_semester"
              ? "Libur semester"
              : "Libur resmi"
          }
          action={
            statusHariIni.holiday_event?.lampiran_surat ? (
              <button
                type="button"
                onClick={() => onPreviewSurat(statusHariIni.holiday_event!)}
                className={PORTAL_OUTLINE_BTN}
              >
                <FileText className="w-3.5 h-3.5" />
                Surat edaran
              </button>
            ) : undefined
          }
        >
          {statusHariIni.message ||
            "Kegiatan sekolah dan presensi harian hari ini libur."}
        </Notice>
      )}

      {statusHariIni?.is_special_school_day && (
        <Notice
          dot="bg-amber-500"
          title={`Wajib hadir: ${statusHariIni.holiday_event?.nama || "Kegiatan khusus sekolah"}`}
          tag="Masuk khusus"
          action={
            statusHariIni.holiday_event?.lampiran_surat ? (
              <button
                type="button"
                onClick={() => onPreviewSurat(statusHariIni.holiday_event!)}
                className={PORTAL_OUTLINE_BTN}
              >
                <FileText className="w-3.5 h-3.5" />
                Surat edaran
              </button>
            ) : undefined
          }
        >
          {statusHariIni.holiday_event?.keterangan ||
            "Hari masuk khusus sekolah. Siswa wajib melakukan presensi."}
        </Notice>
      )}

      {pushStatus === "unsubscribed" && !dismissedPushBanner && (
        <Notice
          dot="bg-[#2563EB]"
          title="Pengingat notifikasi belum aktif"
          action={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onDismissPushBanner}
                className="rounded-full bg-[#F1F5F9] hover:bg-slate-200/80 px-3.5 py-2 text-xs font-bold text-slate-600 transition-colors cursor-pointer"
              >
                Nanti
              </button>
              <button
                type="button"
                onClick={onEnablePush}
                disabled={subscribingPush}
                className={`${PORTAL_SOLID_BTN} h-9 px-4 py-1.5 disabled:opacity-50`}
              >
                {subscribingPush ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Bell className="w-3.5 h-3.5" />
                )}
                <span>{subscribingPush ? "Mengaktifkan..." : "Aktifkan"}</span>
              </button>
            </div>
          }
        >
          Aktifkan agar pengingat presensi pagi dan pembaruan status surat izin
          muncul langsung di perangkat Anda.
        </Notice>
      )}
    </div>
  );
}
