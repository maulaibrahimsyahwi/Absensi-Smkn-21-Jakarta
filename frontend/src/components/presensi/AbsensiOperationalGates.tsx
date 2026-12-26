import React from "react";
import { Link } from "react-router-dom";
import { FileText, CheckCircle2 } from "lucide-react";
import { GradCapBadgeIcon } from "../ui/ThemeIcons";
import ModalPreviewSuratEdaran from "../libur/ModalPreviewSuratEdaran";
import holidayAbsensiImg from "../../assets/holiday absensi.webp";
import belumWaktunyaImg from "../../assets/belum-waktunya.webp";
import {
  ABSENSI_UI_CLASSES,
  type AttendanceTodayResponse,
} from "./absensiHarianTypes";

export interface AbsensiHolidayGateProps {
  attendanceToday: AttendanceTodayResponse | null;
  isHoliday: boolean;
  showSuratPreview: boolean;
  onOpenSuratPreview: () => void;
  onCloseSuratPreview: () => void;
  onGoBack: () => void;
}

export function AbsensiHolidayGate({
  attendanceToday,
  isHoliday,
  showSuratPreview,
  onOpenSuratPreview,
  onCloseSuratPreview,
  onGoBack,
}: AbsensiHolidayGateProps): React.JSX.Element {
  const { btnPrimary } = ABSENSI_UI_CLASSES;
  const namaHariIni =
    attendanceToday?.hari ||
    new Date().toLocaleDateString("id-ID", { weekday: "long" });

  return (
    <div className="fixed inset-0 w-screen h-dvh bg-[#F3F7FF] flex items-center justify-center p-4 overflow-y-auto select-none z-50">
      <div className="max-w-xl w-full p-6 sm:p-8 text-center space-y-5 my-auto animate-in fade-in duration-200">
        {/* Ilustrasi Hari Libur Presensi di Tengah */}
        <div className="flex justify-center">
          <img
            src={holidayAbsensiImg}
            alt="Ilustrasi Hari Libur Presensi"
            className="mx-auto h-56 sm:h-64 w-auto object-contain select-none pointer-events-none"
          />
        </div>

        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#172554]">
            {isHoliday
              ? attendanceToday?.holiday_name || "Hari Libur Sekolah"
              : `Hari Libur Akhir Pekan (${namaHariIni})`}
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            {isHoliday
              ? attendanceToday?.message ||
                attendanceToday?.holiday_info?.keterangan ||
                "Presensi harian hari ini libur sesuai kalender sekolah."
              : "Presensi harian SMKN 21 Jakarta berlaku pada hari sekolah aktif (Senin–Jumat)."}
          </p>
          <p className="text-xs text-slate-500">
            {isHoliday
              ? "Siswa tidak perlu melakukan scan presensi kehadiran hari ini."
              : "Presensi kehadiran akan dibuka kembali pada hari Senin pukul 05:00 WIB."}
          </p>
        </div>

        <div className="pt-1 space-y-2.5">
          {attendanceToday?.holiday_info?.lampiran_surat && (
            <button
              type="button"
              onClick={onOpenSuratPreview}
              className="press w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 bg-[#EEF5FF] hover:bg-[#DCEAFE] text-[#2563EB] font-bold rounded-full transition text-xs cursor-pointer"
            >
              <FileText className="h-4 w-4 text-[#2563EB]" />
              <span>Lihat Surat Edaran Resmi</span>
            </button>
          )}
          <button type="button" onClick={onGoBack} className={btnPrimary}>
            <span>Kembali</span>
          </button>
        </div>
      </div>

      <ModalPreviewSuratEdaran
        isOpen={showSuratPreview}
        onClose={onCloseSuratPreview}
        suratData={attendanceToday?.holiday_info ?? null}
      />
    </div>
  );
}

export interface AbsensiAlumniGateProps {
  userNama?: string;
}

export function AbsensiAlumniGate({
  userNama,
}: AbsensiAlumniGateProps): React.JSX.Element {
  const { panelCls, cardCls, btnPrimary } = ABSENSI_UI_CLASSES;

  return (
    <div className={`${panelCls} z-50`}>
      <div className={`${cardCls} text-center`}>
        <div className="mx-auto flex justify-center">
          <GradCapBadgeIcon className="h-14 w-14" />
        </div>
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF7E8] px-3 py-1 text-xs font-bold text-amber-700">
            Status Alumni / Lulus
          </span>
          <h2 className="text-xl font-extrabold tracking-tight text-[#172554]">
            Akses Presensi Tidak Tersedia
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            Halo, <strong className="font-bold text-[#172554]">{userNama}</strong>
            . Akun Anda telah berstatus Alumni SMKN 21 Jakarta sehingga tidak
            lagi memiliki kewajiban presensi harian.
          </p>
        </div>
        <Link to="/portal-siswa" className={btnPrimary}>
          <span>Kembali ke Portal Siswa</span>
        </Link>
      </div>
    </div>
  );
}

export interface AbsensiAlreadyAttendedOverlayProps {
  userNama?: string;
  userKelas?: string;
  attendanceToday: AttendanceTodayResponse;
  isSpecialSchoolDay: boolean;
  onGoBack: () => void;
}

export function AbsensiAlreadyAttendedOverlay({
  userNama,
  userKelas,
  attendanceToday,
  isSpecialSchoolDay,
  onGoBack,
}: AbsensiAlreadyAttendedOverlayProps): React.JSX.Element {
  const { panelCls, cardCls, dlCls, dlRowCls, btnPrimary } = ABSENSI_UI_CLASSES;
  const isLate = String(attendanceToday.data?.status || "")
    .toLowerCase()
    .includes("terlambat");

  return (
    <div className={`${panelCls} z-50`}>
      <div className={cardCls}>
        <div className="text-center space-y-2.5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-200/80 bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-7 w-7" />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-xs font-semibold text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {isSpecialSchoolDay
              ? "Masuk Khusus · Presensi Tercatat"
              : "Sudah Presensi Hari Ini"}
          </span>

          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Presensi Berhasil Tercatat
          </h2>

          <p className="text-sm leading-relaxed text-slate-600">
            Halo,{" "}
            <strong className="font-semibold text-slate-900">
              {userNama || "Siswa SMKN 21"}
            </strong>
            . Kehadiran harian Anda untuk hari ini sudah tersimpan di sistem.
          </p>
        </div>

        <dl className={dlCls}>
          <div className={dlRowCls}>
            <dt className="text-slate-500">Siswa / Kelas</dt>
            <dd className="text-right font-semibold text-slate-900">
              {userNama || attendanceToday.data?.nama}
              {userKelas ? (
                <span className="ml-1.5 font-normal text-slate-500">
                  ({userKelas})
                </span>
              ) : null}
            </dd>
          </div>
          <div className={dlRowCls}>
            <dt className="text-slate-500">Waktu Presensi</dt>
            <dd className="font-semibold tabular-nums text-slate-900">
              {(attendanceToday.data?.waktu || "-").replace(/\s*WIB$/i, "")} WIB
            </dd>
          </div>
          <div className={dlRowCls}>
            <dt className="text-slate-500">Status Kehadiran</dt>
            <dd>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                  isLate
                    ? "border-amber-200 bg-amber-50 text-amber-700"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isLate ? "bg-amber-500" : "bg-emerald-500"
                  }`}
                />
                {attendanceToday.data?.status || "Hadir"}
              </span>
            </dd>
          </div>
          {isSpecialSchoolDay && attendanceToday.holiday_name && (
            <div className={dlRowCls}>
              <dt className="text-slate-500">Agenda Khusus</dt>
              <dd className="text-right font-semibold text-amber-700">
                {attendanceToday.holiday_name}
              </dd>
            </div>
          )}
        </dl>

        <div className="space-y-2 pt-1">
          <button type="button" onClick={onGoBack} className={btnPrimary}>
            <span>Kembali ke Portal</span>
          </button>
          <p className="text-center text-[11px] text-slate-400">
            Presensi harian hanya dapat dilakukan sekali dalam sehari.
          </p>
        </div>
      </div>
    </div>
  );
}

export interface AbsensiNotOpenOverlayProps {
  jamBukaLabel: string;
  jamBatasLabel: string;
  currentTime: string;
  onGoBack: () => void;
}

export function AbsensiNotOpenOverlay({
  jamBukaLabel,
  jamBatasLabel,
  currentTime,
  onGoBack,
}: AbsensiNotOpenOverlayProps): React.JSX.Element {
  const { panelCls, cardCls, dlCls, dlRowCls, btnPrimary } = ABSENSI_UI_CLASSES;

  return (
    <div className={`${panelCls} z-50`}>
      <div className={cardCls}>
        <div className="text-center space-y-2.5">
          <img
            src={belumWaktunyaImg}
            alt="Presensi belum dibuka"
            className="mx-auto h-32 w-32 sm:h-36 sm:w-36 object-contain select-none pointer-events-none"
          />
          <h2 className="text-xl font-extrabold tracking-tight text-[#172554]">
            Dibuka Pukul {jamBukaLabel} WIB
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            Presensi harian SMKN 21 Jakarta dibuka mulai pukul{" "}
            <strong className="font-semibold text-slate-900">
              {jamBukaLabel} WIB
            </strong>{" "}
            sampai{" "}
            <strong className="font-semibold text-slate-900">
              {jamBatasLabel} WIB
            </strong>{" "}
            (Tepat Waktu).
          </p>
        </div>

        <dl className={dlCls}>
          <div className={dlRowCls}>
            <dt className="text-slate-500">Waktu Saat Ini</dt>
            <dd className="font-semibold tabular-nums text-slate-900">
              {currentTime || "00:00 WIB"}
            </dd>
          </div>
          <div className={dlRowCls}>
            <dt className="text-slate-500">Jadwal Presensi</dt>
            <dd className="font-semibold tabular-nums text-slate-900">
              {jamBukaLabel} – {jamBatasLabel} WIB
            </dd>
          </div>
          <div className={dlRowCls}>
            <dt className="text-slate-500">Status</dt>
            <dd className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              Belum Waktunya
            </dd>
          </div>
        </dl>

        <button type="button" onClick={onGoBack} className={btnPrimary}>
          <span>Kembali ke Portal</span>
        </button>
      </div>
    </div>
  );
}
