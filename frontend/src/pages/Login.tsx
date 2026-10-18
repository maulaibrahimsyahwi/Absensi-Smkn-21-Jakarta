import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  ShieldCheck,
  User,
  Lock,
  AlertCircle,
  Loader2,
  Info,
  HelpCircle,
  X,
  Eye,
  EyeOff,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { liburService } from "../services/liburService";
import { User as AuthUser } from "../types/auth";
import BiometricPrivacyModal from "../components/common/BiometricPrivacyModal";
import Sheet, {
  SheetHeader,
  SheetBody,
  SheetFooter,
} from "../components/ui/Sheet";
import Button from "../components/ui/Button";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, login, loadingAuth, logout } = useAuth();

  const [activeTab, setActiveTab] = useState<"siswa" | "staf">("siswa");
  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [step, setStep] = useState<"credentials" | "2fa">("credentials");
  const [totpCode, setTotpCode] = useState<string>("");
  const [hpField, setHpField] = useState<string>(""); // Anti-bot honeypot field
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [showForgotModal, setShowForgotModal] = useState<boolean>(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState<boolean>(false);
  const form2faRef = useRef<HTMLFormElement>(null);
  const lastAutoCode = useRef<string>("");

  // Auto-submit 2FA saat 6 digit lengkap tanpa perulangan tak hingga jika salah
  useEffect(() => {
    if (step !== "2fa" || totpCode.length !== 6 || loadingAuth) return;
    if (lastAutoCode.current === totpCode) return;
    lastAutoCode.current = totpCode;
    form2faRef.current?.requestSubmit();
  }, [totpCode, step, loadingAuth]);

  // Jika sudah pernah login (sesi aktif), langsung arahkan ke portal masing-masing
  useEffect(() => {
    if (!loadingAuth && user) {
      handleRedirect(user);
    }
  }, [user, loadingAuth]);

  // Tangani query param redirect (akun dihapus atau sesi berakhir)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("deleted") === "1") {
      logout();
      setErrorMessage(
        "Akun Anda telah dinonaktifkan atau dihapus oleh Administrator. Sesi login telah dihentikan.",
      );
    } else if (params.get("expired") === "1") {
      logout();
      setErrorMessage(
        "Sesi login Anda telah berakhir demi keamanan. Silakan masuk kembali.",
      );
    } else if (params.get("conflict") === "1") {
      logout();
      setErrorMessage(
        "Akun Anda masuk di perangkat lain, sesi di perangkat ini diakhiri. Silakan masuk kembali.",
      );
    }
  }, [location.search]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (step === "credentials") {
      if (!username.trim() || !password) {
        setErrorMessage("Username/NIS dan Password wajib diisi.");
        return;
      }

      const roleRequested = activeTab === "siswa" ? "siswa" : "staf";
      const result = await login(
        username.trim(),
        password,
        roleRequested,
        "",
        hpField,
      );

      if (result.success && result.user) {
        handleRedirect(result.user);
      } else if (result.requires_2fa) {
        setStep("2fa");
        setTotpCode("");
        lastAutoCode.current = "";
      } else {
        setErrorMessage(result.message || "Gagal masuk.");
      }
    } else {
      // Step 2FA
      if (!totpCode.trim() || totpCode.trim().length !== 6) {
        setErrorMessage(
          "Masukkan 6 digit kode dari aplikasi Authenticator Anda.",
        );
        return;
      }

      const roleRequested = activeTab === "siswa" ? "siswa" : "staf";
      const result = await login(
        username.trim(),
        password,
        roleRequested,
        totpCode.trim(),
        hpField,
      );

      if (result.success && result.user) {
        handleRedirect(result.user);
      } else {
        lastAutoCode.current = "";
        setTotpCode("");
        setErrorMessage(result.message || "Kode 2FA tidak valid.");
      }
    }
  };

  const handleRedirect = async (currentUser: AuthUser) => {
    const fromPath = (location.state as { from?: { pathname?: string } })?.from
      ?.pathname;

    if (currentUser.role === "perpus") {
      navigate("/perpus", { replace: true });
      return;
    }

    if (currentUser.role === "admin") {
      const target =
        fromPath && fromPath !== "/libur" ? fromPath : "/portal-admin";
      navigate(target, { replace: true });
      return;
    }

    // Cek apakah hari ini sedang libur untuk siswa dan guru piket
    try {
      const statusToday = await liburService.getStatusToday();
      if (statusToday && !statusToday.is_school_day) {
        navigate("/libur", { replace: true });
        return;
      }
    } catch (err) {
      console.warn("Gagal mengecek status libur saat login:", err);
    }

    const defaultPortal =
      currentUser.role === "siswa" ? "/portal-siswa" : "/portal-piket";

    navigate(fromPath || defaultPortal, { replace: true });
  };

  return (
    <div className="min-h-dvh flex items-center justify-center py-12 px-4 sm:px-6">
      <div className="max-w-md w-full space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Presensi SMKN 21
          </h1>
          <p className="text-sm text-slate-500 max-w-xs mx-auto">
            Sistem Presensi Biometrik Wajah & Manajemen Siswa SMKN 21 Jakarta
          </p>
        </div>

        {/* Role Selector Tabs (Hanya saat step credentials) */}
        {step === "credentials" && (
          <div
            role="tablist"
            aria-label="Pilih jenis akun"
            className="relative grid grid-cols-2 rounded-2xl bg-slate-200/70 p-1 text-xs sm:text-sm"
          >
            <span
              aria-hidden="true"
              className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-xl bg-white shadow-xs transition-transform duration-300 ease-out-expo ${
                activeTab === "staf" ? "translate-x-full" : ""
              }`}
            />
            {(["siswa", "staf"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                onClick={() => {
                  setActiveTab(tab);
                  setErrorMessage("");
                }}
                className={`relative z-10 min-h-[44px] font-bold transition-colors cursor-pointer flex items-center justify-center ${
                  activeTab === tab
                    ? "text-blue-700"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {tab === "siswa" ? "Siswa" : "Guru Piket & Admin"}
              </button>
            ))}
          </div>
        )}

        {/* Card Form */}
        <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-xl shadow-slate-200/50 border border-slate-200/70">
          {errorMessage && (
            <div
              key={errorMessage}
              role="alert"
              className="animate-shake mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-600" />
              <span className="leading-snug">{errorMessage}</span>
            </div>
          )}

          {step === "2fa" ? (
            <form
              ref={form2faRef}
              onSubmit={handleSubmit}
              className="space-y-4 animate-in fade-in"
            >
              {/* Anti-bot Honeypot Input */}
              <input
                type="text"
                name="website_hp"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={hpField}
                onChange={(e) => setHpField(e.target.value)}
                style={{ display: "none" }}
                className="opacity-0 absolute -left-[9999px] w-1 h-1 pointer-events-none"
              />

              <div className="text-center space-y-2 py-1">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shadow-inner ring-4 ring-blue-500/10">
                  <ShieldCheck className="w-7 h-7" />
                </div>
                <h2 className="text-lg font-black text-slate-900">
                  Verifikasi 2FA
                </h2>
                <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                  Akun <strong className="text-slate-800">{username}</strong>{" "}
                  dilindungi Autentikasi Dua Faktor. Masukkan kode 6 digit dari
                  aplikasi Authenticator Anda.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 text-center">
                  Kode 6-Digit OTP
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  autoComplete="one-time-code"
                  autoFocus
                  value={totpCode}
                  onChange={(e) =>
                    setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="• • • • • •"
                  required
                  className="w-full py-3 px-4 bg-slate-50 border border-slate-200 rounded-xl text-center text-2xl tracking-[0.4em] font-mono font-bold text-slate-900 placeholder-slate-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                />
              </div>

              <button
                type="submit"
                disabled={loadingAuth || totpCode.length !== 6}
                className="w-full mt-2 py-3 px-4 min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl transition-all shadow-md shadow-blue-600/20 hover:shadow-lg hover:shadow-blue-600/30 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 active:scale-[0.99]"
              >
                {loadingAuth ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memverifikasi Kode...</span>
                  </>
                ) : (
                  <span>Verifikasi & Masuk</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep("credentials");
                  setTotpCode("");
                  lastAutoCode.current = "";
                  setErrorMessage("");
                }}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors text-center cursor-pointer"
              >
                ← Kembali ke Form Login
              </button>
            </form>
          ) : (
            <>
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Anti-bot Honeypot Input */}
                <input
                  type="text"
                  name="website_hp"
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  value={hpField}
                  onChange={(e) => setHpField(e.target.value)}
                  style={{ display: "none" }}
                  className="opacity-0 absolute -left-[9999px] w-1 h-1 pointer-events-none"
                />

                <div>
                  <label
                    htmlFor="username"
                    className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
                  >
                    {activeTab === "siswa"
                      ? "Nomor Induk Siswa (NIS)"
                      : "Username Staf"}
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <User className="w-4 h-4" />
                    </div>
                    <input
                      id="username"
                      name="username"
                      type="text"
                      autoComplete="username"
                      inputMode={activeTab === "siswa" ? "numeric" : "text"}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={
                        activeTab === "siswa"
                          ? "Masukkan NIS Anda (contoh: 21312)"
                          : "Username Admin atau Guru Piket"
                      }
                      required
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="password"
                      className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                    >
                      Kata Sandi (Password)
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowForgotModal(true)}
                      className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                    >
                      Lupa Kata Sandi?
                    </button>
                  </div>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      enterKeyHint="go"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        activeTab === "siswa"
                          ? "Default password sama dengan NIS"
                          : "Masukkan password akun"
                      }
                      required
                      className="w-full pl-10 pr-11 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={
                        showPassword
                          ? "Sembunyikan kata sandi"
                          : "Tampilkan kata sandi"
                      }
                      className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-400 hover:text-slate-700 transition cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {activeTab === "siswa" ? (
                    <p className="text-[11px] text-slate-400 mt-1.5 flex items-center gap-1">
                      <Info className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
                      <span>
                        Untuk pertama kali, password siswa sama dengan NIS
                      </span>
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500 mt-1.5 flex items-center gap-1">
                      <Info className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
                      <span>Guru Piket masuk menggunakan akun resmi</span>
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loadingAuth}
                  className="w-full mt-2 py-3 px-4 min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl transition-all shadow-md shadow-blue-600/20 hover:shadow-lg hover:shadow-blue-600/30 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 active:scale-[0.99]"
                >
                  {loadingAuth ? (
                    <>
                      <span>Memverifikasi...</span>
                    </>
                  ) : (
                    <>
                      <span>Masuk</span>
                    </>
                  )}
                </button>
              </form>
            </>
          )}
        </div>

        {/* Footer Hak Privasi & Kepatuhan UU PDP */}
        <div className="mt-4 text-center space-y-1">
          <button
            type="button"
            onClick={() => setShowPrivacyModal(true)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 transition cursor-pointer"
          >
            <span>Kebijakan Privasi</span>
          </button>
          <p className="text-[11px] text-slate-400">
            SMK Negeri 21 Jakarta • Layanan Presensi
          </p>
        </div>
      </div>

      {/* Modal Kebijakan Privasi Biometrik UU PDP */}
      <BiometricPrivacyModal
        isOpen={showPrivacyModal}
        onClose={() => setShowPrivacyModal(false)}
      />

      {/* Sheet Bantuan Lupa Kata Sandi */}
      <Sheet
        isOpen={showForgotModal}
        onClose={() => setShowForgotModal(false)}
        size="sm"
      >
        <SheetHeader
          title="Bantuan Lupa Kata Sandi"
          subtitle="SMKN 21 Jakarta • Layanan Presensi"
          icon={<HelpCircle className="w-5 h-5 text-blue-600" />}
          onClose={() => setShowForgotModal(false)}
        />
        <SheetBody className="space-y-3.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-100 text-blue-900 space-y-1">
            <p className="font-bold text-xs">Untuk Siswa SMKN 21</p>
            <p className="text-xs text-blue-800">
              Untuk menjaga integritas dan keamanan akun presensi sekolah,
              silakan melapor langsung ke <strong>Guru Piket</strong> atau{" "}
              <strong>Petugas Admin Sekolah</strong> di Ruang Piket / Tata
              Usaha.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100 text-emerald-900 space-y-1">
            <p className="font-bold text-xs">Prosedur Reset</p>
            <p className="text-xs text-emerald-800">
              Petugas admin dapat mereset kata sandi Anda dalam 1 detik. Setelah
              direset, kata sandi Anda akan kembali ke default yaitu{" "}
              <strong>Nomor Induk Siswa (NIS)</strong> Anda.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100 text-emerald-900 space-y-1">
            <p className="font-bold text-xs">Catatan Staf</p>
            Guru Piket & Admin dapat menghubungi tim IT / Admin SMKN 21 untuk
            permohonan reset sandi akun staf
          </div>
        </SheetBody>
        <SheetFooter>
          <Button
            variant="primary"
            onClick={() => setShowForgotModal(false)}
            className="w-full sm:w-auto"
          >
            Mengerti
          </Button>
        </SheetFooter>
      </Sheet>
    </div>
  );
}
