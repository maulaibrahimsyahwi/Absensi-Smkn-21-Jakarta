import React, { useEffect, useMemo, useState } from "react";
import {
  Printer,
  Download,
  X,
  FileText,
  SlidersHorizontal,
  Eye,
  Loader2,
  Check,
  RotateCcw,
} from "lucide-react";
import logoSMKN21 from "../../assets/Logo SMKN21.webp";
import { SCHOOL_PROFILE } from "../../constants/schoolProfile";
import {
  downloadSuratPanggilanPdf,
  printSuratPanggilanDocument,
  type SuratPanggilanPayload,
  type SuratPanggilanPelanggaranItem,
} from "../../utils/suratPanggilanPdf";

export interface ModalCetakSuratPanggilanProps {
  isOpen: boolean;
  onClose: () => void;
  siswa: {
    nama: string;
    nis?: string;
    nisn?: string;
    kelas?: string;
    [key: string]: unknown;
  } | null;
  totalPoin?: number;
  pelanggaranList?: SuratPanggilanPelanggaranItem[];
  statusPembinaan?: string;
}

function buildDefaultNomorSurat(): string {
  const seq = String(Math.floor(Math.random() * 80 + 20)).padStart(3, "0");
  return `421.5/${seq}/SMKN.21/${new Date().getFullYear()}`;
}

function buildDefaultJadwalTanggal(): string {
  const nextDay = new Date();
  nextDay.setDate(nextDay.getDate() + 2);
  // Hindari akhir pekan untuk jadwal pemanggilan default
  if (nextDay.getDay() === 6) nextDay.setDate(nextDay.getDate() + 2);
  if (nextDay.getDay() === 0) nextDay.setDate(nextDay.getDate() + 1);
  return nextDay.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatShortDate(item: SuratPanggilanPelanggaranItem): string {
  const raw = item.tanggal_waktu_formatted || item.tanggal_waktu || "";
  if (!raw) return "-";
  const iso = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const dt = new Date(`${iso[1]}-${iso[2]}-${iso[3]}T00:00:00`);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }
  }
  return raw.slice(0, 16);
}

const DEFAULT_WAKTU = "08.30 WIB s/d selesai";
const DEFAULT_RUANGAN = "Ruang Bimbingan & Konseling (BK) SMKN 21 Jakarta";
const DEFAULT_MENGHADAP = "Guru BK & Tim Kesiswaan SMKN 21 Jakarta";
const DEFAULT_CATATAN =
  "Mengingat pentingnya koordinasi pembinaan kedisiplinan putra/putri Bapak/Ibu, dimohon kehadiran tepat waktu dan tidak dapat diwakilkan.";
const DEFAULT_JABATAN_TTD = "Koordinator BK / Kesiswaan";
const DEFAULT_NAMA_TTD =
  SCHOOL_PROFILE.wakasek.nama || "Tim Ketertiban & BK SMKN 21";
const DEFAULT_NIP_TTD =
  SCHOOL_PROFILE.wakasek.nipFormatted || SCHOOL_PROFILE.wakasek.nip || "";

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 focus:outline-hidden transition";
const labelCls =
  "block text-[11px] font-bold text-slate-600 mb-1 tracking-tight";

export default function ModalCetakSuratPanggilan({
  isOpen,
  onClose,
  siswa,
  totalPoin = 0,
  pelanggaranList = [],
  statusPembinaan = "Peringatan",
}: ModalCetakSuratPanggilanProps): React.JSX.Element | null {
  const todayStr = useMemo(
    () =>
      new Date().toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    [],
  );

  const [nomorSurat, setNomorSurat] = useState(buildDefaultNomorSurat);
  const [jadwalHariTanggal, setJadwalHariTanggal] = useState(
    buildDefaultJadwalTanggal,
  );
  const [jadwalWaktu, setJadwalWaktu] = useState(DEFAULT_WAKTU);
  const [jadwalRuangan, setJadwalRuangan] = useState(DEFAULT_RUANGAN);
  const [menghadap, setMenghadap] = useState(DEFAULT_MENGHADAP);
  const [catatanKhusus, setCatatanKhusus] = useState(DEFAULT_CATATAN);
  const [jabatanPenandatangan, setJabatanPenandatangan] =
    useState(DEFAULT_JABATAN_TTD);
  const [namaPenandatangan, setNamaPenandatangan] = useState(DEFAULT_NAMA_TTD);
  const [nipPenandatangan, setNipPenandatangan] = useState(DEFAULT_NIP_TTD);
  const [includePelanggaranRingkas, setIncludePelanggaranRingkas] = useState(
    () => pelanggaranList.length > 0,
  );
  const [includeTandaTerima, setIncludeTandaTerima] = useState(true);
  const [mobileView, setMobileView] = useState<"preview" | "edit">("preview");
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [printingDoc, setPrintingDoc] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Tutup modal via tombol Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !siswa) return null;

  const payload: SuratPanggilanPayload = {
    nomorSurat: nomorSurat.trim() || "-",
    tanggalSurat: todayStr,
    siswa: {
      nama: siswa.nama,
      nis: siswa.nis,
      nisn: siswa.nisn,
      kelas: siswa.kelas,
    },
    totalPoin,
    statusPembinaan,
    jadwalHariTanggal: jadwalHariTanggal.trim() || "-",
    jadwalWaktu: jadwalWaktu.trim() || "-",
    jadwalRuangan: jadwalRuangan.trim() || "-",
    menghadap: menghadap.trim() || "-",
    catatanKhusus,
    jabatanPenandatangan: jabatanPenandatangan.trim() || DEFAULT_JABATAN_TTD,
    namaPenandatangan: namaPenandatangan.trim() || DEFAULT_NAMA_TTD,
    nipPenandatangan: nipPenandatangan.trim(),
    includePelanggaranRingkas,
    includeTandaTerima,
    pelanggaranList,
  };

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    setActionNotice(null);
    try {
      const filename = await downloadSuratPanggilanPdf(payload);
      setActionNotice(`Soft file ${filename} berhasil diunduh.`);
      setTimeout(() => setActionNotice(null), 4000);
    } catch {
      setActionNotice("Gagal membuat soft file PDF. Silakan coba lagi.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handlePrint = async () => {
    if (printingDoc) return;
    setPrintingDoc(true);
    setActionNotice(null);
    try {
      await printSuratPanggilanDocument(payload);
    } catch {
      setActionNotice(
        "Gagal membuka dialog cetak. Gunakan tombol Unduh PDF sebagai alternatif.",
      );
    } finally {
      setPrintingDoc(false);
    }
  };

  const handleResetDefaults = () => {
    setNomorSurat(buildDefaultNomorSurat());
    setJadwalHariTanggal(buildDefaultJadwalTanggal());
    setJadwalWaktu(DEFAULT_WAKTU);
    setJadwalRuangan(DEFAULT_RUANGAN);
    setMenghadap(DEFAULT_MENGHADAP);
    setCatatanKhusus(DEFAULT_CATATAN);
    setJabatanPenandatangan(DEFAULT_JABATAN_TTD);
    setNamaPenandatangan(DEFAULT_NAMA_TTD);
    setNipPenandatangan(DEFAULT_NIP_TTD);
    setIncludeTandaTerima(true);
    setIncludePelanggaranRingkas(pelanggaranList.length > 0);
  };

  const previewPelanggaran =
    includePelanggaranRingkas && pelanggaranList.length > 0
      ? pelanggaranList.slice(0, 4)
      : [];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <button
        type="button"
        aria-label="Tutup pratinjau surat panggilan"
        tabIndex={-1}
        onClick={onClose}
        className="fixed inset-0 cursor-default bg-transparent"
      />
      {/* Modal Container */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="surat-panggilan-title"
        className="relative z-10 bg-white rounded-2xl shadow-2xl w-full max-w-6xl h-[94dvh] max-h-[94dvh] flex flex-col overflow-hidden border border-slate-200/90"
      >
        {/* Top Toolbar */}
        <div className="px-4 py-3 sm:px-5 bg-white border-b border-slate-200/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#EEF5FF] border border-[#DCE7FB] text-[#2563EB]">
              <FileText className="w-4 h-4" />
            </span>
            <div className="min-w-0 flex-1">
              <h3
                id="surat-panggilan-title"
                className="font-extrabold text-sm sm:text-[15px] text-[#172554] truncate"
              >
                Surat Pemanggilan Resmi Orang Tua / Wali
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                {siswa.nama} ({siswa.kelas || "-"}) ·{" "}
                <span className="font-semibold text-rose-600">
                  {totalPoin} poin
                </span>{" "}
                · {statusPembinaan}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              className="press flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-full bg-[#EEF5FF] hover:bg-[#DCEAFE] text-[#2563EB] font-bold text-xs px-3.5 py-2 min-h-[38px] transition cursor-pointer disabled:opacity-60"
              title="Unduh soft file resmi dalam format PDF (A4)"
            >
              {downloadingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>{downloadingPdf ? "Membuat PDF..." : "Unduh PDF"}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={printingDoc}
              className="press flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white font-bold text-xs px-4 py-2 min-h-[38px] shadow-[0_6px_16px_rgba(37,99,235,0.24)] transition cursor-pointer disabled:opacity-60"
              title="Cetak langsung ke printer (kertas A4 bersih)"
            >
              {printingDoc ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Printer className="w-4 h-4" />
              )}
              <span>{printingDoc ? "Menyiapkan..." : "Cetak Berkas"}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 transition cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center"
              title="Tutup (Esc)"
              aria-label="Tutup pratinjau surat"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Status Feedback Bar */}
        {actionNotice && (
          <div className="px-4 py-2 bg-[#E9FBF2] border-b border-emerald-200/80 text-emerald-800 text-xs font-semibold flex items-center gap-2 shrink-0">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="truncate">{actionNotice}</span>
          </div>
        )}

        {/* Mobile / Tablet Switcher: Pratinjau vs Edit Isi Surat */}
        <div className="lg:hidden px-4 py-2 bg-[#F4F8FF] border-b border-slate-200/80 flex items-center gap-2 shrink-0">
          <div className="grid grid-cols-2 w-full rounded-full bg-[#E5EEFD] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMobileView("preview")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 font-bold transition cursor-pointer ${
                mobileView === "preview"
                  ? "bg-[#2563EB] text-white shadow-xs"
                  : "text-[#172554]/75"
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Pratinjau A4</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileView("edit")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 font-bold transition cursor-pointer ${
                mobileView === "edit"
                  ? "bg-[#2563EB] text-white shadow-xs"
                  : "text-[#172554]/75"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Atur Isi Surat</span>
            </button>
          </div>
        </div>

        {/* Main Split Body */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* PANEL KIRI: Pengaturan Isi & Jadwal Surat */}
          <aside
            className={`${
              mobileView === "edit" ? "flex" : "hidden"
            } lg:flex flex-col w-full lg:w-[320px] xl:w-[348px] shrink-0 bg-[#F8FAFF] border-r border-slate-200/90 overflow-y-auto`}
          >
            <div className="p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#2563EB]" />
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#172554]">
                    Pengaturan Surat
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-[#2563EB] transition cursor-pointer"
                  title="Kembalikan ke isian standar"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="sp-nomor" className={labelCls}>
                    Nomor Surat
                  </label>
                  <input
                    id="sp-nomor"
                    type="text"
                    value={nomorSurat}
                    onChange={(e) => setNomorSurat(e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div>
                  <label htmlFor="sp-tanggal" className={labelCls}>
                    Hari / Tanggal Pertemuan
                  </label>
                  <input
                    id="sp-tanggal"
                    type="text"
                    value={jadwalHariTanggal}
                    onChange={(e) => setJadwalHariTanggal(e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label htmlFor="sp-waktu" className={labelCls}>
                    Pukul / Waktu
                  </label>
                  <input
                    id="sp-waktu"
                    type="text"
                    value={jadwalWaktu}
                    onChange={(e) => setJadwalWaktu(e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label htmlFor="sp-ruangan" className={labelCls}>
                    Tempat / Ruangan
                  </label>
                  <input
                    id="sp-ruangan"
                    type="text"
                    value={jadwalRuangan}
                    onChange={(e) => setJadwalRuangan(e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label htmlFor="sp-menghadap" className={labelCls}>
                    Menghadap
                  </label>
                  <input
                    id="sp-menghadap"
                    type="text"
                    value={menghadap}
                    onChange={(e) => setMenghadap(e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div className="pt-2 border-t border-slate-200/80 space-y-2.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Pejabat Penandatangan (Kanan)
                  </p>
                  <div>
                    <label htmlFor="sp-jabatan" className={labelCls}>
                      Jabatan
                    </label>
                    <input
                      id="sp-jabatan"
                      type="text"
                      value={jabatanPenandatangan}
                      onChange={(e) => setJabatanPenandatangan(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="sp-penandatangan" className={labelCls}>
                      Nama Lengkap
                    </label>
                    <input
                      id="sp-penandatangan"
                      type="text"
                      value={namaPenandatangan}
                      onChange={(e) => setNamaPenandatangan(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="sp-nip" className={labelCls}>
                      NIP (Opsional)
                    </label>
                    <input
                      id="sp-nip"
                      type="text"
                      value={nipPenandatangan}
                      onChange={(e) => setNipPenandatangan(e.target.value)}
                      placeholder="Kosongkan bila tidak ada"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/80">
                  <label htmlFor="sp-catatan" className={labelCls}>
                    Catatan Khusus
                  </label>
                  <textarea
                    id="sp-catatan"
                    rows={3}
                    value={catatanKhusus}
                    onChange={(e) => setCatatanKhusus(e.target.value)}
                    className={`${inputCls} resize-none leading-relaxed`}
                  />
                </div>

                <div className="pt-2 border-t border-slate-200/80 space-y-2">
                  {pelanggaranList.length > 0 && (
                    <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={includePelanggaranRingkas}
                        onChange={(e) =>
                          setIncludePelanggaranRingkas(e.target.checked)
                        }
                        className="mt-0.5 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                      />
                      <span>
                        Sertakan ringkasan pelanggaran terbaru (
                        {Math.min(pelanggaranList.length, 4)} catatan)
                      </span>
                    </label>
                  )}

                  <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeTandaTerima}
                      onChange={(e) => setIncludeTandaTerima(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                    />
                    <span>Sertakan potongan tanda terima orang tua / wali</span>
                  </label>
                </div>
              </div>
            </div>
          </aside>

          {/* PANEL KANAN: Pratinjau Kertas A4 (Bebas Clipping Scroll, Proporsional) */}
          <div
            className={`${
              mobileView === "preview" ? "block" : "hidden"
            } lg:block flex-1 min-w-0 overflow-y-auto bg-[#E9EFF8] p-3 sm:p-6 lg:p-8`}
          >
            <div className="mx-auto w-full max-w-[794px] bg-white rounded-md shadow-[0_12px_36px_rgba(15,23,42,0.12)] border border-slate-200/90 px-5 py-6 sm:px-11 sm:py-10 text-slate-900 font-serif leading-relaxed text-[12.5px] sm:text-[13.5px]">
              {/* KOP SURAT RESMI SMKN 21 + LOGO */}
              <div className="flex items-center gap-3 sm:gap-5 pb-3 border-b-[3px] border-slate-900 relative mb-5">
                <img
                  src={logoSMKN21}
                  alt="Logo SMK Negeri 21 Jakarta"
                  className="w-12 sm:w-16 h-auto object-contain shrink-0 select-none"
                />
                <div className="flex-1 text-center min-w-0 sm:pr-4">
                  <p className="text-[10px] sm:text-[12px] font-semibold tracking-wide uppercase text-slate-800 leading-tight">
                    {SCHOOL_PROFILE.provinsi}
                  </p>
                  <p className="text-[11px] sm:text-[13px] font-bold tracking-wide uppercase text-slate-900 leading-tight mt-0.5">
                    {SCHOOL_PROFILE.dinas}
                  </p>
                  <h2 className="text-[15px] sm:text-[19px] font-black tracking-wider uppercase text-slate-950 font-sans leading-tight mt-0.5">
                    {SCHOOL_PROFILE.namaResmiKop}
                  </h2>
                  <p className="text-[10px] sm:text-[11px] text-slate-600 font-sans mt-1 leading-snug">
                    {SCHOOL_PROFILE.alamat} • Telepon: {SCHOOL_PROFILE.telepon}
                  </p>
                  <p className="text-[9.5px] sm:text-[10.5px] text-slate-500 font-sans leading-snug">
                    Pos-el: {SCHOOL_PROFILE.email} • NPSN: {SCHOOL_PROFILE.npsn}
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 -bottom-[5px] border-b border-slate-900"
                />
              </div>

              {/* Header Surat (2 Kolom Sejajar Tanpa Tabrakan) */}
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_215px] gap-4 items-start mb-5 text-[12px] sm:text-[13px]">
                <table role="presentation" className="w-full border-collapse">
                  <tbody>
                    <tr>
                      <td className="w-[70px] py-0.5 align-top">Nomor</td>
                      <td className="w-[12px] py-0.5 align-top text-center">
                        :
                      </td>
                      <td className="py-0.5 align-top font-mono font-semibold break-all">
                        {nomorSurat || "-"}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-0.5 align-top">Lampiran</td>
                      <td className="py-0.5 align-top text-center">:</td>
                      <td className="py-0.5 align-top">
                        1 (satu) Berkas Rekam Disiplin
                      </td>
                    </tr>
                    <tr>
                      <td className="py-0.5 align-top">Perihal</td>
                      <td className="py-0.5 align-top text-center">:</td>
                      <td className="py-0.5 align-top font-bold underline underline-offset-2">
                        Pemanggilan Orang Tua / Wali Murid ({statusPembinaan})
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="sm:pl-2">
                  <p className="sm:text-right mb-2">Jakarta, {todayStr}</p>
                  <p className="leading-snug">
                    Kepada Yth.
                    <br />
                    Bapak / Ibu Orang Tua / Wali dari:
                    <br />
                    <strong className="text-slate-950">{siswa.nama}</strong>
                    <br />
                    di Tempat
                  </p>
                </div>
              </div>

              {/* Isi Surat */}
              <div className="space-y-3 text-justify text-slate-800">
                <p>Dengan hormat,</p>
                <p>
                  Sehubungan dengan evaluasi ketertiban dan kedisiplinan peserta
                  didik di lingkungan SMK Negeri 21 Jakarta, bersama ini kami
                  memberitahukan bahwa putra/putri Bapak/Ibu:
                </p>

                {/* Kotak Identitas Siswa (Titik Dua Lurus Sempurna) */}
                <div className="bg-slate-50/90 px-4 py-3 rounded-lg border border-slate-200 text-[12px] sm:text-[12.5px] font-sans">
                  <table role="presentation" className="w-full border-collapse">
                    <tbody>
                      <tr>
                        <td className="w-[116px] sm:w-[132px] py-0.5 align-top text-slate-500">
                          Nama Lengkap
                        </td>
                        <td className="w-[12px] py-0.5 align-top text-center text-slate-500">
                          :
                        </td>
                        <td className="py-0.5 align-top font-bold text-slate-900">
                          {siswa.nama}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 align-top text-slate-500">
                          NIS / NISN
                        </td>
                        <td className="py-0.5 align-top text-center text-slate-500">
                          :
                        </td>
                        <td className="py-0.5 align-top text-slate-800">
                          {siswa.nis || "-"} / {siswa.nisn || "-"}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 align-top text-slate-500">
                          Kelas / Jurusan
                        </td>
                        <td className="py-0.5 align-top text-center text-slate-500">
                          :
                        </td>
                        <td className="py-0.5 align-top font-semibold text-slate-900">
                          {siswa.kelas || "-"}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 align-top text-slate-500">
                          Akumulasi Poin
                        </td>
                        <td className="py-0.5 align-top text-center text-slate-500">
                          :
                        </td>
                        <td className="py-0.5 align-top font-bold text-rose-700">
                          {totalPoin} Poin (Status: {statusPembinaan})
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Ringkasan Pelanggaran Terbaru (Opsional) */}
                {previewPelanggaran.length > 0 && (
                  <div className="text-[12px] text-slate-800 space-y-1">
                    <p className="font-bold">
                      Ringkasan catatan pelanggaran terbaru:
                    </p>
                    <ol className="list-decimal pl-5 space-y-0.5">
                      {previewPelanggaran.map((p, idx) => (
                        <li key={idx}>
                          {formatShortDate(p)} —{" "}
                          {p.jenis_pelanggaran || "Pelanggaran tata tertib"}{" "}
                          <strong>(+{p.poin ?? 0} poin)</strong>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                <p>
                  Berdasarkan Buku Saku Tata Tertib Peserta Didik SMK Negeri 21
                  Jakarta, akumulasi poin tersebut telah mencapai ambang batas
                  tindak lanjut <strong>{statusPembinaan}</strong>. Oleh karena
                  itu, kami mengharapkan kehadiran Bapak/Ibu Orang Tua/Wali
                  pada:
                </p>

                {/* Rincian Pertemuan */}
                <div className="pl-2 sm:pl-6 text-[12px] sm:text-[12.5px] font-sans">
                  <table role="presentation" className="w-full border-collapse">
                    <tbody>
                      <tr>
                        <td className="w-[108px] sm:w-[120px] py-0.5 align-top text-slate-600">
                          Hari / Tanggal
                        </td>
                        <td className="w-[12px] py-0.5 align-top text-center text-slate-600">
                          :
                        </td>
                        <td className="py-0.5 align-top font-semibold text-slate-900">
                          {jadwalHariTanggal || "-"}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 align-top text-slate-600">
                          Pukul
                        </td>
                        <td className="py-0.5 align-top text-center text-slate-600">
                          :
                        </td>
                        <td className="py-0.5 align-top font-semibold text-slate-900">
                          {jadwalWaktu || "-"}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 align-top text-slate-600">
                          Tempat
                        </td>
                        <td className="py-0.5 align-top text-center text-slate-600">
                          :
                        </td>
                        <td className="py-0.5 align-top font-semibold text-slate-900">
                          {jadwalRuangan || "-"}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 align-top text-slate-600">
                          Menghadap
                        </td>
                        <td className="py-0.5 align-top text-center text-slate-600">
                          :
                        </td>
                        <td className="py-0.5 align-top font-semibold text-slate-900">
                          {menghadap || "-"}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {catatanKhusus.trim() && <p>{catatanKhusus.trim()}</p>}

                <p>
                  Demikian surat pemanggilan ini kami sampaikan. Atas perhatian,
                  kehadiran, dan kerja sama Bapak/Ibu demi kelancaran pembinaan
                  putra/putri kita, kami ucapkan terima kasih.
                </p>
              </div>

              {/* Blok Tanda Tangan Resmi (2 Kolom Seimbang) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-8 text-[12px] sm:text-[12.5px] font-sans">
                <div>
                  <p>Mengetahui,</p>
                  <p className="font-semibold text-slate-800">
                    Kepala {SCHOOL_PROFILE.nama}
                  </p>
                  <div className="h-16 sm:h-20" />
                  <p className="font-bold text-slate-950 underline underline-offset-2">
                    {SCHOOL_PROFILE.kepsek.nama}
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    NIP.{" "}
                    {SCHOOL_PROFILE.kepsek.nipFormatted ||
                      SCHOOL_PROFILE.kepsek.nip}
                  </p>
                </div>

                <div>
                  <p>Jakarta, {todayStr}</p>
                  <p className="font-semibold text-slate-800">
                    {jabatanPenandatangan || DEFAULT_JABATAN_TTD}
                  </p>
                  <div className="h-16 sm:h-20" />
                  <p className="font-bold text-slate-950 underline underline-offset-2">
                    {namaPenandatangan || DEFAULT_NAMA_TTD}
                  </p>
                  {nipPenandatangan.trim() && (
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      NIP. {nipPenandatangan.trim()}
                    </p>
                  )}
                </div>
              </div>

              {/* Potongan Tanda Terima Orang Tua / Wali */}
              {includeTandaTerima && (
                <div className="mt-7 pt-4 border-t border-dashed border-slate-400 text-[11px] font-sans text-slate-700 space-y-2">
                  <p className="font-bold text-slate-900 tracking-wide">
                    TANDA TERIMA SURAT PEMANGGILAN ORANG TUA / WALI
                  </p>
                  <p>
                    Telah diterima surat pemanggilan nomor{" "}
                    <strong className="font-mono">{nomorSurat || "-"}</strong>{" "}
                    atas nama <strong>{siswa.nama}</strong> ({siswa.kelas || "-"}
                    ).
                  </p>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-3 text-slate-600">
                    <span>Diterima tanggal : ________________________</span>
                    <span>Orang Tua / Wali : ________________________</span>
                  </div>
                </div>
              )}

              {/* Footer Dokumen */}
              <div className="mt-6 pt-2.5 border-t border-slate-200 text-[10px] text-slate-400 font-sans italic flex flex-col sm:flex-row sm:justify-between gap-1">
                <span>
                  Dokumen Administrasi Kesiswaan · {SCHOOL_PROFILE.nama}
                </span>
                <span>Dokumen Sah Administrasi Sekolah</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
