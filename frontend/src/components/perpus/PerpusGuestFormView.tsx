import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Loader2,
  PenTool,
  Phone,
  UserCheck,
} from "lucide-react";
import presensiService from "../../services/presensiService";
import logoSMKN21 from "../../assets/Logo SMKN21.webp";
import perpusBgImg from "../../assets/perpus-bg.webp";
import perpusTamuImg from "../../assets/perpus-tamu.webp";
import kunjunganBerhasilImg from "../../assets/kunjungan berhasil dicatat.webp";
import SignaturePad, { type SignaturePadHandle } from "../ui/SignaturePad";
import {
  GUEST_PURPOSE_OPTIONS,
  GUEST_STATUS_OPTIONS,
  getTodayWibDateStr,
} from "./perpusConstants";

interface PerpusGuestFormViewProps {
  currentTime: string;
  currentFullDate: string;
  todayTotal: number;
  playSound: (type: "success" | "error" | "shutter") => void;
  onSuccessRecorded: () => void;
  onBack: () => void;
  onOpenLog: () => void;
  onOpenStatistik: () => void;
}

export default function PerpusGuestFormView({
  currentTime,
  currentFullDate,
  todayTotal,
  playSound,
  onSuccessRecorded,
  onBack,
  onOpenLog,
  onOpenStatistik,
}: PerpusGuestFormViewProps) {
  const sigPadRef = useRef<SignaturePadHandle | null>(null);

  const [guestName, setGuestName] = useState("");
  const [guestContact, setGuestContact] = useState("");
  const [guestCategory, setGuestCategory] = useState(
    GUEST_STATUS_OPTIONS[0].id,
  );
  const [guestInstansi, setGuestInstansi] = useState("");
  const [guestPurpose, setGuestPurpose] = useState(GUEST_PURPOSE_OPTIONS[0]);
  const [guestCustomPurpose, setGuestCustomPurpose] = useState("");
  const [guestHasSignature, setGuestHasSignature] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<{
    nama: string;
    status_instansi: string;
    keperluan: string;
    waktu: string;
    message: string;
  } | null>(null);
  const [resetCountdown, setResetCountdown] = useState(0);

  const selectedCategoryMeta =
    GUEST_STATUS_OPTIONS.find((opt) => opt.id === guestCategory) ||
    GUEST_STATUS_OPTIONS[0];

  useEffect(() => {
    if (!successData || resetCountdown <= 0) {
      if (successData && resetCountdown === 0) {
        onBack();
      }
      return;
    }
    const timer = setTimeout(() => {
      setResetCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [successData, resetCountdown, onBack]);

  const resetForm = () => {
    setGuestName("");
    setGuestContact("");
    setGuestCategory(GUEST_STATUS_OPTIONS[0].id);
    setGuestInstansi("");
    setGuestPurpose(GUEST_PURPOSE_OPTIONS[0]);
    setGuestCustomPurpose("");
    setGuestHasSignature(false);
    setError(null);
    setSuccessData(null);
    setResetCountdown(0);
    sigPadRef.current?.clear();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const cleanName = guestName.trim();
    const cleanInstansi = guestInstansi.trim();
    const cleanContact = guestContact.trim();
    const finalPurpose =
      guestPurpose === "Lainnya"
        ? guestCustomPurpose.trim()
        : guestCustomPurpose.trim()
          ? `${guestPurpose} — ${guestCustomPurpose.trim()}`
          : guestPurpose;

    if (cleanName.length < 2) {
      setError("Nama lengkap tamu wajib diisi minimal 2 karakter.");
      return;
    }
    if (selectedCategoryMeta.requireDetail && cleanInstansi.length < 2) {
      setError(
        `Mohon tuliskan nama asal instansi / lembaga untuk kategori ${selectedCategoryMeta.label}.`,
      );
      return;
    }
    if (finalPurpose.length < 3) {
      setError("Tujuan kedatangan wajib diisi.");
      return;
    }

    const sigDataUrl = sigPadRef.current?.toDataURL() || null;
    if (!guestHasSignature || !sigDataUrl) {
      setError(
        "Tanda tangan digital wajib dibubuhkan pada kotak tanda tangan.",
      );
      return;
    }

    const combinedStatusInstansi = cleanInstansi
      ? `${selectedCategoryMeta.label} — ${cleanInstansi}`
      : selectedCategoryMeta.label;

    setSubmitting(true);
    try {
      const res = await presensiService.submitPerpusTamu({
        nama_tamu: cleanName,
        status_instansi: combinedStatusInstansi,
        kontak_tamu: cleanContact || undefined,
        keperluan: finalPurpose,
        tanda_tangan_tamu: sigDataUrl,
      });

      playSound("success");
      const saved = (res as any)?.data;
      setSuccessData({
        nama: saved?.nama || cleanName,
        status_instansi: saved?.status_instansi || combinedStatusInstansi,
        keperluan: saved?.keperluan || finalPurpose,
        waktu: saved?.waktu || `${getTodayWibDateStr()} ${currentTime}`,
        message:
          res.message ||
          `Kunjungan tamu atas nama ${cleanName} berhasil dicatat.`,
      });
      setResetCountdown(6);
      onSuccessRecorded();
    } catch (err: any) {
      playSound("error");
      setError(
        err?.response?.data?.message ||
          "Gagal menyimpan data buku tamu. Periksa koneksi lalu coba kembali.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 h-dvh w-full bg-[#F5F8FF] overflow-hidden">
      {/* Latar Lingkungan Perpustakaan Full-Bleed */}
      <div
        className="absolute inset-0 z-0 pointer-events-none select-none overflow-hidden"
        aria-hidden="true"
      >
        <img
          src={perpusBgImg}
          alt=""
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-[#F5F8FF]/78 backdrop-blur-[2px]" />
      </div>

      {/* Konten Scrollable */}
      <div className="relative z-10 w-full h-full overflow-y-auto no-scrollbar flex flex-col">
        {/* Sticky Translucent Header (Selaras Desain Utama Perpustakaan) */}
        <header className="sticky top-0 z-20 w-full shrink-0 border-b border-[#8B65EF]/15 bg-white/75 backdrop-blur-md">
          <div className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-10 h-[66px] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#8B65EF]/25 bg-white hover:bg-purple-50/70 text-[#101C3B] text-xs sm:text-sm font-semibold shadow-2xs transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4 text-[#8B65EF]" />
                <span>Kembali</span>
              </button>
              <div className="hidden sm:flex w-9 h-9 rounded-xl bg-white border border-slate-200/80 shadow-2xs p-1 items-center justify-center shrink-0">
                <img
                  src={logoSMKN21}
                  alt="SMKN 21 Jakarta"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-[#101C3B] truncate">
                  Buku Tamu Perpustakaan
                </h1>
                <p className="text-[11px] text-slate-500 hidden sm:block truncate">
                  SMKN 21 Jakarta · Pencatatan Pengunjung Tamu Sekolah
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenStatistik}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#1769E8]/15 bg-white/90 hover:bg-white text-[#101C3B] text-xs font-semibold shadow-2xs transition cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5 text-[#1769E8]" />
                <span className="hidden sm:inline">Statistik</span>
              </button>
              <button
                type="button"
                onClick={onOpenLog}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#8B65EF]/20 bg-white/90 hover:bg-white text-[#101C3B] text-xs font-semibold shadow-2xs transition cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#8B65EF]" />
                <span className="hidden sm:inline">Log</span>
                <span className="tabular-nums font-bold text-[#1769E8]">
                  ({todayTotal})
                </span>
              </button>
              <div className="hidden md:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 border border-[#A9C9FF]/60 text-[#101C3B] text-xs font-bold tabular-nums shadow-2xs">
                <Clock className="w-3.5 h-3.5 text-[#1769E8]" />
                <span>{currentTime}</span>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content: Full Kanan-Kiri & Penuh Vertikal pada Desktop */}
        <main className="flex-1 w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-10 py-5 lg:py-6 pb-8 lg:pb-6 flex flex-col">
          {successData ? (
            <div className="flex-1 flex items-center justify-center py-2">
              <div className="max-w-lg w-full mx-auto bg-white rounded-[28px] border border-[#8B65EF]/30 shadow-[0_20px_54px_rgba(139,101,239,0.14)] p-6 sm:p-8 text-center space-y-5 animate-in fade-in zoom-in-95 duration-200">
                <div className="flex justify-center">
                  <img
                    src={kunjunganBerhasilImg}
                    alt="Ilustrasi kunjungan berhasil dicatat"
                    className="mx-auto h-36 sm:h-44 w-auto object-contain select-none pointer-events-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-xs font-semibold text-emerald-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Tamu Sekolah Tercatat
                  </span>
                  <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#101C3B]">
                    Terima Kasih atas Kunjungan Anda
                  </h2>
                  <p className="text-sm text-slate-600">
                    {successData.message}
                  </p>
                </div>

                <dl className="divide-y divide-slate-200/70 rounded-xl bg-[#F5F8FF]/90 border border-[#A9C9FF]/50 text-left text-xs sm:text-sm overflow-hidden">
                  <div className="flex items-start justify-between gap-3 px-4 py-2.5">
                    <dt className="text-slate-500">Nama Tamu</dt>
                    <dd className="font-bold text-[#101C3B] text-right">
                      {successData.nama}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3 px-4 py-2.5">
                    <dt className="text-slate-500">Status / Instansi</dt>
                    <dd className="font-medium text-slate-800 text-right">
                      {successData.status_instansi}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3 px-4 py-2.5">
                    <dt className="text-slate-500">Tujuan Kedatangan</dt>
                    <dd className="font-semibold text-[#7B52E6] text-right">
                      {successData.keperluan}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3 px-4 py-2.5">
                    <dt className="text-slate-500">Waktu Kunjungan</dt>
                    <dd className="font-semibold text-[#101C3B] text-right tabular-nums">
                      {successData.waktu}
                    </dd>
                  </div>
                </dl>

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={resetForm}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#8B65EF] hover:bg-[#764CE4] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(139,101,239,0.32)] transition cursor-pointer"
                  >
                    Catat Tamu Lainnya
                  </button>
                  <button
                    type="button"
                    onClick={onBack}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-sm font-semibold text-[#101C3B] transition cursor-pointer"
                  >
                    Selesai &amp; Kembali
                    {resetCountdown > 0 ? ` (${resetCountdown}d)` : ""}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch"
            >
              {/* Kolom Kiri (7/12): Identitas, Status/Instansi & Tujuan Kedatangan */}
              <div className="lg:col-span-7 bg-white/95 rounded-[24px] border border-[#A9C9FF]/50 shadow-[0_14px_38px_rgba(23,105,232,0.08)] p-5 sm:p-6 lg:p-7 flex flex-col justify-between gap-6">
                {/* 1. Identitas Dasar */}
                <div className="space-y-3.5">
                  <div className="flex items-center gap-2.5 border-b border-slate-100 pb-2.5">
                    <span className="w-7 h-7 rounded-lg bg-purple-50 text-[#8B65EF] flex items-center justify-center">
                      <UserCheck className="w-4 h-4" />
                    </span>
                    <h2 className="text-sm font-extrabold text-[#101C3B]">
                      Identitas Dasar
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="perpus-guest-name"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Nama Lengkap <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="perpus-guest-name"
                        type="text"
                        required
                        maxLength={120}
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="Contoh: Budi Santoso, S.Pd."
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white text-[#101C3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#8B65EF]/20 focus:border-[#8B65EF] transition"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="perpus-guest-contact"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        No. HP / WhatsApp{" "}
                        <span className="text-slate-400 font-normal">
                          (Opsional)
                        </span>
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="perpus-guest-contact"
                          type="tel"
                          maxLength={60}
                          value={guestContact}
                          onChange={(e) => setGuestContact(e.target.value)}
                          placeholder="08xxxxxxxxxx"
                          className="w-full pl-9 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white text-[#101C3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#8B65EF]/20 focus:border-[#8B65EF] transition"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Status / Asal Instansi */}
                <div className="space-y-3.5">
                  <div className="flex items-center gap-2.5 border-b border-slate-100 pb-2.5">
                    <span className="w-7 h-7 rounded-lg bg-purple-50 text-[#8B65EF] flex items-center justify-center">
                      <Building2 className="w-4 h-4" />
                    </span>
                    <h2 className="text-sm font-extrabold text-[#101C3B]">
                      Status / Asal Instansi{" "}
                      <span className="text-rose-500">*</span>
                    </h2>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {GUEST_STATUS_OPTIONS.map((opt) => {
                      const active = guestCategory === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setGuestCategory(opt.id)}
                          className={`px-3 py-2.5 rounded-xl text-xs font-semibold border text-left transition cursor-pointer ${
                            active
                              ? "bg-[#8B65EF] text-white border-[#8B65EF] shadow-[0_6px_16px_rgba(139,101,239,0.28)]"
                              : "bg-[#F5F8FF]/70 text-[#101C3B] border-slate-200 hover:bg-purple-50/70 hover:border-[#8B65EF]/40"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Nama Instansi / Lembaga / Keterangan{" "}
                      {selectedCategoryMeta.requireDetail ? (
                        <span className="text-rose-500">*</span>
                      ) : (
                        <span className="text-slate-400 font-normal">
                          (Opsional)
                        </span>
                      )}
                    </label>
                    <input
                      type="text"
                      required={selectedCategoryMeta.requireDetail}
                      maxLength={100}
                      value={guestInstansi}
                      onChange={(e) => setGuestInstansi(e.target.value)}
                      placeholder={selectedCategoryMeta.placeholder}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white text-[#101C3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#8B65EF]/20 focus:border-[#8B65EF] transition"
                    />
                  </div>
                </div>

                {/* 3. Tujuan Kedatangan */}
                <div className="space-y-3.5">
                  <div className="flex items-center gap-2.5 border-b border-slate-100 pb-2.5">
                    <span className="w-7 h-7 rounded-lg bg-blue-50 text-[#1769E8] flex items-center justify-center">
                      <ClipboardList className="w-4 h-4" />
                    </span>
                    <h2 className="text-sm font-extrabold text-[#101C3B]">
                      Tujuan Kedatangan <span className="text-rose-500">*</span>
                    </h2>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {GUEST_PURPOSE_OPTIONS.map((purpose) => {
                      const active = guestPurpose === purpose;
                      return (
                        <button
                          key={purpose}
                          type="button"
                          onClick={() => setGuestPurpose(purpose)}
                          className={`px-3 py-2.5 rounded-xl text-xs font-semibold border text-left transition cursor-pointer ${
                            active
                              ? "bg-[#1769E8] text-white border-[#1769E8] shadow-[0_6px_16px_rgba(23,105,232,0.28)]"
                              : "bg-[#F5F8FF]/70 text-[#101C3B] border-slate-200 hover:bg-blue-50/70 hover:border-[#1769E8]/40"
                          }`}
                        >
                          {purpose}
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        {guestPurpose === "Lainnya"
                          ? "Tuliskan Tujuan Kedatangan *"
                          : "Catatan Tambahan Tujuan (Opsional)"}
                      </label>
                      <span
                        className={`text-[11px] font-mono tabular-nums ${
                          guestCustomPurpose.length >= 150
                            ? "text-rose-600 font-bold"
                            : "text-slate-400"
                        }`}
                      >
                        {guestCustomPurpose.length}/150
                      </span>
                    </div>
                    <input
                      type="text"
                      required={guestPurpose === "Lainnya"}
                      maxLength={150}
                      value={guestCustomPurpose}
                      onChange={(e) => setGuestCustomPurpose(e.target.value)}
                      placeholder={
                        guestPurpose === "Lainnya"
                          ? "Contoh: Bertemu Kepala Perpustakaan terkait akreditasi..."
                          : "Opsional: tuliskan keterangan singkat kunjungan Anda"
                      }
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white text-[#101C3B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1769E8]/20 focus:border-[#1769E8] transition"
                    />
                  </div>
                </div>
              </div>

              {/* Kolom Kanan (5/12): Kartu Sambutan Tamu + Waktu Otomatis + TTD Digital */}
              <div className="lg:col-span-5 flex flex-col gap-4 lg:gap-5">
                {/* Kartu Sambutan Ilustratif & Waktu Kunjungan Otomatis */}
                <div className="shrink-0 bg-white/95 rounded-[24px] border border-[#8B65EF]/25 shadow-[0_14px_38px_rgba(139,101,239,0.08)] p-4 lg:p-5 flex items-center gap-3.5 overflow-hidden">
                  <div className="w-16 h-16 rounded-2xl bg-white border border-purple-100 shrink-0 overflow-hidden flex items-end justify-center">
                    <img
                      src={perpusTamuImg}
                      alt=""
                      className="w-full h-full object-contain object-bottom mix-blend-multiply scale-110 select-none pointer-events-none"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#8B65EF]">
                      <Clock className="w-3 h-3" />
                      Waktu Kunjungan Otomatis
                    </span>
                    <p className="text-xs sm:text-sm font-extrabold text-[#101C3B] tabular-nums truncate">
                      {currentFullDate}
                    </p>
                    <p className="text-xs font-semibold text-[#1769E8] tabular-nums">
                      {currentTime}
                    </p>
                  </div>
                </div>

                {/* Tanda Tangan Digital (membentang sejajar kolom kiri di desktop) */}
                <div className="flex-1 flex flex-col bg-white/95 rounded-[24px] border border-[#A9C9FF]/50 shadow-[0_14px_38px_rgba(23,105,232,0.08)] p-5 lg:p-6 gap-4">
                  <div className="flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2.5">
                      <span className="w-7 h-7 rounded-lg bg-purple-50 text-[#8B65EF] flex items-center justify-center">
                        <PenTool className="w-4 h-4" />
                      </span>
                      <h2 className="text-sm font-extrabold text-[#101C3B]">
                        Tanda Tangan Digital{" "}
                        <span className="text-rose-500">*</span>
                      </h2>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        guestHasSignature
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-slate-100 text-slate-500 border-slate-200"
                      }`}
                    >
                      {guestHasSignature ? "Tertanda" : "Wajib diisi"}
                    </span>
                  </div>

                  <div className="flex-1 flex min-h-[190px] lg:min-h-[260px] rounded-2xl border border-slate-200 bg-[#F5F8FF]/50 overflow-hidden">
                    <SignaturePad
                      ref={sigPadRef}
                      autoFold={false}
                      showClear={true}
                      clearLabel="Ulangi"
                      ink="Black"
                      placeholder="Tanda tangani di area ini dengan jari atau kursor"
                      onChange={setGuestHasSignature}
                      className="h-full min-h-[190px] lg:min-h-[260px] w-full"
                    />
                  </div>

                  {error && (
                    <div className="shrink-0 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="shrink-0 grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={onBack}
                      disabled={submitting}
                      className="sm:col-span-4 order-2 sm:order-1 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-sm font-semibold text-[#101C3B] transition cursor-pointer disabled:opacity-50"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="sm:col-span-8 order-1 sm:order-2 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#8B65EF] hover:bg-[#764CE4] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_22px_rgba(139,101,239,0.32)] transition cursor-pointer disabled:opacity-50"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Menyimpan...</span>
                        </>
                      ) : (
                        <>
                          <span>Simpan Kunjungan Tamu</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
