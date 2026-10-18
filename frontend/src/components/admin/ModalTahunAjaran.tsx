import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  GraduationCap,
  Info,
  Loader2,
  RefreshCw,
} from "lucide-react";
import api from "../../services/api";
import Sheet, { SheetBody, SheetFooter, SheetHeader } from "../ui/Sheet";
import Button from "../ui/Button";
import CustomTimePicker from "../CustomTimePicker";

interface ModalTahunAjaranProps {
  isOpen: boolean;
  onClose: () => void;
  onUpdated?: () => void;
}

type Semester = "Ganjil" | "Genap";

interface JadwalData {
  tahun_ajaran?: string;
  semester?: string;
  jam_mulai_masuk?: string;
  jam_batas_masuk?: string;
  jam_batas_jumat?: string;
}

interface FormState {
  tahunAjaran: string;
  semester: Semester;
  jamMulai: string;
  jamBatas: string;
  jamJumat: string;
}

const DEFAULT_FORM: FormState = {
  tahunAjaran: "",
  semester: "Ganjil",
  jamMulai: "05:00",
  jamBatas: "06:30",
  jamJumat: "06:30",
};

const TA_PATTERN = /^(\d{4})\/(\d{4})$/;

/** Server menyimpan jam sebagai HH:MM:SS; input time memakai HH:MM. */
const toHHMM = (value: string | undefined, fallback: string): string =>
  value && /^\d{2}:\d{2}/.test(value) ? value.slice(0, 5) : fallback;

/** Usulan periode berdasarkan tanggal hari ini (Juli-Desember = Ganjil). */
function suggestedPeriod(now: Date = new Date()): {
  tahunAjaran: string;
  semester: Semester;
} {
  const y = now.getFullYear();
  if (now.getMonth() + 1 >= 7) {
    return { tahunAjaran: `${y}/${y + 1}`, semester: "Ganjil" };
  }
  return { tahunAjaran: `${y - 1}/${y}`, semester: "Genap" };
}

function validate(form: FormState): { ta?: string; jam?: string } {
  const out: { ta?: string; jam?: string } = {};
  const m = TA_PATTERN.exec(form.tahunAjaran.trim());
  if (!m) {
    out.ta = "Gunakan format YYYY/YYYY, misalnya 2026/2027.";
  } else if (Number(m[2]) !== Number(m[1]) + 1) {
    out.ta = "Tahun kedua harus satu tahun setelah tahun pertama.";
  }
  if (!(form.jamMulai < form.jamBatas)) {
    out.jam = "Batas tepat waktu harus lebih akhir dari jam presensi dibuka.";
  } else if (!(form.jamMulai < form.jamJumat)) {
    out.jam =
      "Batas tepat waktu hari Jumat harus lebih akhir dari jam presensi dibuka.";
  }
  return out;
}

const inputClass =
  "w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50 disabled:text-slate-400";

export default function ModalTahunAjaran({
  isOpen,
  onClose,
  onUpdated,
}: ModalTahunAjaranProps) {
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [saved, setSaved] = useState<FormState | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setErrorMsg("");
    setSuccessMsg("");
    setConfirming(false);
    setLoadError("");
    setLoading(true);
    api
      .get("/jadwal")
      .then((res) => {
        if (cancelled) return;
        const d: JadwalData | undefined = res.data?.data;
        if (!res.data?.success || !d) {
          setLoadError("Pengaturan saat ini tidak dapat dimuat.");
          return;
        }
        const suggestion = suggestedPeriod();
        const next: FormState = {
          tahunAjaran: d.tahun_ajaran || suggestion.tahunAjaran,
          semester: d.semester === "Genap" ? "Genap" : "Ganjil",
          jamMulai: toHHMM(d.jam_mulai_masuk, DEFAULT_FORM.jamMulai),
          jamBatas: toHHMM(d.jam_batas_masuk, DEFAULT_FORM.jamBatas),
          jamJumat: toHHMM(d.jam_batas_jumat, DEFAULT_FORM.jamJumat),
        };
        setForm(next);
        setSaved(next);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Pengaturan saat ini tidak dapat dimuat.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, reloadKey]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setConfirming(false);
    setErrorMsg("");
  };

  const errors = validate(form);
  const periodChanged =
    saved !== null &&
    (form.tahunAjaran.trim() !== saved.tahunAjaran ||
      form.semester !== saved.semester);
  const hasChanges =
    saved !== null &&
    (periodChanged ||
      form.jamMulai !== saved.jamMulai ||
      form.jamBatas !== saved.jamBatas ||
      form.jamJumat !== saved.jamJumat);
  const suggestion = suggestedPeriod();
  const differsFromSuggestion =
    form.tahunAjaran.trim() !== suggestion.tahunAjaran ||
    form.semester !== suggestion.semester;
  const canSubmit =
    !loading &&
    !loadError &&
    !submitting &&
    hasChanges &&
    !errors.ta &&
    !errors.jam;

  const save = async () => {
    setSubmitting(true);
    setErrorMsg("");
    try {
      const res = await api.put("/jadwal", {
        tahun_ajaran: form.tahunAjaran.trim(),
        semester: form.semester,
        jam_mulai_masuk: `${form.jamMulai}:00`,
        jam_batas_masuk: `${form.jamBatas}:00`,
        jam_batas_jumat: `${form.jamJumat}:00`,
      });
      if (res.data?.success) {
        setSaved({ ...form, tahunAjaran: form.tahunAjaran.trim() });
        setConfirming(false);
        setSuccessMsg("Pengaturan berhasil disimpan.");
        onUpdated?.();
        window.setTimeout(onClose, 900);
      } else {
        setErrorMsg(res.data?.message || "Gagal memperbarui pengaturan.");
      }
    } catch (err: unknown) {
      setErrorMsg(
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Terjadi kesalahan saat menyimpan pengaturan.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (periodChanged && !confirming) {
      setConfirming(true);
      return;
    }
    void save();
  };

  return (
    <Sheet isOpen={isOpen} onClose={onClose} size="sm" labelledBy="ta-title">
      <SheetHeader
        id="ta-title"
        title="Tahun Ajaran & Jam Presensi"
        subtitle="Dipakai untuk mencap setiap presensi baru dan menentukan status tepat waktu"
        icon={<GraduationCap className="h-5 w-5 text-indigo-600" />}
        onClose={onClose}
      />
      <form onSubmit={handleSubmit} noValidate>
        <SheetBody className="space-y-5">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
              <span>Memuat pengaturan...</span>
            </div>
          )}

          {!loading && loadError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="flex-1">
                <p>{loadError}</p>
                <button
                  type="button"
                  onClick={() => setReloadKey((k) => k + 1)}
                  className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-rose-800 underline cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Coba lagi
                </button>
              </div>
            </div>
          )}

          {!loading && !loadError && (
            <>
              <fieldset className="space-y-3">
                <legend className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Periode akademik
                </legend>

                <div className="space-y-1.5">
                  <label
                    htmlFor="ta-input"
                    className="text-sm font-semibold text-slate-800"
                  >
                    Tahun ajaran
                  </label>
                  <input
                    id="ta-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={form.tahunAjaran}
                    onChange={(e) => update("tahunAjaran", e.target.value)}
                    placeholder="2026/2027"
                    aria-invalid={Boolean(errors.ta)}
                    aria-describedby="ta-help"
                    className={inputClass}
                  />
                  <p
                    id="ta-help"
                    className={`text-xs ${errors.ta ? "font-semibold text-rose-600" : "text-slate-500"}`}
                  >
                    {errors.ta || "Format YYYY/YYYY, misalnya 2026/2027."}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <span className="text-sm font-semibold text-slate-800">
                    Semester
                  </span>
                  <div
                    className="grid grid-cols-2 gap-2"
                    role="radiogroup"
                    aria-label="Semester"
                  >
                    {(["Ganjil", "Genap"] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        role="radio"
                        aria-checked={form.semester === s}
                        onClick={() => update("semester", s)}
                        className={`min-h-11 rounded-xl border px-3 text-sm font-bold transition-colors cursor-pointer ${
                          form.semester === s
                            ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                {differsFromSuggestion && (
                  <button
                    type="button"
                    onClick={() => {
                      update("tahunAjaran", suggestion.tahunAjaran);
                      update("semester", suggestion.semester);
                    }}
                    className="text-xs font-semibold text-indigo-700 underline cursor-pointer"
                  >
                    Gunakan {suggestion.tahunAjaran} semester{" "}
                    {suggestion.semester} (sesuai tanggal hari ini)
                  </button>
                )}
              </fieldset>

              <fieldset className="space-y-3 border-t border-slate-100 pt-4">
                <legend className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Jam presensi harian (WIB)
                </legend>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="jam-mulai"
                      className="text-sm font-semibold text-slate-800"
                    >
                      Presensi dibuka
                    </label>
                    <CustomTimePicker
                      id="jam-mulai"
                      value={form.jamMulai}
                      onChange={(val) => update("jamMulai", val)}
                      placeholder="Pilih jam buka..."
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="jam-batas"
                      className="text-sm font-semibold text-slate-800"
                    >
                      Batas tepat waktu
                    </label>
                    <CustomTimePicker
                      id="jam-batas"
                      value={form.jamBatas}
                      onChange={(val) => update("jamBatas", val)}
                      placeholder="Pilih jam batas..."
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <label
                      htmlFor="jam-jumat"
                      className="text-sm font-semibold text-slate-800"
                    >
                      Batas tepat waktu hari Jumat
                    </label>
                    <div className="sm:max-w-[50%]">
                      <CustomTimePicker
                        id="jam-jumat"
                        value={form.jamJumat}
                        onChange={(val) => update("jamJumat", val)}
                        placeholder="Pilih jam batas Jumat..."
                      />
                    </div>
                  </div>
                </div>
                {errors.jam && (
                  <p className="text-xs font-semibold text-rose-600">
                    {errors.jam}
                  </p>
                )}
                <p className="flex items-start gap-1.5 text-xs text-slate-500">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Presensi setelah batas ini berstatus Terlambat. Perpanjangan
                    sementara saat jaringan bermasalah diatur lewat Mode Darurat
                    Jaringan di meja piket.
                  </span>
                </p>
              </fieldset>

              {confirming && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <p>
                    Presensi yang dicatat setelah ini akan memakai{" "}
                    <strong>
                      {form.tahunAjaran.trim()} semester {form.semester}
                    </strong>
                    . Data yang sudah tercatat tidak berubah. Lanjutkan?
                  </p>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}
            </>
          )}
        </SheetBody>

        <SheetFooter>
          <Button
            type="button"
            variant="outline"
            onClick={confirming ? () => setConfirming(false) : onClose}
            disabled={submitting}
            className="w-full sm:w-auto"
          >
            {confirming ? "Kembali" : "Batal"}
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!canSubmit}
            icon={
              submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : undefined
            }
            className="w-full bg-indigo-600 hover:bg-indigo-700 sm:w-auto"
          >
            {confirming ? "Ya, terapkan" : "Simpan"}
          </Button>
        </SheetFooter>
      </form>
    </Sheet>
  );
}
