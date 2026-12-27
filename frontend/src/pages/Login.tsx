import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  User,
  Lock,
  AlertCircle,
  Loader2,
  Info,
  HelpCircle,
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
import { ShieldGateDuotoneIcon } from "../components/ui/ThemeIcons";
import studentHeroSkyImg from "../assets/student-hero-sky.webp";
import logoSMKN21 from "../assets/Logo SMKN21.webp";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, login, loadingAuth, logout, todayStatus, refreshTodayStatus } =
    useAuth();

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
      void handleRedirect(user);
    }
  }, [user, loadingAuth]);

  // Tangani query param redirect (akun dihapus atau sesi berakhir)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("deleted") === "1") {
      void logout();
      setErrorMessage(
        "Akun Anda telah dinonaktifkan atau dihapus oleh Administrator. Sesi login telah dihentikan.",
      );
    } else if (params.get("expired") === "1") {
      void logout();
      setErrorMessage(
        "Sesi login Anda telah berakhir demi keamanan. Silakan masuk kembali.",
      );
    } else if (params.get("conflict") === "1") {
      void logout();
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
        void handleRedirect(result.user);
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
        void handleRedirect(result.user);
      } else {
        lastAutoCode.current = "";
        setTotpCode("");
        setErrorMessage(result.message || "Kode 2FA tidak valid.");
      }
    }
  };

  const handleRedirect = async (currentUser: AuthUser) => {
    const rawFrom = (location.state as { from?: { pathname?: string } } | null)
      ?.from?.pathname;

    // Jangan pernah mewariskan rute portal/beranda milik peran sebelumnya setelah logout
    const PORTAL_HOME_PATHS = new Set([
      "/",
      "/login",
      "/libur",
      "/portal-admin",
      "/portal-piket",
      "/portal-siswa",
      "/perpus",
      "/perpus/absensi",
      "/perpus/kiosk",
    ]);

    const ALLOWED_DEEP_ROUTES: Record<string, Set<string>> = {
      admin: new Set([
        "/dashboard",
        "/registrasi",
        "/piket",
        "/pelanggaran",
        "/izin",
        "/harian",
        "/manajemen-pkl",
      ]),
      piket: new Set([
        "/dashboard",
        "/piket",
        "/pelanggaran",
        "/izin",
        "/harian",
        "/manajemen-pkl",
      ]),
      siswa: new Set(["/harian", "/izin", "/pelanggaran", "/pkl"]),
      perpus: new Set(),
    };

    const allowedForRole =
      rawFrom &&
      !PORTAL_HOME_PATHS.has(rawFrom) &&
      ALLOWED_DEEP_ROUTES[currentUser.role]?.has(rawFrom)
        ? rawFrom
        : null;

    if (currentUser.role === "perpus") {
      if (!todayStatus) {
        try {
          await refreshTodayStatus();
        } catch {
          // lanjutkan dengan pengecekan fallback di AbsensiPerpus
        }
      }
      navigate("/perpus", { replace: true });
      return;
    }

    if (currentUser.role === "admin") {
      navigate(allowedForRole || "/portal-admin", { replace: true });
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

    navigate(allowedForRole || defaultPortal, { replace: true });
  };

  return (
    <div className="relative flex min-h-dvh flex-1 flex-col bg-[#F3F7FF] text-[#172554] overflow-hidden">
      {/* Latar Langit & Gedung Sekolah SMKN 21 Full-Bleed Dari Top-0 Menyatu Mulus ke #F3F7FF */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-0 h-[420px] sm:h-[460px] overflow-hidden select-none"
      >
        <img
          src={studentHeroSkyImg}
          alt=""
          className="h-full w-full object-cover object-top"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(243,247,255,0.01) 0%, rgba(243,247,255,0.12) 50%, rgba(243,247,255,0.82) 82%, #F3F7FF 100%)",
          }}
        />
      </div>

      {/* Bilah Atas Transparan Mengambang Tanpa Memotong Background Langit */}
      <header className="relative z-20 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between">
        <div className="inline-flex items-center gap-2.5 h-10 pl-1.5 pr-4 rounded-full border border-white/95 bg-white/90 backdrop-blur-xs shadow-[0_6px_18px_rgba(37,99,235,0.08)]">
          <span className="w-7 h-7 rounded-full bg-white border border-slate-100 p-0.5 flex items-center justify-center shrink-0">
            <img
              src={logoSMKN21}
              alt="Logo SMKN 21 Jakarta"
              className="w-full h-full object-contain"
            />
          </span>
          <span className="font-extrabold text-[#172554] tracking-tight text-xs sm:text-sm">
            SMKN 21 Jakarta
          </span>
        </div>
      </header>

      <div className="relative z-10 flex flex-1 items-center justify-center px-4 pb-8 pt-2 sm:px-6">
        <div className="w-full max-w-md space-y-5">
          {/* Brand Header */}
          <div className="text-center space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#172554] tracking-tight">
              Presensi SMKN 21
            </h1>
            <p className="text-sm text-[#1E3A5F]/80 max-w-xs mx-auto font-medium">
              Sistem Presensi Biometrik Wajah &amp; Manajemen Siswa SMKN 21
              Jakarta
            </p>
          </div>

          {/* Role Selector Tabs (Hanya saat step credentials) */}
          {step === "credentials" && (
            <div
              role="tablist"
              aria-label="Pilih jenis akun"
              className="relative grid grid-cols-2 rounded-full border border-white/95 bg-white/90 backdrop-blur-xs p-1 text-xs sm:text-sm shadow-[0_6px_18px_rgba(37,99,235,0.08)]"
            >
              <span
                aria-hidden="true"
                className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] shadow-[0_4px_12px_rgba(37,99,235,0.25)] transition-transform duration-300 ease-out-expo ${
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
                  className={`relative z-10 min-h-[40px] font-bold transition-colors cursor-pointer flex items-center justify-center ${
                    activeTab === tab
                      ? "text-white"
                      : "text-[#172554]/70 hover:text-[#172554]"
                  }`}
                >
                  {tab === "siswa" ? "Siswa" : "Guru Piket & Admin"}
                </button>
              ))}
            </div>
          )}

          {/* Card Form */}
          <div className="bg-white/95 backdrop-blur-xs p-6 sm:p-7 rounded-[24px] shadow-[0_14px_38px_rgba(37,99,235,0.09),0_1px_2px_rgba(15,23,42,0.03)] border border-white/95">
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
                  <ShieldGateDuotoneIcon className="w-12 h-12 mx-auto" />
                  <h2 className="text-lg font-extrabold text-[#172554]">
                    Verifikasi 2FA
                  </h2>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                    Akun <strong className="text-slate-800">{username}</strong>{" "}
                    dilindungi Autentikasi Dua Faktor. Masukkan kode 6 digit
                    dari aplikasi Authenticator Anda.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="login-totp-code"
                    className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 text-center"
                  >
                    Kode 6-Digit OTP
                  </label>
                  <input
                    id="login-totp-code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    autoComplete="one-time-code"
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
                  className="press w-full mt-2 py-3 px-4 min-h-[44px] bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white font-bold text-sm rounded-full transition-all shadow-[0_8px_20px_rgba(37,99,235,0.28)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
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
                    className="press w-full mt-2 py-3 px-4 min-h-[44px] bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white font-bold text-sm rounded-full transition-all shadow-[0_8px_20px_rgba(37,99,235,0.28)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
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
          <div className="text-center space-y-1">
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
        size="md"
        labelledBy="forgot-password-title"
      >
        <SheetHeader
          id="forgot-password-title"
          title="Bantuan Lupa Kata Sandi"
          subtitle="SMKN 21 Jakarta • Layanan Presensi"
          icon={
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
              <HelpCircle className="w-5 h-5" />
            </div>
          }
          className="border-b border-slate-100"
          onClose={() => setShowForgotModal(false)}
        />
        <SheetBody className="pt-4 space-y-3.5 text-xs sm:text-[13px] text-slate-600 leading-relaxed">
          <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                Untuk Siswa SMKN 21
              </p>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 border border-blue-100">
                Reset via Sekolah
              </span>
            </div>

            <ol className="space-y-2.5 text-slate-700">
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-blue-600 text-[11px] font-bold text-white">
                  1
                </span>
                <span>
                  Lapor langsung ke <strong>Guru Piket</strong> atau{" "}
                  <strong>Administrator</strong> di Ruang Piket / Tata Usaha
                  untuk menjaga keamanan akun presensi.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-blue-600 text-[11px] font-bold text-white">
                  2
                </span>
                <span>
                  Setelah direset oleh petugas, kata sandi kembali ke default
                  yaitu <strong>Nomor Induk Siswa (NIS)</strong> Anda. Segera
                  buat kata sandi baru saat masuk kembali.
                </span>
              </li>
            </ol>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-slate-50/80 p-4 space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Untuk Guru Piket &amp; Staf
            </p>
            <p className="text-slate-600">
              Guru Piket, Petugas Perpustakaan, dan staf sekolah dapat
              menghubungi <strong>Administrator / Tim IT SMKN 21</strong> untuk
              permohonan reset kata sandi akun staf.
            </p>
          </div>
        </SheetBody>
        <SheetFooter>
          <Button
            variant="primary"
            onClick={() => setShowForgotModal(false)}
            className="w-full sm:w-auto sm:min-w-[120px]"
          >
            Mengerti
          </Button>
        </SheetFooter>
      </Sheet>
    </div>
  );
}
