import React from "react";
import { AlertCircle, GraduationCap, Lock } from "lucide-react";
import {
  ShieldAlertPillIcon,
  TrophyGoldDuotoneIcon,
} from "../components/ui/ThemeIcons";
import CustomDatePicker from "../components/CustomDatePicker";
import CustomTimePicker from "../components/CustomTimePicker";
import StudentPicker from "../components/common/StudentPicker";
import PelanggaranSuccessSlip from "../components/pelanggaran/PelanggaranSuccessSlip";
import PelanggaranViolationPicker from "../components/pelanggaran/PelanggaranViolationPicker";
import PelanggaranPoinSelector from "../components/pelanggaran/PelanggaranPoinSelector";
import PelanggaranSignaturePanel from "../components/pelanggaran/PelanggaranSignaturePanel";
import { useCatatPelanggaranForm } from "../hooks/useCatatPelanggaranForm";

export default function CatatPelanggaran(): React.JSX.Element {
  const {
    user,
    isSiswa,
    kelas,
    selectedStudent,
    tanggal,
    setTanggal,
    waktu,
    setWaktu,
    kategoriForm,
    jenisPelanggaran,
    poin,
    setPoin,
    keterangan,
    setKeterangan,
    namaPenanggungJawab,
    setNamaPenanggungJawab,
    violationSearch,
    setViolationSearch,
    isDropdownOpen,
    setIsDropdownOpen,
    submitting,
    errorMsg,
    successData,
    sigPadRef,
    setSigValid,
    useSavedSig,
    setUseSavedSig,
    savedSignature,
    filteredViolations,
    handleSelectStudent,
    handleSelectViolation,
    handleSwitchKategori,
    handleSetWaktuSekarang,
    handleSubmit,
    handlePrintSlip,
    handleFinish,
    resetForm,
  } = useCatatPelanggaranForm();

  return (
    <div className="w-full min-w-0 max-w-8xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-5 space-y-4">
      {/* Slip Bukti Cetak & Konfirmasi Sukses */}
      {successData && (
        <PelanggaranSuccessSlip
          successData={successData}
          onPrintSlip={handlePrintSlip}
          onResetForm={resetForm}
          onFinish={handleFinish}
        />
      )}

      {/* Form Utama */}
      {!successData && (
        <div className="bg-white rounded-[22px] border border-white/95 shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          {/* Header Card Form */}
          <div className="px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-100/80 bg-[#F4F8FF]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              {kategoriForm === "Prestasi" ? (
                <TrophyGoldDuotoneIcon className="w-7 h-7 shrink-0" />
              ) : (
                <ShieldAlertPillIcon className="w-7 h-7 shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <h1 className="text-base sm:text-xl font-extrabold tracking-tight text-[#172554] truncate">
                  {kategoriForm === "Prestasi"
                    ? "Catat Prestasi & Penghargaan"
                    : "Catat Pelanggaran Siswa"}
                </h1>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {kategoriForm === "Prestasi"
                    ? "Pencatatan prestasi atau keteladanan siswa"
                    : isSiswa
                      ? "Formulir pengakuan mandiri tata tertib sekolah"
                      : "Buku saku kedisiplinan SMKN 21 Jakarta"}
                </p>
              </div>
            </div>

            {/* Tab Switcher: Pelanggaran vs Prestasi (Hanya untuk Piket & Admin) */}
            {!isSiswa && (
              <div className="grid grid-cols-2 sm:flex items-center bg-[#EAF2FF]/90 p-1 rounded-full w-full sm:w-auto shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => handleSwitchKategori("Pelanggaran")}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    kategoriForm === "Pelanggaran"
                      ? "bg-[#F43F5E] text-white shadow-xs"
                      : "text-[#172554]/70 hover:text-[#172554]"
                  }`}
                >
                  <span>Pelanggaran</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchKategori("Prestasi")}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    kategoriForm === "Prestasi"
                      ? "bg-[#10B981] text-white shadow-xs"
                      : "text-[#172554]/70 hover:text-[#172554]"
                  }`}
                >
                  <span>Prestasi</span>
                </button>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="p-4 sm:p-5 lg:p-6">
            {errorMsg && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs sm:text-sm flex items-start gap-2.5 animate-in fade-in">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Layout 2 Kolom Sejajar & Rapi di Desktop */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
              {/* KOLOM KIRI (7/12): Detail Kejadian */}
              <div className="lg:col-span-7 space-y-4 min-w-0">
                {/* Baris 1: Identitas & Kelas Siswa (label sejajar seragam) */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-start">
                  <div className="sm:col-span-7 min-w-0">
                    {isSiswa ? (
                      <div>
                        <div className="mb-1.5 flex h-5 items-center justify-between gap-2">
                          <p className="text-xs font-bold text-[#172554]">
                            Identitas Siswa{" "}
                            <span className="text-rose-500">*</span>
                          </p>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF5FF] px-2 py-0.5 text-[10px] font-bold text-[#2563EB]">
                            <Lock className="w-2.5 h-2.5" />
                          </span>
                        </div>
                        <div className="px-3.5 py-2 rounded-xl bg-[#F6F9FF] border border-[#DCE7FB] flex items-center gap-2.5 min-h-11">
                          <div className="w-7 h-7 rounded-full bg-[#2563EB] text-white font-extrabold flex items-center justify-center text-xs shrink-0">
                            {user?.nama?.charAt(0) || "S"}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-[#172554] truncate leading-tight">
                              {user?.nama}
                            </p>
                            <p className="text-[11px] text-slate-500 font-medium truncate">
                              NIS {user?.nis || "-"} · {user?.kelas || "-"}
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <StudentPicker
                        value={selectedStudent}
                        onChange={handleSelectStudent}
                        label="Identitas Siswa"
                      />
                    )}
                  </div>

                  <div className="sm:col-span-5 min-w-0">
                    <div className="mb-1.5 flex h-5 items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#172554]">
                        Kelas Siswa <span className="text-rose-500">*</span>
                      </p>
                    </div>
                    <div
                      aria-live="polite"
                      className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl border px-3.5 text-xs sm:text-sm transition-colors ${
                        kelas
                          ? "border-[#DCE7FB] bg-[#F6F9FF] text-[#172554]"
                          : "border-dashed border-slate-200 bg-slate-50/70 text-slate-400"
                      }`}
                    >
                      <GraduationCap
                        className={`w-4 h-4 shrink-0 ${
                          kelas ? "text-[#2563EB]" : "text-slate-400"
                        }`}
                      />
                      <span
                        className={`truncate ${
                          kelas ? "font-bold text-[#172554]" : "font-medium"
                        }`}
                      >
                        {kelas || "Menyesuaikan identitas siswa"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Baris 2: Tanggal & Jam Kejadian (1 tingkat label sejajar) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
                  <div className="min-w-0">
                    <div className="mb-1.5 flex h-5 items-center">
                      <p className="text-xs font-bold text-[#172554]">
                        Tanggal Kejadian{" "}
                        <span className="text-rose-500">*</span>
                      </p>
                    </div>
                    <CustomDatePicker
                      value={tanggal}
                      onChange={setTanggal}
                      className="w-full"
                      placeholder="Pilih tanggal kejadian..."
                      accentColor={
                        kategoriForm === "Prestasi" ? "emerald" : "rose"
                      }
                    />
                  </div>

                  <div className="min-w-0">
                    <div className="mb-1.5 flex h-5 items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#172554]">
                        Jam Kejadian (WIB){" "}
                        <span className="text-rose-500">*</span>
                      </p>
                      <button
                        type="button"
                        onClick={handleSetWaktuSekarang}
                        className="rounded-full bg-[#EEF5FF] hover:bg-[#DCEAFE] px-2.5 py-0.5 text-[11px] font-bold text-[#2563EB] transition-colors cursor-pointer"
                        title="Sinkronkan dengan tanggal dan jam saat ini"
                      >
                        Sekarang
                      </button>
                    </div>
                    <CustomTimePicker
                      value={waktu}
                      onChange={setWaktu}
                      placeholder="Pilih jam kejadian..."
                      accentColor={
                        kategoriForm === "Prestasi" ? "emerald" : "rose"
                      }
                      className="w-full"
                    />
                  </div>
                </div>

                {/* Baris 3: Jenis Pelanggaran / Bentuk Prestasi */}
                <PelanggaranViolationPicker
                  kategoriForm={kategoriForm}
                  jenisPelanggaran={jenisPelanggaran}
                  violationSearch={violationSearch}
                  onViolationSearchChange={setViolationSearch}
                  filteredViolations={filteredViolations}
                  isOpen={isDropdownOpen}
                  onToggleOpen={() => setIsDropdownOpen((prev) => !prev)}
                  onClose={() => setIsDropdownOpen(false)}
                  onSelect={handleSelectViolation}
                />

                {/* Baris 4: Bobot Poin */}
                <PelanggaranPoinSelector
                  kategoriForm={kategoriForm}
                  poin={poin}
                  onSelectPoin={setPoin}
                />

                {/* Baris 5: Guru / Tendik Penegur */}
                <div>
                  <div className="mb-1.5 flex h-5 items-center">
                    <label
                      htmlFor="pelanggaran-penanggung-jawab"
                      className="text-xs font-bold text-[#172554]"
                    >
                      {kategoriForm === "Prestasi"
                        ? "Guru Pembina / Penilai"
                        : "Guru / Tendik Penegur"}{" "}
                      <span
                        className={
                          kategoriForm === "Prestasi"
                            ? "text-emerald-500"
                            : "text-rose-500"
                        }
                      >
                        *
                      </span>
                    </label>
                  </div>

                  <input
                    id="pelanggaran-penanggung-jawab"
                    type="text"
                    maxLength={100}
                    placeholder={
                      kategoriForm === "Prestasi"
                        ? "Ketik nama lengkap guru pembina..."
                        : "Ketik nama lengkap guru / tendik penegur..."
                    }
                    value={namaPenanggungJawab}
                    onChange={(e) => setNamaPenanggungJawab(e.target.value)}
                    className="w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-[#172554] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium min-h-11 transition-colors"
                    required
                  />
                </div>
              </div>

              {/* KOLOM KANAN (5/12): Panel Catatan & Pengesahan Terpadu */}
              <PelanggaranSignaturePanel
                kategoriForm={kategoriForm}
                keterangan={keterangan}
                onKeteranganChange={setKeterangan}
                savedSignature={savedSignature}
                useSavedSig={useSavedSig}
                onUseSavedSigChange={setUseSavedSig}
                sigPadRef={sigPadRef}
                onSigValidChange={setSigValid}
                submitting={submitting}
              />
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
