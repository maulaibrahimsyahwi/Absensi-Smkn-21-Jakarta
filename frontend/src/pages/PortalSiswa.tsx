import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import {
  DocPillIcon,
  GradCapBadgeIcon,
  ShieldAlertPillIcon,
} from "../components/siswa/StudentIcons";
import SignaturePadModal from "../components/SignaturePadModal";
import ProfileModal from "../components/ProfileModal";
import LogoutConfirm from "../components/common/LogoutConfirm";
import ToastNotification from "../components/common/ToastNotification";
import StudentTopHeader from "../components/siswa/StudentTopHeader";
import ModalPreviewSuratEdaran from "../components/libur/ModalPreviewSuratEdaran";
import KetuaKelasCard from "../components/siswa/KetuaKelasCard";
import { PortalSiswaSkeleton } from "../components/siswa/PortalSiswaPrimitives";
import PortalSiswaNotices from "../components/siswa/PortalSiswaNotices";
import PortalSiswaAttendanceSection from "../components/siswa/PortalSiswaAttendanceSection";
import PortalSiswaPklCards from "../components/siswa/PortalSiswaPklCards";
import PortalSiswaDisciplineCard from "../components/siswa/PortalSiswaDisciplineCard";
import PortalSiswaDisciplineSheets from "../components/siswa/PortalSiswaDisciplineSheets";
import PortalSiswaIzinCard from "../components/siswa/PortalSiswaIzinCard";
import { PORTAL_OUTLINE_BTN } from "../components/siswa/portalSiswaTypes";
import { usePortalSiswaData } from "../hooks/usePortalSiswaData";
import type { Pelanggaran } from "../types/pelanggaran";
import type { LiburEvent } from "../types/libur";
import studentHeroSkyImg from "../assets/student-hero-sky.webp";
import studentHeroMaleImg from "../assets/student-hero-male.webp";
import studentHeroFemaleImg from "../assets/student-hero-female.webp";

export default function PortalSiswa(): React.JSX.Element {
  const {
    user,
    loading,
    showInitialSkeleton,
    personalData,
    todayPresensi,
    pklStatus,
    pelanggaranList,
    notifikasiList,
    notification,
    setNotification,
    wibNow,
    stat,
    alpaCount,
    totalRecordedDays,
    attendancePct,
    isAlumni,
    hasSignature,
    alumniExpInfo,
    morningWindow,
    semesterLabel,
    totalPoinPelanggaran,
    totalPoinPrestasi,
    netPoinKedisiplinan,
    statusKedisiplinan,
    pushStatus,
    subscribingPush,
    dismissedPushBanner,
    dismissedNotifIds,
    fetchPersonalData,
    handleEnablePush,
    handleDismissPushBanner,
    handleDismissNotif,
    handleDismissAllNotif,
    handleSaveSignature,
    handleGoPresensi,
    handleGoIzin,
    handleNotifNavigate,
    handleNotifActionClick,
  } = usePortalSiswaData();

  const [isSignModalOpen, setIsSignModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [profileModalTab, setProfileModalTab] = useState("profil");
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [selectedPelanggaran, setSelectedPelanggaran] =
    useState<Pelanggaran | null>(null);
  const [showAllPelanggaranSheet, setShowAllPelanggaranSheet] = useState(false);
  const [previewSuratData, setPreviewSuratData] = useState<LiburEvent | null>(
    null,
  );

  const openProfile = (tab = "profil") => {
    setProfileModalTab(tab);
    setIsProfileModalOpen(true);
  };

  if (loading && !personalData) {
    return showInitialSkeleton ? (
      <PortalSiswaSkeleton />
    ) : (
      <div className="min-h-dvh w-full bg-[#F3F7FF]" />
    );
  }

  const isFemale = user?.jenis_kelamin === "Perempuan";
  const displayName =
    user?.nama || (isFemale ? "Siswi SMKN 21" : "Siswa SMKN 21");
  const firstName = displayName.trim().split(/\s+/)[0] || "Siswa";
  const heroStudentImg = isFemale ? studentHeroFemaleImg : studentHeroMaleImg;

  return (
    <div className="relative flex-1 w-full bg-[#F3F7FF] text-[#172554]">
      {/* Latar Langit & Gedung Sekolah SMKN 21 Menyatu Mulus ke #F3F7FF Tanpa Garis Pemisah */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-0 h-[370px] sm:h-[420px] lg:h-[450px] overflow-hidden select-none"
      >
        <img
          src={studentHeroSkyImg}
          alt=""
          className="h-full w-full object-cover object-top"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(243,247,255,0.01) 0%, rgba(243,247,255,0.08) 54%, rgba(243,247,255,0.78) 82%, #F3F7FF 100%)",
          }}
        />
      </div>

      {/* Top Header Terintegrasi di Atas Langit Hero */}
      <StudentTopHeader
        notifications={
          notifikasiList.length > 0
            ? notifikasiList
            : personalData?.riwayat_pengajuan || []
        }
        dismissedNotifIds={dismissedNotifIds}
        onDismissNotif={handleDismissNotif}
        onDismissAllNotif={handleDismissAllNotif}
        onNotifNavigate={handleNotifNavigate}
        onNotifActionClick={handleNotifActionClick}
        onOpenProfile={(tab = "profil") => openProfile(tab)}
        onRequestLogout={() => setConfirmLogoutOpen(true)}
      />

      <div className="relative z-10 w-full min-w-0 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-1 sm:pt-2 pb-28 lg:pb-10 space-y-5">
        <ToastNotification
          notification={notification}
          onClose={() => setNotification(null)}
        />

        {/* Hero Sambutan Siswa: Ilustrasi Pelajar Menempel Halus di Atas Kartu Kiri, Aksi Cepat di Kanan */}
        <section
          aria-label="Sambutan siswa"
          className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-4 pt-1 sm:pt-2 pb-0"
        >
          <div className="flex items-end gap-4 sm:gap-6 lg:gap-7 min-w-0">
            <button
              type="button"
              onClick={() => openProfile("profil")}
              title="Buka profil akun"
              className="relative shrink-0 w-32 h-32 sm:w-44 sm:h-40 lg:w-[205px] lg:h-[190px] -mb-5 sm:-mb-6 ml-0 sm:ml-2 flex items-end justify-center cursor-pointer group focus:outline-none"
            >
              <img
                src={heroStudentImg}
                alt={`Ilustrasi ${displayName}`}
                className="w-full h-full object-contain object-bottom drop-shadow-[0_12px_22px_rgba(37,99,235,0.13)] group-hover:-translate-y-0.5 transition-transform duration-200 select-none pointer-events-none"
              />
            </button>

            <div className="min-w-0 pb-3 sm:pb-5 space-y-2.5">
              <div>
                <h1 className="text-2xl sm:text-3xl lg:text-[36px] font-extrabold tracking-tight text-[#172554] leading-tight truncate">
                  Halo, {firstName}!
                </h1>
                <p className="text-xs sm:text-[15px] font-medium text-[#1E3A5F]/80 mt-1">
                  {isAlumni
                    ? "Arsip presensi dan catatan kedisiplinan Anda."
                    : "Semangat belajar dan raih prestasi hari ini!"}
                </p>
              </div>

              <div className="inline-flex items-center gap-2 rounded-full bg-white/95 border border-white px-4 py-1.5 text-xs sm:text-[13px] font-bold text-[#172554] shadow-[0_6px_18px_rgba(37,99,235,0.09)] tabular-nums">
                <GradCapBadgeIcon className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  NIS {user?.nis || "-"} · {user?.kelas || "Siswa"}
                  {isAlumni ? " · Alumni" : ""}
                </span>
              </div>
            </div>
          </div>

          {/* Pintasan Aksi Kanan (Khusus Desktop >= lg; HP & Tablet sudah tersedia di BottomNav) */}
          {!isAlumni && (
            <div className="hidden lg:flex flex-wrap items-center gap-2.5 pb-3 sm:pb-4 shrink-0">
              <button
                type="button"
                onClick={handleGoIzin}
                className={`${PORTAL_OUTLINE_BTN} ${!user?.terdaftar ? "opacity-65" : ""}`}
              >
                {user?.terdaftar ? (
                  <DocPillIcon className="w-4 h-4 shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>Ajukan Izin</span>
              </button>
              <Link to="/pelanggaran" className={PORTAL_OUTLINE_BTN}>
                <ShieldAlertPillIcon className="w-4 h-4 shrink-0" />
                <span>Kedisiplinan</span>
              </Link>
            </div>
          )}
        </section>

        {/* Pemberitahuan Kontekstual (Hanya tampil saat relevan) */}
        <PortalSiswaNotices
          isAlumni={isAlumni}
          alumniExpInfo={alumniExpInfo}
          isBiometricRegistered={Boolean(user?.terdaftar)}
          hasSignature={hasSignature}
          statusHariIni={personalData?.status_hari_ini}
          pushStatus={pushStatus}
          dismissedPushBanner={dismissedPushBanner}
          subscribingPush={subscribingPush}
          onOpenSignModal={() => setIsSignModalOpen(true)}
          onPreviewSurat={(event) => setPreviewSuratData(event)}
          onDismissPushBanner={handleDismissPushBanner}
          onEnablePush={handleEnablePush}
        />

        {/* Tata Letak Utama 2 Kolom Tanpa Sidebar */}
        <div className="relative z-20 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* KOLOM KIRI (7/12): Status Presensi Hari Ini, Kehadiran Semester (+ PKL / Ketua Kelas bila aktif) */}
          <div className="lg:col-span-7 space-y-5 min-w-0">
            <PortalSiswaAttendanceSection
              isAlumni={isAlumni}
              isBiometricRegistered={Boolean(user?.terdaftar)}
              todayPresensi={todayPresensi}
              stat={stat}
              alpaCount={alpaCount}
              totalRecordedDays={totalRecordedDays}
              attendancePct={attendancePct}
              semesterLabel={semesterLabel}
              morningWindow={morningWindow}
              wibNow={wibNow}
              onGoPresensi={handleGoPresensi}
            />

            <PortalSiswaPklCards
              isAlumni={isAlumni}
              userKelas={user?.kelas}
              pklStatus={pklStatus}
            />

            {/* Pantau Kehadiran Kelas (Khusus Ketua / Wakil / Sekretaris Kelas - Read-Only) */}
            {!isAlumni &&
              Boolean(
                user?.is_ketua_kelas || personalData?.siswa?.is_ketua_kelas,
              ) && <KetuaKelasCard />}
          </div>

          {/* KOLOM KANAN (5/12): Buku Saku Kedisiplinan & Riwayat Pengajuan Izin */}
          <div className="lg:col-span-5 space-y-5 min-w-0">
            <PortalSiswaDisciplineCard
              pelanggaranList={pelanggaranList}
              totalPoinPelanggaran={totalPoinPelanggaran}
              totalPoinPrestasi={totalPoinPrestasi}
              netPoinKedisiplinan={netPoinKedisiplinan}
              statusPembinaanLabel={statusKedisiplinan.status}
              onOpenAll={() => setShowAllPelanggaranSheet(true)}
              onSelectPelanggaran={(item) => setSelectedPelanggaran(item)}
            />

            <PortalSiswaIzinCard
              riwayatPengajuan={personalData?.riwayat_pengajuan}
              isAlumni={isAlumni}
              onGoIzin={handleGoIzin}
            />
          </div>
        </div>

        {/* Sheets Buku Saku Kedisiplinan */}
        <PortalSiswaDisciplineSheets
          selectedPelanggaran={selectedPelanggaran}
          onCloseSelected={() => setSelectedPelanggaran(null)}
          showAllPelanggaranSheet={showAllPelanggaranSheet}
          onCloseAllSheet={() => setShowAllPelanggaranSheet(false)}
          pelanggaranList={pelanggaranList}
          netPoinKedisiplinan={netPoinKedisiplinan}
          statusPembinaanLabel={statusKedisiplinan.status}
          isAlumni={isAlumni}
          onSelectFromAll={(item) => {
            setShowAllPelanggaranSheet(false);
            setSelectedPelanggaran(item);
          }}
        />

        {/* Modal */}
        <SignaturePadModal
          isOpen={isSignModalOpen}
          onClose={() => setIsSignModalOpen(false)}
          onSave={handleSaveSignature}
          title={`Tanda Tangan Digital ${isFemale ? "Siswi" : "Siswa"}`}
          subtitle="Buat tanda tangan untuk keperluan surat izin"
          initialSignature={user?.tanda_tangan}
        />

        <ProfileModal
          isOpen={isProfileModalOpen}
          onClose={() => {
            setIsProfileModalOpen(false);
            void fetchPersonalData();
          }}
          initialTab={profileModalTab}
        />

        <LogoutConfirm
          isOpen={confirmLogoutOpen}
          onClose={() => setConfirmLogoutOpen(false)}
        />

        <ModalPreviewSuratEdaran
          isOpen={Boolean(previewSuratData)}
          onClose={() => setPreviewSuratData(null)}
          suratData={previewSuratData}
        />
      </div>
    </div>
  );
}
