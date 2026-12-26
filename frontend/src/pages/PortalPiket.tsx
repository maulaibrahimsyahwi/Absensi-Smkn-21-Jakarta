import React, { useState } from "react";
import { Link } from "react-router-dom";
import { PenLine } from "lucide-react";
import { useNavigationHistory } from "../context/NavigationHistoryContext";
import ProfileModal from "../components/ProfileModal";
import LogoutConfirm from "../components/common/LogoutConfirm";
import StudentTopHeader from "../components/siswa/StudentTopHeader";
import {
  DocPillIcon,
  ShieldAlertPillIcon,
} from "../components/siswa/StudentIcons";
import SlipIzinPiketModal from "../components/piket/SlipIzinPiketModal";
import ModalPresensiManual from "../components/piket/ModalPresensiManual";
import ModalForceMajeure from "../components/piket/ModalForceMajeure";
import ModalDispensasiMassal from "../components/piket/ModalDispensasiMassal";
import SignaturePadModal from "../components/SignaturePadModal";
import ToastNotification from "../components/common/ToastNotification";
import ModalPreviewSuratEdaran from "../components/libur/ModalPreviewSuratEdaran";
import PortalPiketNotices from "../components/piket/PortalPiketNotices";
import PortalPiketSummarySection from "../components/piket/PortalPiketSummarySection";
import PortalPiketQueueSection from "../components/piket/PortalPiketQueueSection";
import PortalPiketServicesPanel from "../components/piket/PortalPiketServicesPanel";
import {
  PIKET_HERO_PILL_BTN,
  PIKET_SOLID_BTN,
  type SlipPiketItem,
} from "../components/piket/portalPiketTypes";
import { usePortalPiketData } from "../hooks/usePortalPiketData";
import studentHeroSkyImg from "../assets/student-hero-sky.webp";
import guruAvatarMaleImg from "../assets/guru-avatar-male.webp";
import guruAvatarFemaleImg from "../assets/guru-avatar-female.webp";

export default function PortalPiket(): React.JSX.Element {
  const { goBack } = useNavigationHistory();
  const {
    user,
    isAdmin,
    navigate,
    summaryData,
    showPiketLoader,
    activeTab,
    setActiveTab,
    processingKey,
    notification,
    setNotification,
    liburStatus,
    jamBatasMasuk,
    modeDarurat,
    toleransiMenit,
    togglingDarurat,
    showDaruratConfirm,
    setShowDaruratConfirm,
    selectedToleransi,
    setSelectedToleransi,
    pengajuanList,
    dismissedNotifIds,
    filteredQueue,
    izinCount,
    catatanCount,
    totalActionCount,
    slipCount,
    tabOptions,
    effectiveDeadline,
    fetchSummary,
    handleDismissNotif,
    handleDismissAllNotif,
    handleSaveSignature,
    handleToggleModeDarurat,
    executeToggleModeDarurat,
    handleQuickChangeToleransi,
    handleVerifikasiIzin,
    handleKonfirmasiPelanggaran,
  } = usePortalPiketData();

  // Modal States
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [profileModalTab, setProfileModalTab] = useState<string>("profil");
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState<boolean>(false);
  const [isSignatureModalOpen, setIsSignatureModalOpen] =
    useState<boolean>(false);
  const [selectedSlip, setSelectedSlip] = useState<SlipPiketItem | null>(null);
  const [previewSuratData, setPreviewSuratData] = useState<any>(null);

  // Suite darurat meja piket
  const [isPresensiManualOpen, setIsPresensiManualOpen] = useState(false);
  const [isForceMajeureOpen, setIsForceMajeureOpen] = useState(false);
  const [isDispensasiMassalOpen, setIsDispensasiMassalOpen] = useState(false);

  const openProfile = (tab = "profil") => {
    setProfileModalTab(tab);
    setIsProfileModalOpen(true);
  };

  const heroGuruImg =
    user?.jenis_kelamin === "Perempuan"
      ? guruAvatarFemaleImg
      : guruAvatarMaleImg;

  return (
    <div className="relative flex-1 w-full bg-[#F3F7FF] text-[#172554]">
      {/* Latar Langit & Gedung Sekolah SMKN 21 Menyatu Mulus ke #F3F7FF (Selaras Portal Siswa) */}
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

      {/* Navbar Sticky Terintegrasi di Atas Langit Hero */}
      <StudentTopHeader
        notifications={pengajuanList}
        dismissedNotifIds={dismissedNotifIds}
        onDismissNotif={handleDismissNotif}
        onDismissAllNotif={handleDismissAllNotif}
        notifRole="piket"
        subtitleLine={
          isAdmin
            ? "Administrator · Meja Piket"
            : "Guru Piket · SMKN 21 Jakarta"
        }
        backButton={
          isAdmin
            ? { label: "Kembali", onClick: () => goBack("/portal-admin") }
            : undefined
        }
        onNotifNavigate={() => navigate("/dashboard?tab=verifikasi_izin")}
        onOpenProfile={(tab = "profil") => openProfile(tab)}
        onRequestLogout={() => setConfirmLogoutOpen(true)}
      />

      <div className="relative z-10 w-full min-w-0 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-1 sm:pt-2 pb-28 lg:pb-10 space-y-5">
        <ToastNotification
          notification={notification}
          onClose={() => setNotification(null)}
        />

        {/* Hero Sambutan Guru Piket: Ilustrasi Guru Menempel Halus di Atas Kartu Kiri, Pintasan di Kanan */}
        <section
          aria-label="Sambutan guru piket"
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
                src={heroGuruImg}
                alt={user?.nama || "Guru Piket"}
                className="w-full h-full object-contain object-bottom drop-shadow-[0_12px_22px_rgba(37,99,235,0.13)] group-hover:-translate-y-0.5 transition-transform duration-200 select-none pointer-events-none"
              />
            </button>

            <div className="min-w-0 pb-3 sm:pb-5 space-y-2.5">
              <div>
                <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-[#172554] leading-tight truncate">
                  Selamat bertugas, Guru Piket!
                </h1>
                <p className="text-xs sm:text-[15px] font-medium text-[#1E3A5F]/80 mt-1">
                  Pantau kehadiran dan kelola kebutuhan siswa hari ini.
                </p>
              </div>

              <div className="inline-flex items-center gap-2 rounded-full bg-white/95 border border-white px-4 py-1.5 text-xs sm:text-[13px] font-bold text-[#172554] shadow-[0_6px_18px_rgba(37,99,235,0.09)] tabular-nums">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    modeDarurat ? "bg-amber-500" : "bg-[#10B981]"
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">
                  {modeDarurat
                    ? `Mode Darurat +${toleransiMenit}m · Batas ${effectiveDeadline} WIB`
                    : `Batas masuk ${jamBatasMasuk} WIB · ${summaryData.total_terlambat_hari_ini} terlambat`}
                </span>
              </div>
            </div>
          </div>

          {/* Pintasan Aksi Kanan (Selaras Hero Portal Siswa) */}
          <div className="flex flex-wrap items-center gap-2.5 pb-3 sm:pb-4 shrink-0">
            <Link to="/pelanggaran" className={PIKET_HERO_PILL_BTN}>
              <ShieldAlertPillIcon className="w-4 h-4 shrink-0" />
              <span>Catat Pelanggaran</span>
            </Link>
            <Link to="/dashboard" className={PIKET_HERO_PILL_BTN}>
              <DocPillIcon className="w-4 h-4 shrink-0" />
              <span>Rekap</span>
            </Link>
            <Link to="/piket" className={`press ${PIKET_SOLID_BTN} h-10`}>
              <PenLine className="w-4 h-4 shrink-0" />
              <span>Slip Izin</span>
            </Link>
          </div>
        </section>

        {/* Pemberitahuan Kontekstual */}
        <PortalPiketNotices
          hasSignature={Boolean(user?.has_signature || user?.tanda_tangan)}
          liburStatus={liburStatus}
          onOpenSignatureModal={() => setIsSignatureModalOpen(true)}
          onPreviewSurat={setPreviewSuratData}
        />

        {/* Tata Letak Utama 2 Kolom Selaras Portal Siswa */}
        <div className="relative z-20 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* KOLOM KIRI (7/12): Ringkasan Hari Ini & Antrean Meja Piket */}
          <div className="lg:col-span-7 space-y-5 min-w-0">
            <PortalPiketSummarySection
              summaryData={summaryData}
              izinCount={izinCount}
              catatanCount={catatanCount}
            />

            <PortalPiketQueueSection
              activeTab={activeTab}
              onChangeTab={setActiveTab}
              tabOptions={tabOptions}
              showPiketLoader={showPiketLoader}
              totalActionCount={totalActionCount}
              slipCount={slipCount}
              recentIzin={summaryData.recent_izin}
              filteredQueue={filteredQueue}
              processingKey={processingKey}
              onSelectSlip={setSelectedSlip}
              onVerifikasiIzin={handleVerifikasiIzin}
              onKonfirmasiPelanggaran={handleKonfirmasiPelanggaran}
            />
          </div>

          {/* KOLOM KANAN (5/12): Penanganan Darurat & Layanan */}
          <PortalPiketServicesPanel
            modeDarurat={modeDarurat}
            toleransiMenit={toleransiMenit}
            effectiveDeadline={effectiveDeadline}
            togglingDarurat={togglingDarurat}
            showDaruratConfirm={showDaruratConfirm}
            selectedToleransi={selectedToleransi}
            onSelectToleransi={setSelectedToleransi}
            onRequestToggleDarurat={handleToggleModeDarurat}
            onCloseDaruratConfirm={() => setShowDaruratConfirm(false)}
            onExecuteToggleDarurat={executeToggleModeDarurat}
            onQuickChangeToleransi={handleQuickChangeToleransi}
            onOpenPresensiManual={() => setIsPresensiManualOpen(true)}
            onOpenDispensasiMassal={() => setIsDispensasiMassalOpen(true)}
            onOpenForceMajeure={() => setIsForceMajeureOpen(true)}
          />
        </div>

        {/* Modals */}
        <ProfileModal
          isOpen={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
          initialTab={profileModalTab}
        />

        <LogoutConfirm
          isOpen={confirmLogoutOpen}
          onClose={() => setConfirmLogoutOpen(false)}
        />

        <SlipIzinPiketModal
          isOpen={Boolean(selectedSlip)}
          slipData={selectedSlip}
          onClose={() => setSelectedSlip(null)}
        />

        <SignaturePadModal
          isOpen={isSignatureModalOpen}
          onClose={() => setIsSignatureModalOpen(false)}
          onSave={handleSaveSignature}
          initialSignature={user?.tanda_tangan}
          title="Tanda Tangan Digital Guru Piket"
          subtitle="Bubuhkan tanda tangan Anda sebagai identitas sah penandatangan Surat Izin Masuk dan Keluar Siswa."
        />

        <ModalPreviewSuratEdaran
          isOpen={Boolean(previewSuratData)}
          onClose={() => setPreviewSuratData(null)}
          suratData={previewSuratData}
        />

        <ModalPresensiManual
          isOpen={isPresensiManualOpen}
          onClose={() => setIsPresensiManualOpen(false)}
          onSuccess={(msg) => {
            setNotification({ type: "success", message: msg });
            fetchSummary();
          }}
        />

        <ModalForceMajeure
          isOpen={isForceMajeureOpen}
          onClose={() => setIsForceMajeureOpen(false)}
          onSuccess={(msg) => {
            setNotification({ type: "success", message: msg });
            fetchSummary();
          }}
        />

        <ModalDispensasiMassal
          isOpen={isDispensasiMassalOpen}
          onClose={() => setIsDispensasiMassalOpen(false)}
          onSuccess={(msg) => {
            setNotification({ type: "success", message: msg });
            fetchSummary();
          }}
        />
      </div>
    </div>
  );
}
