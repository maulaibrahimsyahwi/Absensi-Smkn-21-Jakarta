import React, { useState, useRef, useEffect } from "react";
import {
  Eye,
  EyeOff,
  LogOut,
  ArrowRight,
  Loader2,
  Check,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  peekFirstLoginSecret,
  consumeFirstLoginSecret,
} from "../utils/firstLoginSecret";
import { passwordChecks, PASSWORD_MIN } from "../utils/passwordPolicy";
import SignaturePad, { SignaturePadHandle } from "./ui/SignaturePad";
import Button from "./ui/Button";
import api from "../services/api";

type Step = "password" | "signature";

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 pr-11 text-sm text-slate-900 placeholder:text-slate-400 transition-all hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-hidden";
const labelCls = "mb-1.5 block text-xs font-bold text-slate-700";
const eyeBtnCls =
  "absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl text-slate-400 transition-colors hover:text-slate-700 cursor-pointer";

export default function OnboardingGate(): React.JSX.Element | null {
  const { user, changePassword, saveSignature, logout } = useAuth();

  const [step, setStep] = useState<Step>("password");
  const [isOnboardingCompleted, setIsOnboardingCompleted] =
    useState<boolean>(false);
  const [awaitingSignature, setAwaitingSignature] = useState<boolean>(false);
  const [savingDone, setSavingDone] = useState<boolean>(false);
  const [oldPassword, setOldPassword] = useState<string>("");
  const [newPassword, setNewPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [showOldPass, setShowOldPass] = useState<boolean>(false);
  const [showNewPass, setShowNewPass] = useState<boolean>(false);
  const [showConfirmPass, setShowConfirmPass] = useState<boolean>(false);
  const [isSecretStashed, setIsSecretStashed] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [successMsg, setSuccessMsg] = useState<string>("");

  // Signature state
  const sigRef = useRef<SignaturePadHandle>(null);
  const [isSigValid, setIsSigValid] = useState<boolean>(false);

  // Cek apakah akun perlu melewati Onboarding Gate
  const mustChangePassword = Boolean(user?.must_change_password);
  const hasSignature = Boolean(user?.has_signature || user?.tanda_tangan);
  const needsOnboarding = Boolean(
    user &&
    !isOnboardingCompleted &&
    (mustChangePassword || awaitingSignature || step === "signature"),
  );

  // Reset state onboarding saat berganti akun pada tab yang sama
  useEffect(() => {
    setStep("password");
    setIsOnboardingCompleted(false);
    setAwaitingSignature(false);
    setSavingDone(false);
    setNewPassword("");
    setConfirmPassword("");
    setErrorMsg("");
    setSuccessMsg("");
  }, [user?.id]);

  useEffect(() => {
    if (!mustChangePassword) return;

    const stashed = peekFirstLoginSecret();
    if (stashed) {
      setOldPassword(stashed);
      setIsSecretStashed(true);
    } else {
      setIsSecretStashed(false);
    }
  }, [mustChangePassword]);

  if (!needsOnboarding) {
    return null;
  }

  const checkResult = passwordChecks(newPassword, {
    oldPassword,
    username: user?.username,
    nis: user?.nis,
    confirmPassword,
  });

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || savingDone) return;
    setErrorMsg("");
    setSuccessMsg("");

    const currentPw = oldPassword.trim();
    if (!currentPw) {
      setErrorMsg("Kata sandi saat ini wajib diisi.");
      return;
    }

    if (!checkResult.valid) {
      setErrorMsg(
        checkResult.error || "Kata sandi belum memenuhi kriteria keamanan.",
      );
      return;
    }

    const needSigStep = !hasSignature;
    setLoading(true);
    if (needSigStep) {
      // Kunci gate tetap terbuka selama transisi changePassword -> langkah tanda tangan
      setAwaitingSignature(true);
    }
    try {
      const res = await changePassword(currentPw, newPassword.trim());
      if (res.success) {
        consumeFirstLoginSecret();
        setSuccessMsg("Kata sandi berhasil diperbarui!");
        if (needSigStep) {
          setTimeout(() => {
            setSuccessMsg("");
            setStep("signature");
          }, 800);
        } else {
          // Akun sudah memiliki tanda tangan digital di server -> langsung selesaikan aktivasi
          setSavingDone(true);
          setTimeout(() => {
            setIsOnboardingCompleted(true);
            setStep("password");
          }, 600);
        }
      } else {
        setAwaitingSignature(false);
        setErrorMsg(res.message || "Gagal mengubah kata sandi.");
      }
    } catch {
      setAwaitingSignature(false);
      setErrorMsg("Terjadi gangguan koneksi saat memperbarui kata sandi.");
    } finally {
      setLoading(false);
    }
  };

  const handleSignatureSubmit = async () => {
    if (loading || savingDone || !sigRef.current) return;
    const dataUrl = sigRef.current.toDataURL();
    if (!dataUrl) {
      setErrorMsg("Goreskan tanda tangan digital Anda terlebih dahulu.");
      return;
    }

    setLoading(true);
    setErrorMsg("");
    try {
      // Sertakan kata sandi baru dari Langkah 1 agar aman bila akun siswa sudah memiliki tanda tangan sebelumnya
      const res = await saveSignature(dataUrl, newPassword.trim() || undefined);
      if (res.success) {
        setSavingDone(true);
        setSuccessMsg("Tanda tangan digital berhasil disimpan!");
        if (user?.role === "siswa") {
          api.post("/siswa/privacy_consent").catch(() => {});
        }
        setTimeout(() => {
          setAwaitingSignature(false);
          setIsOnboardingCompleted(true);
          setStep("password");
        }, 600);
      } else {
        setErrorMsg(res.message || "Gagal menyimpan tanda tangan digital.");
      }
    } catch {
      setErrorMsg("Gagal menyimpan tanda tangan. Silakan coba kembali.");
    } finally {
      setLoading(false);
    }
  };

  const roleLabel =
    user?.role === "siswa"
      ? "Siswa"
      : user?.role === "admin"
        ? "Administrator"
        : user?.role === "perpus"
          ? "Petugas Perpustakaan"
          : "Guru Piket";

  // Kekuatan kata sandi: 4 segmen, warna mengikuti skor
  const strengthSegments =
    checkResult.score <= 1
      ? 1
      : checkResult.score === 2
        ? 2
        : checkResult.score === 3
          ? 3
          : 4;
  const strengthColor =
    checkResult.score <= 1
      ? "bg-rose-500"
      : checkResult.score === 2
        ? "bg-amber-500"
        : checkResult.score === 3
          ? "bg-slate-700"
          : "bg-emerald-500";
  const strengthLabel =
    checkResult.score <= 1
      ? "Lemah"
      : checkResult.score === 2
        ? "Cukup"
        : checkResult.score === 3
          ? "Baik"
          : "Kuat";

  const stepDone = step === "signature";

  return (
    <div
      className="fixed inset-0 z-[9999] flex flex-col overflow-y-auto bg-white animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Aktivasi akun"
    >
      {/* Header */}
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <h1 className="text-sm font-semibold leading-tight text-slate-900">
            Aktivasi akun
          </h1>
          <p className="truncate text-xs text-slate-500">
            {user?.nama} · {roleLabel}
          </p>
        </div>

        <button
          type="button"
          onClick={logout}
          title="Keluar dari akun ini"
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 shadow-2xs transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Keluar</span>
        </button>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-8 sm:py-12">
        {/* Langkah */}
        <ol
          className="mb-8 grid grid-cols-2 gap-3 text-xs"
          aria-label="Langkah aktivasi"
        >
          <li
            aria-current={step === "password" ? "step" : undefined}
            className={`border-t-2 pt-2 ${
              stepDone
                ? "border-emerald-500 text-slate-500"
                : "border-blue-600 font-semibold text-blue-700"
            }`}
          >
            <span className="flex items-center gap-1.5">
              {stepDone ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <span className="tabular-nums text-slate-400">1</span>
              )}
              Kata sandi
            </span>
          </li>
          <li
            aria-current={step === "signature" ? "step" : undefined}
            className={`border-t-2 pt-2 ${
              stepDone
                ? "border-blue-600 font-semibold text-blue-700"
                : hasSignature
                  ? "border-emerald-500 text-slate-500"
                  : "border-slate-200 text-slate-400"
            }`}
          >
            <span className="flex items-center gap-1.5">
              {hasSignature && !stepDone ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <span className="tabular-nums text-slate-400">2</span>
              )}
              {hasSignature && !stepDone
                ? "Tanda tangan (tersimpan)"
                : "Tanda tangan"}
            </span>
          </li>
        </ol>

        {errorMsg && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 border-l-2 border-rose-500 bg-rose-50/60 py-2 pl-3 pr-2 text-sm text-rose-700"
          >
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="mb-5 flex items-start gap-2.5 border-l-2 border-emerald-500 bg-emerald-50/60 py-2 pl-3 pr-2 text-sm text-emerald-700"
          >
            <span>{successMsg}</span>
          </div>
        )}

        {step === "password" ? (
          /* LANGKAH 1: UBAH KATA SANDI */
          <form onSubmit={handlePasswordSubmit} className="space-y-5">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                Buat kata sandi baru
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                Kata sandi Anda masih bawaan sekolah (NIS / NIP). Demi keamanan
                data sesuai UU PDP, buat kata sandi pribadi yang baru.
              </p>
            </div>

            {/* Kata sandi saat ini */}
            {!isSecretStashed && (
              <div>
                <label htmlFor="onb-old-pass" className={labelCls}>
                  Kata sandi saat ini
                </label>
                <div className="relative">
                  <input
                    id="onb-old-pass"
                    type={showOldPass ? "text" : "password"}
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    placeholder="Kata sandi bawaan / NIS / NIP"
                    autoComplete="current-password"
                    className={inputCls}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowOldPass(!showOldPass)}
                    aria-label={
                      showOldPass
                        ? "Sembunyikan kata sandi"
                        : "Tampilkan kata sandi"
                    }
                    className={eyeBtnCls}
                  >
                    {showOldPass ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Kata sandi baru */}
            <div>
              <label htmlFor="onb-new-pass" className={labelCls}>
                Kata sandi baru
              </label>
              <div className="relative">
                <input
                  id="onb-new-pass"
                  type={showNewPass ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={`Minimal ${PASSWORD_MIN} karakter`}
                  autoComplete="new-password"
                  className={inputCls}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass(!showNewPass)}
                  aria-label={
                    showNewPass
                      ? "Sembunyikan kata sandi"
                      : "Tampilkan kata sandi"
                  }
                  className={eyeBtnCls}
                >
                  {showNewPass ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              {/* Kekuatan */}
              {newPassword.length > 0 && (
                <div className="mt-2.5 flex items-center gap-3">
                  <div
                    className="grid flex-1 grid-cols-4 gap-1"
                    aria-hidden="true"
                  >
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className={`h-1 rounded-full transition-colors duration-200 ${
                          n <= strengthSegments ? strengthColor : "bg-slate-100"
                        }`}
                      />
                    ))}
                  </div>
                  <span className="w-12 text-right text-xs text-slate-500">
                    {strengthLabel}
                  </span>
                </div>
              )}
            </div>

            {/* Ulangi kata sandi */}
            <div>
              <label htmlFor="onb-confirm-pass" className={labelCls}>
                Ulangi kata sandi baru
              </label>
              <div className="relative">
                <input
                  id="onb-confirm-pass"
                  type={showConfirmPass ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang kata sandi baru"
                  autoComplete="new-password"
                  className={inputCls}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPass(!showConfirmPass)}
                  aria-label={
                    showConfirmPass
                      ? "Sembunyikan kata sandi"
                      : "Tampilkan kata sandi"
                  }
                  className={eyeBtnCls}
                >
                  {showConfirmPass ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Kriteria */}
            <ul
              className="space-y-1.5 border-t border-slate-100 pt-4"
              aria-label="Kriteria kata sandi"
            >
              {checkResult.rules.map((rule) => (
                <li
                  key={rule.id}
                  className={`flex items-center gap-2 text-xs ${
                    rule.passed ? "text-slate-900" : "text-slate-400"
                  }`}
                >
                  {rule.passed ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <span className="grid h-3.5 w-3.5 shrink-0 place-items-center">
                      <span className="h-1 w-1 rounded-full bg-slate-300" />
                    </span>
                  )}
                  <span>{rule.label}</span>
                </li>
              ))}
            </ul>

            <Button
              type="submit"
              variant="primary"
              className="w-full justify-center py-2.5 text-sm font-medium"
              disabled={loading || savingDone || !checkResult.valid}
            >
              {loading
                ? "Menyimpan kata sandi..."
                : hasSignature
                  ? "Simpan & masuk ke aplikasi"
                  : "Simpan & lanjut"}
            </Button>
          </form>
        ) : (
          /* LANGKAH 2: TANDA TANGAN DIGITAL */
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                Bubuhkan tanda tangan
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                Tanda tangan ini dipakai untuk verifikasi surat izin, rekap
                presensi, dan berkas kedisiplinan sekolah.
              </p>
            </div>

            {/* Pad */}
            <div className="w-full">
              <SignaturePad
                ref={sigRef}
                onChange={setIsSigValid}
                className="h-52 sm:h-64"
              />
            </div>

            {/* Persetujuan UU PDP */}
            <p className="border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
              <span className="font-medium text-slate-700">
                Persetujuan UU PDP (No. 27/2022 Pasal 22 &amp; 25).
              </span>{" "}
              Dengan menyimpan data ini, saya menyetujui pemrosesan data pribadi
              dan biometrik wajah untuk keperluan presensi dan verifikasi
              administrasi resmi SMKN 21 Jakarta.
            </p>

            <Button
              type="button"
              variant="primary"
              className="w-full justify-center py-2.5 text-sm font-medium"
              disabled={loading || savingDone || !isSigValid}
              onClick={handleSignatureSubmit}
            >
              {loading || savingDone
                ? "Menyimpan data..."
                : "Simpan & masuk ke aplikasi"}
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}
