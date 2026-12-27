import React, { useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  XCircle,
} from "lucide-react";
import api from "../../services/api";
import Sheet, { SheetBody, SheetFooter, SheetHeader } from "../ui/Sheet";
import Button from "../ui/Button";

interface PreviewRow {
  row_number: number;
  valid: boolean;
  nis: string;
  nama_siswa: string;
  kelas: string;
  nama_perusahaan: string;
  kota: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  is_new_company: boolean;
  error: string;
}

interface DryRunSummary {
  total_rows: number;
  valid_count: number;
  error_count: number;
  new_companies_count: number;
  new_companies: string[];
  preview_rows: PreviewRow[];
}

interface ModalImportPklExcelProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTahunAjaran?: string;
  onImported: (message: string) => void;
  onError: (message: string) => void;
}

/** Konversi nilai tanggal dari sel Excel (Date, serial number, atau string) ke YYYY-MM-DD */
function normalizeExcelDate(raw: unknown): string {
  if (raw == null || raw === "") return "";
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, "0");
    const d = String(raw.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof raw === "number" && raw > 20000 && raw < 90000) {
    // Excel epoch (1899-12-30)
    const utcDays = Math.floor(raw - 25569);
    const dt = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(dt.getTime())) {
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
      const d = String(dt.getUTCDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
  }
  return String(raw).trim();
}

function normalizeHeaderKey(key: string): string {
  const cleaned = key.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  let start = 0;
  let end = cleaned.length;
  while (start < end && cleaned[start] === "_") start += 1;
  while (end > start && cleaned[end - 1] === "_") end -= 1;
  return cleaned.slice(start, end);
}

function pickCol(obj: Record<string, unknown>, aliases: string[]): unknown {
  for (const a of aliases) {
    if (obj[a] !== undefined && obj[a] !== null && String(obj[a]).trim() !== "") {
      return obj[a];
    }
  }
  return "";
}

export default function ModalImportPklExcel({
  isOpen,
  onClose,
  defaultTahunAjaran = "2026/2027",
  onImported,
  onError,
}: ModalImportPklExcelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState("");
  const [parsedRows, setParsedRows] = useState<Record<string, any>[]>([]);
  const [validating, setValidating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<DryRunSummary | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const resetState = () => {
    setFileName("");
    setParsedRows([]);
    setSummary(null);
    setValidating(false);
    setImporting(false);
  };

  const handleClose = () => {
    if (importing) return;
    resetState();
    onClose();
  };

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        NIS: "12345",
        "Nama Perusahaan": "PT Telkom Indonesia Tbk",
        "Bidang Usaha": "Teknologi Informasi & Telekomunikasi",
        Kota: "Jakarta Pusat",
        Alamat: "Jl. Gatot Subroto Kav. 52, Jakarta",
        "Tanggal Mulai": "2026-07-13",
        "Tanggal Selesai": "2026-10-13",
        "Pembimbing Sekolah": "Budi Santoso, S.Kom.",
        "Pembimbing DUDI": "Andi Pratama",
        Catatan: "Divisi Pengembangan Aplikasi",
      },
      {
        NIS: "12346",
        "Nama Perusahaan": "Bank DKI Cabang Kemayoran",
        "Bidang Usaha": "Perbankan & Keuangan",
        Kota: "Jakarta Pusat",
        Alamat: "Jl. Kemayoran Gempol No. 10, Jakarta Pusat",
        "Tanggal Mulai": "2026-07-13",
        "Tanggal Selesai": "2026-10-13",
        "Pembimbing Sekolah": "Siti Aminah, S.E.",
        "Pembimbing DUDI": "Rina Kartika",
        Catatan: "Divisi Akuntansi",
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    ws["!cols"] = [
      { wch: 14 },
      { wch: 30 },
      { wch: 28 },
      { wch: 18 },
      { wch: 34 },
      { wch: 15 },
      { wch: 15 },
      { wch: 24 },
      { wch: 22 },
      { wch: 26 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template Penempatan PKL");
    XLSX.writeFile(wb, "Template_Import_Penempatan_PKL_SMKN21.xlsx");
  };

  const handleProcessFile = async (file: File | null | undefined) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      onError("Ukuran file Excel terlalu besar (maksimal 5 MB).");
      return;
    }
    setFileName(file.name);
    setSummary(null);
    setValidating(true);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array", cellDates: true });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        onError("File Excel tidak memiliki lembar kerja (sheet).");
        setValidating(false);
        return;
      }
      const rawJson = XLSX.utils
        .sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], {
          defval: "",
        })
        .slice(0, 2000);

      const mapped = rawJson
        .map((row) => {
          const norm: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(row)) {
            norm[normalizeHeaderKey(k)] = v;
          }
          const nis = String(
            pickCol(norm, ["nis", "no_induk", "nomor_induk", "nis_siswa"]),
          ).trim();
          const namaPerusahaan = String(
            pickCol(norm, [
              "nama_perusahaan",
              "perusahaan",
              "tempat_pkl",
              "dudi",
              "instansi",
              "mitra_dudi",
            ]),
          ).trim();
          return {
            nis,
            nama_perusahaan: namaPerusahaan,
            bidang_usaha: String(
              pickCol(norm, ["bidang_usaha", "bidang", "sektor"]),
            ).trim(),
            kota: String(pickCol(norm, ["kota", "wilayah", "kabupaten"])).trim(),
            alamat: String(
              pickCol(norm, ["alamat", "alamat_perusahaan", "lokasi"]),
            ).trim(),
            kontak_pic: String(
              pickCol(norm, ["kontak_pic", "kontak", "telepon", "hp"]),
            ).trim(),
            tanggal_mulai: normalizeExcelDate(
              pickCol(norm, ["tanggal_mulai", "tgl_mulai", "mulai"]),
            ),
            tanggal_selesai: normalizeExcelDate(
              pickCol(norm, ["tanggal_selesai", "tgl_selesai", "selesai"]),
            ),
            pembimbing_sekolah: String(
              pickCol(norm, [
                "pembimbing_sekolah",
                "guru_pembimbing",
                "pembimbing",
              ]),
            ).trim(),
            pembimbing_dudi: String(
              pickCol(norm, ["pembimbing_dudi", "mentor", "pic_dudi"]),
            ).trim(),
            catatan: String(
              pickCol(norm, ["catatan", "keterangan", "divisi"]),
            ).trim(),
          };
        })
        .filter((r) => r.nis || r.nama_perusahaan);

      if (mapped.length === 0) {
        onError(
          "Tidak ditemukan baris data valid. Pastikan nama kolom sesuai template (NIS, Nama Perusahaan, Tanggal Mulai, Tanggal Selesai).",
        );
        setValidating(false);
        return;
      }

      setParsedRows(mapped);

      const res = await api.post("/pkl/penempatan/import", {
        rows: mapped,
        dry_run: true,
        tahun_ajaran: defaultTahunAjaran,
      });

      if (res.data?.success) {
        setSummary(res.data);
      } else {
        onError(res.data?.message || "Gagal memvalidasi isi file Excel.");
      }
    } catch (err: any) {
      onError(
        err?.response?.data?.message ||
          "Gagal membaca atau memvalidasi file Excel. Pastikan format file .xlsx / .csv valid.",
      );
    } finally {
      setValidating(false);
    }
  };

  const handleCommitImport = async () => {
    if (!summary || summary.valid_count === 0 || importing) return;
    setImporting(true);
    try {
      const res = await api.post("/pkl/penempatan/import", {
        rows: parsedRows,
        dry_run: false,
        tahun_ajaran: defaultTahunAjaran,
      });
      if (res.data?.success) {
        onImported(
          res.data.message ||
            `Berhasil mengimpor ${summary.valid_count} penempatan PKL.`,
        );
        resetState();
        onClose();
      } else {
        onError(res.data?.message || "Gagal mengimpor penempatan PKL.");
      }
    } catch (err: any) {
      onError(
        err?.response?.data?.message || "Terjadi kesalahan saat mengimpor PKL.",
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <Sheet isOpen={isOpen} onClose={handleClose} size="lg">
      <SheetHeader
        title="Impor Massal Penempatan PKL (Excel)"
        subtitle="Masukkan ratusan siswa Kelas XII & mitra DUDI sekaligus dalam satu unggahan"
        icon={<FileSpreadsheet className="w-5 h-5 text-emerald-600" />}
        onClose={handleClose}
      />
      <SheetBody className="space-y-4">
        {/* Langkah 1: Unduh Template */}
        <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 text-xs">
            <p className="font-bold text-slate-900">
              1. Gunakan Template Resmi Impor PKL
            </p>
            <p className="text-slate-600 leading-relaxed">
              Kolom wajib: <strong>NIS</strong>,{" "}
              <strong>Nama Perusahaan</strong>, <strong>Tanggal Mulai</strong>,
              dan <strong>Tanggal Selesai</strong> (YYYY-MM-DD atau DD/MM/YYYY).
              Perusahaan baru otomatis ditambahkan ke Direktori DUDI.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownloadTemplate}
            icon={<Download className="w-3.5 h-3.5 text-blue-600" />}
            className="shrink-0"
          >
            Unduh Template
          </Button>
        </div>

        {/* Langkah 2: Area Unggah File */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => {
            void handleProcessFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        <button
          type="button"
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            void handleProcessFile(e.dataTransfer.files?.[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`w-full rounded-2xl border-2 border-dashed p-5 text-center transition cursor-pointer ${
            isDragging
              ? "border-blue-500 bg-blue-50"
              : "border-slate-200 hover:border-blue-400 bg-slate-50/50 hover:bg-blue-50/30"
          }`}
        >
          {validating ? (
            <div className="flex flex-col items-center gap-2 py-2">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
              <p className="text-xs font-semibold text-slate-700">
                Memvalidasi NIS &amp; data perusahaan pada {fileName}...
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1.5">
              <Upload className="w-6 h-6 text-blue-600" />
              <p className="text-xs sm:text-sm font-bold text-slate-800">
                {fileName
                  ? `File dipilih: ${fileName} (klik untuk ganti)`
                  : "Seret file Excel (.xlsx / .csv) ke sini atau klik untuk memilih"}
              </p>
              <p className="text-[11px] text-slate-500">
                Maksimal 1.000 siswa per unggahan · Validasi otomatis sebelum
                disimpan
              </p>
            </div>
          )}
        </button>

        {/* Langkah 3: Ringkasan & Tabel Pratinjau Validasi */}
        {summary && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                <p className="text-[11px] font-medium text-slate-500">
                  Total Baris
                </p>
                <p className="text-lg font-extrabold tabular-nums text-slate-900">
                  {summary.total_rows}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
                <p className="text-[11px] font-medium text-emerald-700">
                  Valid Siap Impor
                </p>
                <p className="text-lg font-extrabold tabular-nums text-emerald-700">
                  {summary.valid_count}
                </p>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-2.5">
                <p className="text-[11px] font-medium text-blue-700">
                  Mitra DUDI Baru
                </p>
                <p className="text-lg font-extrabold tabular-nums text-blue-700">
                  {summary.new_companies_count}
                </p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-2.5">
                <p className="text-[11px] font-medium text-rose-700">
                  Bermasalah
                </p>
                <p className="text-lg font-extrabold tabular-nums text-rose-700">
                  {summary.error_count}
                </p>
              </div>
            </div>

            {summary.error_count > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>{summary.error_count} baris bermasalah</strong> akan
                  dilewati otomatis; hanya{" "}
                  <strong>{summary.valid_count} baris valid</strong> yang akan
                  disimpan.
                </span>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="max-h-64 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 px-3 font-semibold">#</th>
                      <th className="py-2 px-3 font-semibold">Siswa / NIS</th>
                      <th className="py-2 px-3 font-semibold">Perusahaan</th>
                      <th className="py-2 px-3 font-semibold">Periode</th>
                      <th className="py-2 px-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {summary.preview_rows.map((row) => (
                      <tr
                        key={row.row_number}
                        className={row.valid ? "bg-white" : "bg-rose-50/40"}
                      >
                        <td className="py-2 px-3 tabular-nums text-slate-400">
                          {row.row_number}
                        </td>
                        <td className="py-2 px-3">
                          <p className="font-bold text-slate-900">
                            {row.nama_siswa}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            {row.nis} · {row.kelas}
                          </p>
                        </td>
                        <td className="py-2 px-3">
                          <p className="font-semibold text-slate-800">
                            {row.nama_perusahaan}
                          </p>
                          {row.is_new_company && (
                            <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                              Mitra Baru
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 tabular-nums text-slate-600 whitespace-nowrap">
                          {row.tanggal_mulai || "-"} s/d{" "}
                          {row.tanggal_selesai || "-"}
                        </td>
                        <td className="py-2 px-3">
                          {row.valid ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              Siap
                            </span>
                          ) : (
                            <span className="inline-flex items-start gap-1 text-rose-700 font-semibold">
                              <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>{row.error}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </SheetBody>
      <SheetFooter>
        <Button
          type="button"
          variant="outline"
          onClick={handleClose}
          disabled={importing}
        >
          Batal
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={!summary || summary.valid_count === 0 || importing}
          onClick={handleCommitImport}
          icon={
            importing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )
          }
        >
          {importing
            ? "Mengimpor..."
            : summary && summary.valid_count > 0
              ? `Impor ${summary.valid_count} Penempatan PKL`
              : "Impor Penempatan"}
        </Button>
      </SheetFooter>
    </Sheet>
  );
}
