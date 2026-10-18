import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Pencil,
  RefreshCw,
} from "lucide-react";
import api from "../../services/api";
import Sheet, { SheetBody, SheetFooter, SheetHeader } from "../ui/Sheet";
import Button from "../ui/Button";
import CustomDropdown from "../CustomDropdown";
import { SCHOOL_PROFILE } from "../../constants/schoolProfile";

interface SudinRekapPerKelas {
  kelas: string;
  total_siswa: number;
  hari_efektif: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
  total_absen: number;
  persentase_kehadiran: number | string;
}

interface SudinRingkasan {
  total_siswa: number;
  total_kelas: number;
  total_hadir: number;
  total_sakit: number;
  total_izin: number;
  total_alpa: number;
  total_absen: number;
  persentase_kehadiran: number | string;
}

interface SudinMeta {
  pemerintah: string;
  dinas: string;
  sudin: string;
  sekolah: string;
  npsn: string;
  alamat: string;
  nama_bulan: string;
  tahun: number;
  hari_efektif: number;
}

interface SudinResponse {
  success: boolean;
  meta: SudinMeta;
  ringkasan_sekolah: SudinRingkasan;
  rekap_per_kelas: SudinRekapPerKelas[];
  message?: string;
}

interface Penandatangan {
  kepalaSekolah: string;
  nip: string;
  petugas: string;
}

interface ModalExportLaporanSudinProps {
  isOpen: boolean;
  onClose: () => void;
}

const BULAN_OPTIONS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const DEFAULT_PENANDATANGAN: Penandatangan = {
  kepalaSekolah: SCHOOL_PROFILE.kepsek.nama,
  nip: SCHOOL_PROFILE.kepsek.nipFormatted || "19670331 199003 2 002",
  petugas: "Pengelola Presensi SMKN 21",
};

const STORAGE_KEY = "sudin_penandatangan";

function loadPenandatangan(): Penandatangan {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Penandatangan>;
      // Deteksi dan bersihkan cache lama jika berisi NIP usang
      const cleanNip = (p.nip || "").replace(/\D/g, "");
      const isLegacyNip =
        cleanNip === "196904151994121002" ||
        cleanNip === "196803151993031004" ||
        !cleanNip;

      return {
        kepalaSekolah: p.kepalaSekolah || DEFAULT_PENANDATANGAN.kepalaSekolah,
        nip: isLegacyNip ? DEFAULT_PENANDATANGAN.nip : p.nip || DEFAULT_PENANDATANGAN.nip,
        petugas: p.petugas || DEFAULT_PENANDATANGAN.petugas,
      };
    }
  } catch {
    /* penyimpanan tidak tersedia: pakai nilai bawaan */
  }
  return DEFAULT_PENANDATANGAN;
}

function savePenandatangan(p: Penandatangan) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* abaikan */
  }
}

function useDebounced<T>(value: T, delayMs: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), delayMs);
    return () => window.clearTimeout(t);
  }, [value, delayMs]);
  return v;
}

const tanggalCetak = () =>
  `Jakarta, ${new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  })}`;

const pct = (v: number | string) => `${v}%`;
const pctNumber = (v: number | string) =>
  Math.max(0, Math.min(100, Number(v) || 0));

/* ------------------------------------------------------------------ ekspor */

async function exportExcel(data: SudinResponse, sig: Penandatangan) {
  const XLSX = await import("xlsx");
  const { meta, rekap_per_kelas: rekap, ringkasan_sekolah: summary } = data;

  const aoaData: (string | number)[][] = [
    [meta.pemerintah],
    [meta.dinas],
    [meta.sudin],
    [meta.sekolah],
    [`NPSN: ${meta.npsn} | Alamat: ${meta.alamat}`],
    [],
    ["LAPORAN REKAPITULASI KEHADIRAN PESERTA DIDIK BULANAN"],
    [
      `Periode: Bulan ${meta.nama_bulan} ${meta.tahun} | Hari Efektif Belajar (HEB): ${meta.hari_efektif} Hari`,
    ],
    [],
    [
      "No",
      "Kelas / Konsentrasi Keahlian",
      "Jumlah Siswa",
      "Hari Efektif",
      "Hadir (H)",
      "Sakit (S)",
      "Izin (I)",
      "Alpa (A)",
      "Total Absen (S+I+A)",
      "Persentase Kehadiran (%)",
    ],
  ];

  rekap.forEach((item, idx) => {
    aoaData.push([
      idx + 1,
      item.kelas,
      item.total_siswa,
      item.hari_efektif,
      item.hadir,
      item.sakit,
      item.izin,
      item.alpa,
      item.total_absen,
      pct(item.persentase_kehadiran),
    ]);
  });

  aoaData.push([
    "",
    "TOTAL / RATA-RATA KESELURUHAN",
    summary.total_siswa,
    meta.hari_efektif,
    summary.total_hadir,
    summary.total_sakit,
    summary.total_izin,
    summary.total_alpa,
    summary.total_absen,
    pct(summary.persentase_kehadiran),
  ]);

  aoaData.push([], []);
  aoaData.push(["", "", "", "", "", "", "", tanggalCetak()]);
  aoaData.push([
    "",
    "Mengetahui,",
    "",
    "",
    "",
    "",
    "",
    "Petugas Pengelola Presensi,",
  ]);
  aoaData.push(["", "Kepala SMK Negeri 21 Jakarta", "", "", "", "", "", ""]);
  aoaData.push([], [], []);
  aoaData.push(["", sig.kepalaSekolah, "", "", "", "", "", sig.petugas]);
  aoaData.push([
    "",
    `NIP. ${sig.nip}`,
    "",
    "",
    "",
    "",
    "",
    "SMK Negeri 21 Jakarta",
  ]);

  const ws = XLSX.utils.aoa_to_sheet(aoaData);
  ws["!cols"] = [6, 30, 14, 14, 12, 10, 10, 10, 20, 24].map((wch) => ({ wch }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    ws,
    `Sudin_${meta.nama_bulan}_${meta.tahun}`,
  );
  XLSX.writeFile(
    wb,
    `Laporan_Bulanan_Sudin_Disdik_${meta.nama_bulan}_${meta.tahun}_SMKN21.xlsx`,
  );
}

async function exportPdf(data: SudinResponse, sig: Penandatangan) {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const { meta, rekap_per_kelas: rekap, ringkasan_sekolah: summary } = data;

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Kop surat
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(20, 20, 20);
  doc.text(meta.pemerintah, pageWidth / 2, 13, { align: "center" });
  doc.setFontSize(13);
  doc.text(meta.dinas, pageWidth / 2, 18, { align: "center" });
  doc.setFontSize(11);
  doc.text(meta.sudin, pageWidth / 2, 23, { align: "center" });
  doc.setFontSize(14);
  doc.text(meta.sekolah, pageWidth / 2, 28, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  doc.text(`NPSN: ${meta.npsn} | ${meta.alamat}`, pageWidth / 2, 33, {
    align: "center",
  });

  doc.setLineWidth(0.8);
  doc.setDrawColor(20, 20, 20);
  doc.line(14, 36, pageWidth - 14, 36);
  doc.setLineWidth(0.2);
  doc.line(14, 37.2, pageWidth - 14, 37.2);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(20, 20, 20);
  doc.text(
    "LAPORAN BULANAN REKAPITULASI KEHADIRAN PESERTA DIDIK",
    pageWidth / 2,
    44,
    {
      align: "center",
    },
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(60, 60, 60);
  doc.text(
    `Periode: Bulan ${meta.nama_bulan} ${meta.tahun}  |  Hari Efektif Belajar (HEB): ${meta.hari_efektif} Hari`,
    pageWidth / 2,
    49,
    { align: "center" },
  );

  const tableRows: (string | number)[][] = rekap.map((item, idx) => [
    idx + 1,
    item.kelas,
    item.total_siswa,
    item.hari_efektif,
    item.hadir,
    item.sakit,
    item.izin,
    item.alpa,
    item.total_absen,
    pct(item.persentase_kehadiran),
  ]);
  tableRows.push([
    "",
    "TOTAL / RATA-RATA",
    summary.total_siswa,
    meta.hari_efektif,
    summary.total_hadir,
    summary.total_sakit,
    summary.total_izin,
    summary.total_alpa,
    summary.total_absen,
    pct(summary.persentase_kehadiran),
  ]);

  autoTable(doc, {
    startY: 53,
    head: [
      [
        "No",
        "Kelas / Konsentrasi Keahlian",
        "Siswa",
        "HEB",
        "Hadir (H)",
        "Sakit (S)",
        "Izin (I)",
        "Alpa (A)",
        "Total Absen",
        "% Hadir",
      ],
    ],
    body: tableRows,
    theme: "grid",
    headStyles: {
      fillColor: [30, 58, 138],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.5,
      halign: "center",
      valign: "middle",
      cellPadding: 2.5,
    },
    styles: { fontSize: 8, cellPadding: 2, valign: "middle" },
    columnStyles: {
      0: { halign: "center", cellWidth: 10 },
      1: { halign: "left", fontStyle: "bold" },
      2: { halign: "center", cellWidth: 16 },
      3: { halign: "center", cellWidth: 14 },
      4: { halign: "center", cellWidth: 20 },
      5: { halign: "center", cellWidth: 18 },
      6: { halign: "center", cellWidth: 18 },
      7: { halign: "center", cellWidth: 18 },
      8: { halign: "center", cellWidth: 22 },
      9: { halign: "center", fontStyle: "bold", cellWidth: 22 },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14, bottom: 45 },
  });

  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 53;
  const finalY = lastY + 8;
  const pageHeight = doc.internal.pageSize.getHeight();
  const needsNewPage = finalY > pageHeight - 35;
  const signY = needsNewPage ? 15 : finalY;
  if (needsNewPage) doc.addPage();

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(30, 30, 30);

  doc.text("Mengetahui,", 25, signY);
  doc.text("Kepala SMK Negeri 21 Jakarta", 25, signY + 4.5);
  doc.setFont("helvetica", "bold");
  doc.text(sig.kepalaSekolah, 25, signY + 22);
  doc.setFont("helvetica", "normal");
  doc.text(`NIP. ${sig.nip}`, 25, signY + 26);

  doc.text(tanggalCetak(), pageWidth - 80, signY);
  doc.text("Pengelola Sistem Presensi,", pageWidth - 80, signY + 4.5);
  doc.setFont("helvetica", "bold");
  doc.text(sig.petugas, pageWidth - 80, signY + 22);
  doc.setFont("helvetica", "normal");
  doc.text("SMK Negeri 21 Jakarta", pageWidth - 80, signY + 26);

  doc.save(
    `Laporan_Bulanan_Sudin_Disdik_${meta.nama_bulan}_${meta.tahun}_SMKN21.pdf`,
  );
}

/* --------------------------------------------------------------- komponen */

const fieldClass =
  "w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500";

export default function ModalExportLaporanSudin({
  isOpen,
  onClose,
}: ModalExportLaporanSudinProps) {
  const now = new Date();
  const currentYear = now.getFullYear();

  const [bulan, setBulan] = useState(now.getMonth() + 1);
  const [tahun, setTahun] = useState(currentYear);
  const [hariInput, setHariInput] = useState("22");
  const [sig, setSig] = useState<Penandatangan>(loadPenandatangan);
  const [editSig, setEditSig] = useState(false);

  const [data, setData] = useState<SudinResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [exporting, setExporting] = useState<"xlsx" | "pdf" | null>(null);
  const [exportMsg, setExportMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const hariDebounced = useDebounced(hariInput, 400);
  const hari = Number.parseInt(hariDebounced, 10);
  const hariValid = Number.isInteger(hari) && hari >= 1 && hari <= 31;
  const hariPending = hariInput !== hariDebounced;
  const hariInputValid =
    /^\d{1,2}$/.test(hariInput) &&
    Number(hariInput) >= 1 &&
    Number(hariInput) <= 31;

  const reqRef = useRef(0);

  const fetchData = useCallback(async () => {
    const id = ++reqRef.current;
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await api.get<SudinResponse>("/rekap/laporan_sudin", {
        params: { bulan, tahun, hari_efektif: hari },
      });
      if (id !== reqRef.current) return;
      if (res.data?.success) {
        setData(res.data);
      } else {
        setData(null);
        setErrorMsg(res.data?.message || "Rekap bulanan tidak dapat dimuat.");
      }
    } catch (err: unknown) {
      if (id !== reqRef.current) return;
      setData(null);
      setErrorMsg(
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Terjadi kesalahan saat memuat data laporan.",
      );
    } finally {
      if (id === reqRef.current) setLoading(false);
    }
  }, [bulan, tahun, hari]);

  useEffect(() => {
    if (isOpen && hariValid) {
      setExportMsg(null);
      void fetchData();
    }
  }, [isOpen, hariValid, fetchData]);

  const updateSig = (patch: Partial<Penandatangan>) => {
    const next = { ...sig, ...patch };
    setSig(next);
    savePenandatangan(next);
  };

  const canExport =
    Boolean(data?.rekap_per_kelas?.length) &&
    !loading &&
    !hariPending &&
    exporting === null;

  const runExport = async (kind: "xlsx" | "pdf") => {
    if (!data) return;
    setExporting(kind);
    setExportMsg(null);
    try {
      if (kind === "xlsx") await exportExcel(data, sig);
      else await exportPdf(data, sig);
      setExportMsg({
        ok: true,
        text: `Berkas ${kind === "xlsx" ? "Excel" : "PDF"} periode ${data.meta.nama_bulan} ${data.meta.tahun} sudah diunduh.`,
      });
    } catch (err: unknown) {
      console.error("Gagal mengekspor laporan:", err);
      setExportMsg({
        ok: false,
        text: `Berkas gagal dibuat${err instanceof Error ? `: ${err.message}` : "."}`,
      });
    } finally {
      setExporting(null);
    }
  };

  const summary = data?.ringkasan_sekolah;

  return (
    <Sheet isOpen={isOpen} onClose={onClose} size="xl" labelledBy="sudin-title">
      <SheetHeader
        id="sudin-title"
        title="Laporan Bulanan Sudin"
        subtitle="Rekapitulasi kehadiran peserta didik per kelas, siap diunduh dalam Excel atau PDF"
        icon={<Building2 className="h-5 w-5 text-blue-700" />}
        onClose={onClose}
      />
      <SheetBody className="space-y-5">
        <section
          aria-label="Parameter laporan"
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="sudin-bulan"
              className="text-sm font-semibold text-slate-800"
            >
              Bulan
            </label>
            <CustomDropdown
              value={bulan}
              onChange={(val) => setBulan(Number(val))}
              options={BULAN_OPTIONS.map((label, i) => ({
                value: i + 1,
                label,
              }))}
              size="md"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="sudin-tahun"
              className="text-sm font-semibold text-slate-800"
            >
              Tahun
            </label>
            <CustomDropdown
              value={tahun}
              onChange={(val) => setTahun(Number(val))}
              options={[currentYear, currentYear - 1, currentYear - 2].map(
                (y) => ({
                  value: y,
                  label: String(y),
                }),
              )}
              size="md"
            />
          </div>
          <div className="col-span-2 space-y-1.5">
            <label
              htmlFor="sudin-heb"
              className="text-sm font-semibold text-slate-800"
            >
              Hari efektif belajar (HEB)
            </label>
            <input
              id="sudin-heb"
              type="text"
              inputMode="numeric"
              value={hariInput}
              onChange={(e) =>
                setHariInput(e.target.value.replace(/\D/g, "").slice(0, 2))
              }
              aria-invalid={!hariInputValid}
              aria-describedby="sudin-heb-help"
              className={`${fieldClass} sm:max-w-[50%]`}
            />
            <p
              id="sudin-heb-help"
              className={`text-xs ${hariInputValid ? "text-slate-500" : "font-semibold text-rose-600"}`}
            >
              {hariInputValid
                ? "Sesuaikan dengan kalender akademik bulan ini (1 sampai 31)."
                : "Isi angka antara 1 dan 31."}
            </p>
          </div>
        </section>

        <section
          aria-label="Penandatangan"
          className="rounded-xl border border-slate-200 bg-slate-50 p-3"
        >
          {!editSig ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-slate-700">
                <span className="font-semibold">Penandatangan:</span>{" "}
                {sig.kepalaSekolah} (NIP {sig.nip}); petugas {sig.petugas}
              </p>
              <button
                type="button"
                onClick={() => setEditSig(true)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-bold text-blue-700 hover:bg-blue-50 cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                Ubah
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="sig-kepsek"
                    className="text-sm font-semibold text-slate-800"
                  >
                    Kepala sekolah
                  </label>
                  <input
                    id="sig-kepsek"
                    type="text"
                    value={sig.kepalaSekolah}
                    onChange={(e) =>
                      updateSig({ kepalaSekolah: e.target.value })
                    }
                    className={fieldClass}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="sig-nip"
                    className="text-sm font-semibold text-slate-800"
                  >
                    NIP kepala sekolah
                  </label>
                  <input
                    id="sig-nip"
                    type="text"
                    value={sig.nip}
                    onChange={(e) => updateSig({ nip: e.target.value })}
                    className={fieldClass}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="sig-petugas"
                    className="text-sm font-semibold text-slate-800"
                  >
                    Petugas pengelola
                  </label>
                  <input
                    id="sig-petugas"
                    type="text"
                    value={sig.petugas}
                    onChange={(e) => updateSig({ petugas: e.target.value })}
                    className={fieldClass}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-500">
                  Tersimpan di perangkat ini dan dipakai pada laporan
                  berikutnya.
                </p>
                <button
                  type="button"
                  onClick={() => setEditSig(false)}
                  className="min-h-9 rounded-lg px-3 text-xs font-bold text-blue-700 hover:bg-blue-50 cursor-pointer"
                >
                  Selesai
                </button>
              </div>
            </div>
          )}
        </section>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1">
              <p>{errorMsg}</p>
              <button
                type="button"
                onClick={() => void fetchData()}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-rose-800 underline cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Coba lagi
              </button>
            </div>
          </div>
        )}

        {summary && (
          <section
            aria-label="Ringkasan sekolah"
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
          >
            <SummaryCard
              tone="blue"
              label="Siswa terdata"
              value={summary.total_siswa}
            />
            <SummaryCard
              tone="emerald"
              label="Total hadir"
              value={summary.total_hadir}
            />
            <SummaryCard
              tone="amber"
              label="Total tidak hadir"
              value={summary.total_absen}
              hint={`Sakit ${summary.total_sakit} / Izin ${summary.total_izin} / Alpa ${summary.total_alpa}`}
            />
            <SummaryCard
              tone="indigo"
              label="Kehadiran sekolah"
              value={pct(summary.persentase_kehadiran)}
            />
          </section>
        )}

        <section
          aria-label="Pratinjau per kelas"
          className="overflow-hidden rounded-2xl border border-slate-200"
        >
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100 px-4 py-2.5">
            <h4 className="text-sm font-bold text-slate-800">
              Kehadiran per kelas
              {data ? ` - ${data.meta.nama_bulan} ${data.meta.tahun}` : ""}
            </h4>
            {(loading || hariPending) && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                <Loader2 className="h-4 w-4 animate-spin" />
                Memuat
              </span>
            )}
          </div>

          <div
            className={`max-h-72 overflow-auto ${loading ? "opacity-60" : ""}`}
          >
            {data && data.rekap_per_kelas.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Belum ada data kehadiran untuk periode ini.
              </p>
            ) : data ? (
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                  <tr>
                    <th scope="col" className="w-10 px-3 py-2 text-center">
                      No
                    </th>
                    <th scope="col" className="px-3 py-2">
                      Kelas
                    </th>
                    <th scope="col" className="px-2 py-2 text-center">
                      Siswa
                    </th>
                    <th scope="col" className="px-2 py-2 text-center">
                      Hadir
                    </th>
                    <th scope="col" className="px-2 py-2 text-center">
                      Sakit
                    </th>
                    <th scope="col" className="px-2 py-2 text-center">
                      Izin
                    </th>
                    <th scope="col" className="px-2 py-2 text-center">
                      Alpa
                    </th>
                    <th scope="col" className="px-2 py-2 text-center">
                      Absen
                    </th>
                    <th scope="col" className="min-w-32 px-3 py-2">
                      % Hadir
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rekap_per_kelas.map((item, idx) => (
                    <tr key={item.kelas} className="hover:bg-slate-50">
                      <td className="px-3 py-2 text-center text-slate-400">
                        {idx + 1}
                      </td>
                      <th
                        scope="row"
                        className="px-3 py-2 font-bold text-slate-800"
                      >
                        {item.kelas}
                      </th>
                      <td className="px-2 py-2 text-center">
                        {item.total_siswa}
                      </td>
                      <td className="px-2 py-2 text-center font-semibold text-emerald-700">
                        {item.hadir}
                      </td>
                      <td className="px-2 py-2 text-center text-blue-700">
                        {item.sakit}
                      </td>
                      <td className="px-2 py-2 text-center text-amber-700">
                        {item.izin}
                      </td>
                      <td className="px-2 py-2 text-center text-rose-700">
                        {item.alpa}
                      </td>
                      <td className="px-2 py-2 text-center font-bold text-slate-700">
                        {item.total_absen}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-indigo-500"
                              style={{
                                width: `${pctNumber(item.persentase_kehadiran)}%`,
                              }}
                            />
                          </div>
                          <span className="w-14 text-right text-xs font-bold text-indigo-700">
                            {pct(item.persentase_kehadiran)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                {summary && (
                  <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                    <tr>
                      <td className="px-3 py-2" />
                      <th scope="row" className="px-3 py-2">
                        Total
                      </th>
                      <td className="px-2 py-2 text-center">
                        {summary.total_siswa}
                      </td>
                      <td className="px-2 py-2 text-center">
                        {summary.total_hadir}
                      </td>
                      <td className="px-2 py-2 text-center">
                        {summary.total_sakit}
                      </td>
                      <td className="px-2 py-2 text-center">
                        {summary.total_izin}
                      </td>
                      <td className="px-2 py-2 text-center">
                        {summary.total_alpa}
                      </td>
                      <td className="px-2 py-2 text-center">
                        {summary.total_absen}
                      </td>
                      <td className="px-3 py-2 text-right text-xs">
                        {pct(summary.persentase_kehadiran)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            ) : loading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                <span>Menyusun rekap bulanan...</span>
              </div>
            ) : (
              <p className="py-10 text-center text-sm text-slate-500">
                Data akan tampil setelah parameter laporan valid.
              </p>
            )}
          </div>
        </section>

        {exportMsg && (
          <div
            role={exportMsg.ok ? "status" : "alert"}
            className={`flex items-start gap-2.5 rounded-xl border p-3 text-sm ${
              exportMsg.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {exportMsg.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{exportMsg.text}</span>
          </div>
        )}
      </SheetBody>

      <SheetFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          className="w-full sm:w-auto"
        >
          Tutup
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={!canExport}
          onClick={() => void runExport("xlsx")}
          icon={
            exporting === "xlsx" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-4 w-4" />
            )
          }
          className="w-full bg-emerald-600 hover:bg-emerald-700 sm:w-auto"
        >
          Unduh Excel
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={!canExport}
          onClick={() => void runExport("pdf")}
          icon={
            exporting === "pdf" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileText className="h-4 w-4" />
            )
          }
          className="w-full bg-blue-700 hover:bg-blue-800 sm:w-auto"
        >
          Unduh PDF
        </Button>
      </SheetFooter>
    </Sheet>
  );
}

const TONES = {
  blue: "border-blue-200 bg-blue-50/70 text-blue-900",
  emerald: "border-emerald-200 bg-emerald-50/70 text-emerald-900",
  amber: "border-amber-200 bg-amber-50/70 text-amber-900",
  indigo: "border-indigo-200 bg-indigo-50/70 text-indigo-900",
} as const;

function SummaryCard({
  tone,
  label,
  value,
  hint,
}: {
  tone: keyof typeof TONES;
  label: string;
  value: number | string;
  hint?: string;
}) {
  return (
    <div className={`rounded-2xl border p-3 ${TONES[tone]}`}>
      <span className="block text-xs font-semibold opacity-80">{label}</span>
      <p className="mt-0.5 text-2xl font-black leading-tight">{value}</p>
      {hint && <p className="mt-0.5 text-xs opacity-80">{hint}</p>}
    </div>
  );
}
