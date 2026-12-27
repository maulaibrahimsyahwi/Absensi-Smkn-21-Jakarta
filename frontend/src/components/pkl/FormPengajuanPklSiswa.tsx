import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigationHistory } from "../../context/NavigationHistoryContext";
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  Building2,
  Calendar,
  Check,
  Clock,
  ExternalLink,
  FileText,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import api from "../../services/api";
import CustomDatePicker from "../CustomDatePicker";
import ConfirmSheet from "../ui/ConfirmSheet";

interface DirektoriTempatItem {
  id: number;
  nama_perusahaan: string;
  bidang_usaha: string;
  jurusan_terkait: string;
  alamat: string;
  kota: string;
  total_riwayat: number;
}

export interface StudentPlacementRecord {
  id: number;
  nama_perusahaan: string;
  bidang_usaha?: string;
  alamat_perusahaan?: string;
  kota_perusahaan?: string;
  tahun_ajaran: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  pembimbing_sekolah?: string;
  pembimbing_dudi?: string;
  status: string;
  catatan?: string;
  surat_penerimaan?: string | null;
  has_surat_penerimaan?: boolean;
  alasan_penolakan?: string;
  disetujui_oleh?: string;
}

interface FormPengajuanPklSiswaProps {
  pendaftaranDibuka: boolean;
  pendingPlacement: StudentPlacementRecord | null;
  rejectedPlacement: StudentPlacementRecord | null;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
  onRefresh: () => void;
}

const MAX_SURAT_BYTES = 3 * 1024 * 1024; // 3 MB

function getTodayWibStr(): string {
  const now = new Date();
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const wibDate = new Date(
    now.getTime() + now.getTimezoneOffset() * 60000 + wibOffsetMs,
  );
  const y = wibDate.getFullYear();
  const m = String(wibDate.getMonth() + 1).padStart(2, "0");
  const d = String(wibDate.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysStr(dateStr: string, days: number): string {
  const dt = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function FormPengajuanPklSiswa({
  pendaftaranDibuka,
  pendingPlacement,
  rejectedPlacement,
  onSuccess,
  onError,
  onRefresh,
}: FormPengajuanPklSiswaProps) {
  const { goBack } = useNavigationHistory();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const todayStr = useMemo(() => getTodayWibStr(), []);

  const [direktori, setDirektori] = useState<DirektoriTempatItem[]>([]);
  const [loadingDir, setLoadingDir] = useState(true);
  const [modeTempat, setModeTempat] = useState<"direktori" | "baru">(
    "direktori",
  );
  const [searchDir, setSearchDir] = useState("");
  const [selectedTempatId, setSelectedTempatId] = useState<number | null>(null);

  // Input perusahaan baru
  const [namaPerusahaan, setNamaPerusahaan] = useState("");
  const [bidangUsaha, setBidangUsaha] = useState("");
  const [kota, setKota] = useState("");
  const [alamat, setAlamat] = useState("");

  // Periode & pembimbing
  const [tanggalMulai, setTanggalMulai] = useState(todayStr);
  const [tanggalSelesai, setTanggalSelesai] = useState(
    addDaysStr(todayStr, 90),
  );
  const [pembimbingSekolah, setPembimbingSekolah] = useState("");
  const [pembimbingDudi, setPembimbingDudi] = useState("");
  const [catatan, setCatatan] = useState("");

  // Surat penerimaan opsional
  const [suratDataUrl, setSuratDataUrl] = useState<string | null>(null);
  const [suratFileName, setSuratFileName] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (pendingPlacement || !pendaftaranDibuka) {
      setLoadingDir(false);
      return;
    }
    let mounted = true;
    setLoadingDir(true);
    api
      .get("/pkl/direktori-siswa")
      .then((res) => {
        if (!mounted) return;
        const list: DirektoriTempatItem[] = res.data?.data || [];
        setDirektori(list);
        if (list.length === 0) {
          setModeTempat("baru");
        }
      })
      .catch((err) => {
        if (!mounted) return;
        if (err?.response?.status === 403) {
          onRefresh();
          return;
        }
        setModeTempat("baru");
      })
      .finally(() => {
        if (mounted) setLoadingDir(false);
      });
    return () => {
      mounted = false;
    };
  }, [pendingPlacement, pendaftaranDibuka]);

  const filteredDirektori = useMemo(() => {
    const q = searchDir.trim().toLowerCase();
    if (!q) return direktori;
    return direktori.filter((t) =>
      `${t.nama_perusahaan} ${t.bidang_usaha} ${t.kota} ${t.jurusan_terkait} ${t.alamat}`
        .toLowerCase()
        .includes(q),
    );
  }, [direktori, searchDir]);

  const handleFilePicked = (file: File | null | undefined) => {
    if (!file) return;
    const okType =
      file.type.startsWith("image/") || file.type === "application/pdf";
    if (!okType) {
      onError("Lampiran surat penerimaan harus berupa gambar (JPG/PNG) atau PDF.");
      return;
    }
    if (file.size > MAX_SURAT_BYTES) {
      onError("Ukuran berkas surat penerimaan maksimal 3 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setSuratDataUrl(String(reader.result || ""));
      setSuratFileName(file.name);
    };
    reader.onerror = () => onError("Gagal membaca berkas surat penerimaan.");
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (modeTempat === "direktori" && !selectedTempatId) {
      onError(
        "Pilih mitra DUDI dari daftar referensi atau pindah ke tab 'Tulis Perusahaan Baru'.",
      );
      return;
    }
    if (modeTempat === "baru" && namaPerusahaan.trim().length < 2) {
      onError("Nama perusahaan / instansi tempat PKL wajib diisi.");
      return;
    }
    if (!tanggalMulai || !tanggalSelesai) {
      onError("Tanggal mulai dan tanggal selesai PKL wajib diisi.");
      return;
    }
    if (tanggalSelesai < tanggalMulai) {
      onError("Tanggal selesai PKL tidak boleh lebih awal dari tanggal mulai.");
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, any> = {
        tanggal_mulai: tanggalMulai,
        tanggal_selesai: tanggalSelesai,
        pembimbing_sekolah: pembimbingSekolah.trim(),
        pembimbing_dudi: pembimbingDudi.trim(),
        catatan: catatan.trim(),
        surat_penerimaan: suratDataUrl,
      };
      if (modeTempat === "direktori" && selectedTempatId) {
        payload.tempat_pkl_id = selectedTempatId;
      } else {
        payload.nama_perusahaan = namaPerusahaan.trim();
        payload.bidang_usaha = bidangUsaha.trim();
        payload.kota = kota.trim();
        payload.alamat = alamat.trim();
      }

      const res = await api.post("/pkl/pengajuan", payload);
      if (res.data?.success) {
        onSuccess(
          res.data.message ||
            "Pengajuan penempatan PKL berhasil dikirim dan menunggu persetujuan.",
        );
        onRefresh();
      } else {
        onError(res.data?.message || "Gagal mengirim pengajuan PKL.");
      }
    } catch (err: any) {
      onError(
        err?.response?.data?.message ||
          "Gagal mengirim pengajuan PKL. Periksa koneksi Anda.",
      );
      if (err?.response?.status === 403) {
        onRefresh();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelPending = async () => {
    if (!pendingPlacement || cancelling) return;
    setCancelling(true);
    try {
      const res = await api.delete(`/pkl/pengajuan/${pendingPlacement.id}`);
      if (res.data?.success) {
        setConfirmCancelOpen(false);
        onSuccess(res.data.message || "Pengajuan PKL dibatalkan.");
        onRefresh();
      } else {
        onError(res.data?.message || "Gagal membatalkan pengajuan PKL.");
      }
    } catch (err: any) {
      onError(
        err?.response?.data?.message || "Gagal membatalkan pengajuan PKL.",
      );
    } finally {
      setCancelling(false);
    }
  };

  // Tampilan saat pengajuan siswa sedang Menunggu Persetujuan
  if (pendingPlacement) {
    return (
      <>
        <section className="bg-white rounded-2xl border border-amber-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 bg-amber-50/70 border-b border-amber-200/80 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-amber-500 text-white grid place-items-center shrink-0">
                <Clock className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                  Menunggu Persetujuan Administrator
                </p>
                <h2 className="text-base font-extrabold text-slate-900 truncate">
                  Pengajuan Penempatan PKL Anda Sedang Ditinjau
                </h2>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-xl bg-white border border-amber-200 text-amber-800 text-xs font-bold">
              Status: Menunggu
            </span>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Perusahaan / Instansi DUDI
                </p>
                <p className="font-bold text-slate-900">
                  {pendingPlacement.nama_perusahaan}
                </p>
                {(pendingPlacement.alamat_perusahaan ||
                  pendingPlacement.kota_perusahaan) && (
                  <p className="text-xs text-slate-600 flex items-start gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>
                      {[
                        pendingPlacement.alamat_perusahaan,
                        pendingPlacement.kota_perusahaan,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </p>
                )}
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Periode &amp; Pembimbing
                </p>
                <p className="font-bold text-slate-900 tabular-nums flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  {pendingPlacement.tanggal_mulai} s/d{" "}
                  {pendingPlacement.tanggal_selesai}
                </p>
                {(pendingPlacement.pembimbing_sekolah ||
                  pendingPlacement.pembimbing_dudi) && (
                  <p className="text-xs text-slate-600 flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      {[
                        pendingPlacement.pembimbing_sekolah
                          ? `Sekolah: ${pendingPlacement.pembimbing_sekolah}`
                          : "",
                        pendingPlacement.pembimbing_dudi
                          ? `DUDI: ${pendingPlacement.pembimbing_dudi}`
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </p>
                )}
              </div>
            </div>

            {pendingPlacement.catatan && (
              <p className="text-xs text-slate-600 rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5">
                <strong className="text-slate-800">Catatan:</strong>{" "}
                {pendingPlacement.catatan}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                {pendingPlacement.surat_penerimaan && (
                  <a
                    href={pendingPlacement.surat_penerimaan}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Lihat Surat Penerimaan</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <button
                type="button"
                onClick={() => setConfirmCancelOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Batalkan Pengajuan</span>
              </button>
            </div>
          </div>
        </section>

        <ConfirmSheet
          isOpen={confirmCancelOpen}
          onClose={() => setConfirmCancelOpen(false)}
          onConfirm={handleCancelPending}
          loading={cancelling}
          danger
          title="Batalkan Pengajuan PKL?"
          subtitle={pendingPlacement.nama_perusahaan}
          confirmLabel="Ya, Batalkan"
        >
          <p>
            Pengajuan PKL di <strong>{pendingPlacement.nama_perusahaan}</strong>{" "}
            akan dihapus. Anda dapat mengajukan ulang setelah dibatalkan.
          </p>
        </ConfirmSheet>
      </>
    );
  }

  // Jika pendaftaran mandiri sedang ditutup oleh Administrator
  if (!pendaftaranDibuka) {
    return (
      <div className="space-y-4">
        {rejectedPlacement && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-1 text-xs sm:text-sm">
              <p className="font-bold text-rose-900">
                Pengajuan sebelumnya ({rejectedPlacement.nama_perusahaan})
                ditolak
                {rejectedPlacement.disetujui_oleh
                  ? ` oleh ${rejectedPlacement.disetujui_oleh}`
                  : ""}
              </p>
              {rejectedPlacement.alasan_penolakan && (
                <p className="text-rose-800 leading-relaxed">
                  <strong>Alasan:</strong> {rejectedPlacement.alasan_penolakan}
                </p>
              )}
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-8 text-center space-y-2.5">
          <span className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 text-slate-500 grid place-items-center">
            <Lock className="w-6 h-6" />
          </span>
          <h2 className="text-base font-bold text-slate-900">
            Pendaftaran Mandiri PKL Belum Dibuka
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
            Saat ini pendaftaran penempatan PKL secara mandiri sedang ditutup
            oleh Administrator. Hubungi Koordinator PKL atau Admin jika Anda
            membutuhkan penempatan tempat magang.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => goBack("/portal-siswa")}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs sm:text-sm font-semibold text-slate-700 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Portal Siswa</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Info Penolakan Sebelumnya (jika ada) */}
      {rejectedPlacement && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="min-w-0 space-y-1 text-xs sm:text-sm">
            <p className="font-bold text-rose-900">
              Pengajuan sebelumnya ({rejectedPlacement.nama_perusahaan}) ditolak
              {rejectedPlacement.disetujui_oleh
                ? ` oleh ${rejectedPlacement.disetujui_oleh}`
                : ""}
            </p>
            {rejectedPlacement.alasan_penolakan && (
              <p className="text-rose-800 leading-relaxed">
                <strong>Alasan:</strong> {rejectedPlacement.alasan_penolakan}
              </p>
            )}
            <p className="text-xs text-rose-700">
              Silakan perbaiki data lalu kirim pengajuan ulang melalui formulir
              di bawah ini.
            </p>
          </div>
        </div>
      )}

      {/* Formulir Pengajuan Mandiri PKL Kelas XII */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-100 bg-blue-50/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-blue-600 text-white grid place-items-center shrink-0">
              <Briefcase className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Ajukan Penempatan PKL Mandiri
              </h2>
              <p className="text-xs text-slate-600">
                Daftarkan tempat magang Anda untuk ditinjau dan disetujui oleh
                Administrator.
              </p>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Kolom Kiri (7/12): Pilih atau Tulis Perusahaan DUDI */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs sm:text-sm font-bold text-slate-900">
                1. Tempat PKL / Perusahaan DUDI{" "}
                <span className="text-rose-500">*</span>
              </label>
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setModeTempat("direktori")}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                    modeTempat === "direktori"
                      ? "bg-white text-blue-700 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Pilih dari Referensi ({direktori.length})
                </button>
                <button
                  type="button"
                  onClick={() => setModeTempat("baru")}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer inline-flex items-center gap-1 ${
                    modeTempat === "baru"
                      ? "bg-white text-blue-700 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Perusahaan Baru</span>
                </button>
              </div>
            </div>

            {modeTempat === "direktori" ? (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchDir}
                    onChange={(e) => setSearchDir(e.target.value)}
                    placeholder="Cari nama perusahaan, bidang usaha, atau kota..."
                    className="w-full pl-9 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                {loadingDir ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500 rounded-xl border border-slate-200 bg-slate-50/60">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                    <span>Memuat direktori mitra PKL...</span>
                  </div>
                ) : filteredDirektori.length === 0 ? (
                  <div className="py-8 px-4 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50/60 space-y-2">
                    <p className="text-xs font-semibold text-slate-700">
                      Perusahaan tidak ditemukan di direktori referensi.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setNamaPerusahaan(searchDir.trim());
                        setModeTempat("baru");
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Daftarkan Perusahaan Baru</span>
                    </button>
                  </div>
                ) : (
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {filteredDirektori.map((t) => {
                      const active = selectedTempatId === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedTempatId(t.id)}
                          className={`w-full text-left p-3.5 flex items-start justify-between gap-3 transition cursor-pointer ${
                            active
                              ? "bg-blue-50/80"
                              : "hover:bg-slate-50/80 bg-white"
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs sm:text-sm font-bold text-slate-900">
                                {t.nama_perusahaan}
                              </span>
                              {t.jurusan_terkait && (
                                <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                                  {t.jurusan_terkait}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 truncate">
                              {[t.bidang_usaha, t.kota, t.alamat]
                                .filter(Boolean)
                                .join(" · ") || "Mitra DUDI SMKN 21"}
                            </p>
                            {t.total_riwayat > 0 && (
                              <p className="text-[11px] font-semibold text-blue-600">
                                Referensi: pernah ditempati {t.total_riwayat}{" "}
                                siswa/alumni
                              </p>
                            )}
                          </div>
                          <span
                            className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                              active
                                ? "bg-blue-600 border-blue-600 text-white"
                                : "border-slate-300 bg-white"
                            }`}
                          >
                            {active && <Check className="w-3 h-3" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Perusahaan / Instansi{" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required={modeTempat === "baru"}
                      maxLength={150}
                      value={namaPerusahaan}
                      onChange={(e) => setNamaPerusahaan(e.target.value)}
                      placeholder="Contoh: PT Telkom Indonesia / Kantor Kelurahan Kemayoran"
                      className="w-full pl-9 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Bidang Usaha{" "}
                      <span className="text-slate-400 font-normal">
                        (Opsional)
                      </span>
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={bidangUsaha}
                      onChange={(e) => setBidangUsaha(e.target.value)}
                      placeholder="Contoh: Teknologi Informasi / Akuntansi"
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pkl-siswa-kota"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Kota / Wilayah
                    </label>
                    <input
                      id="pkl-siswa-kota"
                      type="text"
                      maxLength={80}
                      value={kota}
                      onChange={(e) => setKota(e.target.value)}
                      placeholder="Contoh: Jakarta Pusat"
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="pkl-siswa-alamat"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Alamat Perusahaan{" "}
                    <span className="text-slate-400 font-normal">
                      (Opsional)
                    </span>
                  </label>
                  <input
                    id="pkl-siswa-alamat"
                    type="text"
                    maxLength={250}
                    value={alamat}
                    onChange={(e) => setAlamat(e.target.value)}
                    placeholder="Contoh: Jl. Garuda No. 12, Kemayoran, Jakarta Pusat"
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>
            )}

            {/* Pembimbing & Catatan */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label
                  htmlFor="pkl-siswa-pembimbing-sekolah"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Guru Pembimbing Sekolah{" "}
                  <span className="text-slate-400 font-normal">(Opsional)</span>
                </label>
                <input
                  id="pkl-siswa-pembimbing-sekolah"
                  type="text"
                  maxLength={120}
                  value={pembimbingSekolah}
                  onChange={(e) => setPembimbingSekolah(e.target.value)}
                  placeholder="Nama guru pembimbing"
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
              <div>
                <label
                  htmlFor="pkl-siswa-pembimbing-dudi"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Pembimbing DUDI / Mentor{" "}
                  <span className="text-slate-400 font-normal">(Opsional)</span>
                </label>
                <input
                  id="pkl-siswa-pembimbing-dudi"
                  type="text"
                  maxLength={120}
                  value={pembimbingDudi}
                  onChange={(e) => setPembimbingDudi(e.target.value)}
                  placeholder="Nama pembimbing di perusahaan"
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Kolom Kanan (5/12): Periode Tanggal, Surat Penerimaan & Kirim */}
          <div className="lg:col-span-5 space-y-4">
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
              <p className="text-xs font-bold text-slate-900">
                2. Periode Pelaksanaan PKL{" "}
                <span className="text-rose-500">*</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
                <div>
                  <p className="block text-xs font-semibold text-slate-600 mb-1">
                    Tanggal Mulai
                  </p>
                  <CustomDatePicker
                    value={tanggalMulai}
                    onChange={setTanggalMulai}
                  />
                </div>
                <div>
                  <p className="block text-xs font-semibold text-slate-600 mb-1">
                    Tanggal Selesai
                  </p>
                  <CustomDatePicker
                    value={tanggalSelesai}
                    onChange={setTanggalSelesai}
                    align="right"
                  />
                </div>
              </div>
            </div>

            {/* Unggah Surat Penerimaan PKL (Opsional, Drag & Drop, Maks 3 MB) */}
            <div className="space-y-2">
              <p className="block text-xs font-bold text-slate-900">
                3. Surat Penerimaan / Bukti PKL{" "}
                <span className="text-slate-400 font-normal">
                  (Opsional · JPG/PNG/PDF maks. 3 MB)
                </span>
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => {
                  handleFilePicked(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />

              {suratDataUrl ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-lg bg-emerald-600 text-white grid place-items-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {suratFileName || "Surat penerimaan terlampir"}
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        Siap dikirim bersama pengajuan
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSuratDataUrl(null);
                      setSuratFileName("");
                    }}
                    className="p-1.5 rounded-lg hover:bg-rose-100 text-slate-500 hover:text-rose-600 transition cursor-pointer"
                    title="Hapus lampiran"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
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
                    handleFilePicked(e.dataTransfer.files?.[0]);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`w-full rounded-xl border-2 border-dashed p-4 text-center transition cursor-pointer ${
                    isDragging
                      ? "border-blue-500 bg-blue-50"
                      : "border-slate-200 hover:border-blue-400 bg-slate-50/50 hover:bg-blue-50/30"
                  }`}
                >
                  <Upload className="w-5 h-5 text-blue-600 mx-auto mb-1.5" />
                  <p className="text-xs font-semibold text-slate-700">
                    Seret berkas ke sini atau klik untuk unggah
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Foto surat balasan / PDF penerimaan PKL (maks. 3 MB)
                  </p>
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan Tambahan{" "}
                <span className="text-slate-400 font-normal">(Opsional)</span>
              </label>
              <input
                type="text"
                maxLength={250}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Misal: Penempatan divisi IT Support / shift pagi"
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-2xs transition cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Mengirim Pengajuan...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Kirim Pengajuan Penempatan PKL</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
