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
import {
  applyOfficialPageFooters,
  drawOfficialHeader,
  drawOfficialSignatureBlock,
  formatTanggalJakarta,
  formatWibTimestamp,
  getOfficialTableOptions,
  loadSchoolLogoPng,
} from "../../utils/officialPdfLayout";
import { csvSafe } from "../../utils/exportUtils";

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
  embedded?: boolean;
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
        nip: isLegacyNip
          ? DEFAULT_PENANDATANGAN.nip
          : p.nip || DEFAULT_PENANDATANGAN.nip,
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

  const ws = XLSX.utils.aoa_to_sheet(
    aoaData.map((row) => row.map((cell) => csvSafe(cell))),
  );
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
  const [{ default: jsPDF }, { default: autoTable }, logoDataUrl] =
    await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
      loadSchoolLogoPng(),
    ]);
  const { meta, rekap_per_kelas: rekap, ringkasan_sekolah: summary } = data;
  const printedAt = formatWibTimestamp();

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  // KOP Surat Resmi Pemprov DKI / Dinas Pendidikan / Suku Dinas / SMKN 21 + Logo
  const startY = drawOfficialHeader(doc, {
    pemerintah: meta.pemerintah,
    dinas: meta.dinas,
    sudinLine: meta.sudin,
    sekolah: meta.sekolah,
    alamat: meta.alamat,
    npsn: meta.npsn,
    title: "LAPORAN BULANAN REKAPITULASI KEHADIRAN PESERTA DIDIK",
    subtitle: `Periode: Bulan ${meta.nama_bulan} ${meta.tahun}   |   Hari Efektif Belajar (HEB): ${meta.hari_efektif} Hari`,
    metaLeft: `Jumlah Rombel : ${summary.total_kelas} Kelas (${summary.total_siswa} Peserta Didik)`,
    metaRight: `${printedAt}`,
    logoDataUrl,
  });

  const bodyRows: (string | number)[][] = rekap.map((item, idx) => [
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

  const footRows: (string | number)[][] = [
    [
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
    ],
  ];

  autoTable(
    doc,
    getOfficialTableOptions({
      startY,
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
      body: bodyRows,
      foot: footRows,
      showFoot: "lastPage",
      footStyles: { halign: "center" },
      didParseCell: (hookData: any) => {
        if (hookData.section === "foot" && hookData.column.index === 1) {
          hookData.cell.styles.halign = "left";
        }
      },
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
    }),
  );

  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? startY;

  drawOfficialSignatureBlock(doc, {
    afterY: lastY,
    leftRole: `Kepala ${SCHOOL_PROFILE.nama}`,
    leftName: sig.kepalaSekolah,
    leftNip: `NIP. ${sig.nip}`,
    rightDateLine: formatTanggalJakarta(),
    rightRole: "Pengelola Sistem Presensi,",
    rightName: sig.petugas,
    rightSubline: SCHOOL_PROFILE.nama,
  });

  applyOfficialPageFooters(
    doc,
    `Laporan Bulanan Kehadiran Peserta Didik (${meta.nama_bulan} ${meta.tahun})`,
    printedAt,
  );

  doc.save(
    `Laporan_Bulanan_Sudin_Disdik_${meta.nama_bulan}_${meta.tahun}_SMKN21.pdf`,
  );
}

/* --------------------------------------------------------------- komponen */

const fieldClass =
  "w-full min-h-11 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors";

export default function ModalExportLaporanSudin({
  isOpen,
  onClose,
  embedded = false,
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

  if (!isOpen) return null;

  const summary = data?.ringkasan_sekolah;

  const bodyContent = (
    <>
      <section
        aria-label="Parameter laporan"
        className="grid grid-cols-2 items-start gap-3 sm:grid-cols-3"
      >
        <div className="space-y-1.5">
          <label
            htmlFor="sudin-bulan"
            className="block text-xs font-bold text-slate-700"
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
            className="block text-xs font-bold text-slate-700"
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
        <div className="col-span-2 space-y-1.5 sm:col-span-1">
          <label
            htmlFor="sudin-heb"
            className="block text-xs font-bold text-slate-700"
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
            className={fieldClass}
          />
          <p
            id="sudin-heb-help"
            className={`text-[11px] leading-snug ${hariInputValid ? "text-slate-500" : "font-semibold text-rose-600"}`}
          >
            {hariInputValid
              ? "Sesuaikan kalender bulan ini (1–31 hari)."
              : "Isi angka antara 1 dan 31."}
          </p>
        </div>
      </section>

      <section
        aria-label="Penandatangan"
        className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
      >
        {!editSig ? (
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Penandatangan Dokumen
              </p>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                <span className="font-bold text-slate-900">
                  {sig.kepalaSekolah}
                </span>{" "}
                <span className="text-slate-500">(NIP {sig.nip})</span>
                <span className="mx-1.5 text-slate-300">·</span>
                <span>Petugas: {sig.petugas}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditSig(true)}
              className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-blue-200 bg-white px-3 text-xs font-bold text-blue-700 shadow-2xs hover:bg-blue-50 transition-colors cursor-pointer sm:self-center"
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
                  className="block text-xs font-bold text-slate-700"
                >
                  Kepala sekolah
                </label>
                <input
                  id="sig-kepsek"
                  type="text"
                  value={sig.kepalaSekolah}
                  onChange={(e) => updateSig({ kepalaSekolah: e.target.value })}
                  className={fieldClass}
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="sig-nip"
                  className="block text-xs font-bold text-slate-700"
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
                  className="block text-xs font-bold text-slate-700"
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
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-xs text-slate-500">
                Tersimpan di perangkat ini untuk laporan berikutnya.
              </p>
              <button
                type="button"
                onClick={() => setEditSig(false)}
                className="inline-flex min-h-9 items-center rounded-xl bg-blue-600 px-3.5 text-xs font-bold text-white hover:bg-blue-700 transition-colors cursor-pointer"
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
          className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 sm:gap-3"
        >
          <SummaryCard
            tone="blue"
            label="Siswa terdata"
            value={summary.total_siswa}
            hint={`${summary.total_kelas} rombel aktif`}
          />
          <SummaryCard
            tone="emerald"
            label="Total hadir"
            value={summary.total_hadir}
            hint={`HEB ${data?.meta.hari_efektif ?? hari} hari efektif`}
          />
          <SummaryCard
            tone="amber"
            label="Total tidak hadir"
            value={summary.total_absen}
            hint={`S ${summary.total_sakit} · I ${summary.total_izin} · A ${summary.total_alpa}`}
          />
          <SummaryCard
            tone="indigo"
            label="Kehadiran sekolah"
            value={pct(summary.persentase_kehadiran)}
            hint="Rata-rata periode"
          />
        </section>
      )}

      <section
        aria-label="Pratinjau per kelas"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-3">
          <h4 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
            Kehadiran per kelas
            {data ? ` · ${data.meta.nama_bulan} ${data.meta.tahun}` : ""}
          </h4>
          {(loading || hariPending) && (
            <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-blue-600">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Memuat
            </span>
          )}
        </div>

        <div
          className={`${
            embedded ? "max-h-[460px]" : "max-h-72 sm:max-h-80"
          } overflow-auto ${loading ? "opacity-60" : ""}`}
        >
          {data && data.rekap_per_kelas.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Belum ada data kehadiran untuk periode ini.
            </p>
          ) : data ? (
            <>
              {/* Mobile Cards (zero horizontal scroll) */}
              <div className="divide-y divide-slate-100 sm:hidden">
                {data.rekap_per_kelas.map((item, idx) => (
                  <div key={item.kelas} className="space-y-2 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        <span className="mr-1.5 text-slate-400 font-semibold">
                          {idx + 1}.
                        </span>
                        {item.kelas}
                      </span>
                      <span className="shrink-0 text-xs font-extrabold tabular-nums text-blue-700">
                        {pct(item.persentase_kehadiran)}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-blue-600"
                        style={{
                          width: `${pctNumber(item.persentase_kehadiran)}%`,
                        }}
                      />
                    </div>
                    <div className="grid grid-cols-5 gap-1 text-center text-[11px] tabular-nums">
                      <div className="rounded-lg bg-slate-50 py-1">
                        <span className="block text-slate-400">Siswa</span>
                        <strong className="text-slate-800">
                          {item.total_siswa}
                        </strong>
                      </div>
                      <div className="rounded-lg bg-emerald-50/70 py-1">
                        <span className="block text-emerald-600">Hadir</span>
                        <strong className="text-emerald-700">
                          {item.hadir}
                        </strong>
                      </div>
                      <div className="rounded-lg bg-blue-50/70 py-1">
                        <span className="block text-blue-600">Sakit</span>
                        <strong className="text-blue-700">{item.sakit}</strong>
                      </div>
                      <div className="rounded-lg bg-amber-50/70 py-1">
                        <span className="block text-amber-600">Izin</span>
                        <strong className="text-amber-700">{item.izin}</strong>
                      </div>
                      <div className="rounded-lg bg-rose-50/70 py-1">
                        <span className="block text-rose-600">Alpa</span>
                        <strong className="text-rose-700">{item.alpa}</strong>
                      </div>
                    </div>
                  </div>
                ))}
                {summary && (
                  <div className="bg-slate-50 p-3.5 flex items-center justify-between gap-2 text-xs font-bold text-slate-900">
                    <span>Total ({summary.total_siswa} siswa)</span>
                    <span className="tabular-nums text-blue-700">
                      {pct(summary.persentase_kehadiran)} hadir
                    </span>
                  </div>
                )}
              </div>

              {/* Tablet & Desktop Table */}
              <table className="hidden w-full min-w-[580px] text-left text-xs sm:table">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th scope="col" className="w-10 px-3 py-2.5 text-center">
                      No
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Kelas
                    </th>
                    <th scope="col" className="px-2 py-2.5 text-center">
                      Siswa
                    </th>
                    <th scope="col" className="px-2 py-2.5 text-center">
                      Hadir
                    </th>
                    <th scope="col" className="px-2 py-2.5 text-center">
                      Sakit
                    </th>
                    <th scope="col" className="px-2 py-2.5 text-center">
                      Izin
                    </th>
                    <th scope="col" className="px-2 py-2.5 text-center">
                      Alpa
                    </th>
                    <th scope="col" className="px-2 py-2.5 text-center">
                      Absen
                    </th>
                    <th scope="col" className="min-w-36 px-3 py-2.5">
                      % Hadir
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {data.rekap_per_kelas.map((item, idx) => (
                    <tr key={item.kelas} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 text-center text-slate-400">
                        {idx + 1}
                      </td>
                      <th
                        scope="row"
                        className="px-3 py-2 font-bold text-slate-800"
                      >
                        {item.kelas}
                      </th>
                      <td className="px-2 py-2 text-center text-slate-700">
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
                              className="h-full rounded-full bg-blue-600"
                              style={{
                                width: `${pctNumber(item.persentase_kehadiran)}%`,
                              }}
                            />
                          </div>
                          <span className="w-12 text-right text-xs font-bold text-blue-700">
                            {pct(item.persentase_kehadiran)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                {summary && (
                  <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900 tabular-nums">
                    <tr>
                      <td className="px-3 py-2.5" />
                      <th scope="row" className="px-3 py-2.5">
                        Total
                      </th>
                      <td className="px-2 py-2.5 text-center">
                        {summary.total_siswa}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        {summary.total_hadir}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        {summary.total_sakit}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        {summary.total_izin}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        {summary.total_alpa}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        {summary.total_absen}
                      </td>
                      <td className="px-3 py-2.5 text-right text-xs text-blue-700">
                        {pct(summary.persentase_kehadiran)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </>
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
    </>
  );

  if (embedded) {
    return (
      <section
        aria-label="Laporan Bulanan Sudin"
        className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] overflow-hidden animate-in fade-in duration-200"
      >
        <div className="p-5 sm:p-6 space-y-5">{bodyContent}</div>
        <div className="px-5 sm:px-6 py-4 bg-[#F8FAFC] border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="outline" onClick={onClose}>
            Kembali
          </Button>
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="success"
              disabled={!canExport}
              onClick={() => void runExport("xlsx")}
              icon={
                exporting === "xlsx" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4" />
                )
              }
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
            >
              Unduh PDF
            </Button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <Sheet isOpen={isOpen} onClose={onClose} size="xl" labelledBy="sudin-title">
      <SheetHeader
        id="sudin-title"
        title="Laporan Bulanan Sudin"
        subtitle="Rekapitulasi kehadiran peserta didik per kelas, siap diunduh dalam Excel atau PDF"
        icon={
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
            <Building2 className="h-5 w-5" />
          </span>
        }
        onClose={onClose}
      />
      <SheetBody className="space-y-4 sm:space-y-5">{bodyContent}</SheetBody>

      <SheetFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          className="col-span-2 order-3 sm:order-1 sm:col-span-1 sm:w-auto"
        >
          Tutup
        </Button>
        <Button
          type="button"
          variant="success"
          disabled={!canExport}
          onClick={() => void runExport("xlsx")}
          icon={
            exporting === "xlsx" ? (
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
            ) : (
              <FileSpreadsheet className="h-4 w-4 shrink-0" />
            )
          }
          className="order-1 sm:order-2 w-full min-w-0 px-3 sm:px-4 text-xs sm:text-sm sm:w-auto"
        >
          <span className="truncate">Unduh Excel</span>
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={!canExport}
          onClick={() => void runExport("pdf")}
          icon={
            exporting === "pdf" ? (
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
            ) : (
              <FileText className="h-4 w-4 shrink-0" />
            )
          }
          className="order-2 sm:order-3 w-full min-w-0 px-3 sm:px-4 text-xs sm:text-sm sm:w-auto"
        >
          <span className="truncate">Unduh PDF</span>
        </Button>
      </SheetFooter>
    </Sheet>
  );
}

const TONES = {
  blue: "border-blue-200/80 bg-blue-50/60 text-blue-900",
  emerald: "border-emerald-200/80 bg-emerald-50/60 text-emerald-900",
  amber: "border-amber-200/80 bg-amber-50/60 text-amber-900",
  indigo: "border-slate-200 bg-slate-50/80 text-slate-900",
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
    <div
      className={`flex flex-col justify-between rounded-2xl border p-3 sm:p-3.5 ${TONES[tone]}`}
    >
      <span className="block text-[11px] font-bold opacity-80 truncate">
        {label}
      </span>
      <p className="mt-1 text-xl sm:text-2xl font-extrabold tabular-nums leading-tight">
        {value}
      </p>
      {hint && (
        <p className="mt-1 text-[11px] font-medium opacity-75 truncate">
          {hint}
        </p>
      )}
    </div>
  );
}
