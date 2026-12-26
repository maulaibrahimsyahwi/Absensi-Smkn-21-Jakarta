import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  FormEvent,
} from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Unlock,
  User,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";
import Button from "../ui/Button";
import { FULLSCREEN_ROUTES } from "../../utils/navVisibility";
import {
  getDeviceId,
  getOrCreateDeviceId,
} from "../../utils/deviceFingerprint";
import {
  getStoredIdleTimeout,
  IdleTimeoutOption,
  IDLE_TIMEOUT_CHANGE_EVENT,
} from "../../utils/idleTimeout";

const WARN_BEFORE_MS = 60 * 1000;
const LOCK_KEY = "smkn21_piket_idle_locked";
const ACTIVITY = [
  "pointerdown",
  "pointermove",
  "keydown",
  "wheel",
  "scroll",
  "touchstart",
] as const;

export default function IdleLockScreen() {
  const { user, logout, isPiket, isAdmin, isPerpus } = useAuth();
  const { pathname } = useLocation();
  const isEligible = Boolean(user && (isPiket || isAdmin || isPerpus));
  const isKiosk = FULLSCREEN_ROUTES.includes(pathname);

  const [idleMinutes, setIdleMinutes] = useState<IdleTimeoutOption>(() =>
    getStoredIdleTimeout()
  );

  const [isLocked, setIsLocked] = useState(() => {
    try {
      return (
        localStorage.getItem(LOCK_KEY) === "true" ||
        sessionStorage.getItem(LOCK_KEY) === "true"
      );
    } catch {
      return false;
    }
  });
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [requires2fa, setRequires2fa] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const lastActivity = useRef(Date.now());

  // Sinkronisasi realtime opsi idle & status kunci lintas tab (mencegah bypass dengan membuka tab baru / AUD-12)
  useEffect(() => {
    const handleSync = (e: Event) => {
      const custom = e as CustomEvent<IdleTimeoutOption>;
      if (custom.detail !== undefined) {
        setIdleMinutes(custom.detail);
      } else {
        setIdleMinutes(getStoredIdleTimeout());
      }
      try {
        const lockedNow = localStorage.getItem(LOCK_KEY) === "true";
        setIsLocked(lockedNow);
      } catch {
        /* abaikan */
      }
    };
    window.addEventListener(IDLE_TIMEOUT_CHANGE_EVENT, handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      window.removeEventListener(IDLE_TIMEOUT_CHANGE_EVENT, handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, []);

  const lock = useCallback(() => {
    setIsLocked(true);
    setSecondsLeft(null);
    setRequires2fa(false);
    setTotpCode("");
    try {
      localStorage.setItem(LOCK_KEY, "true");
      sessionStorage.setItem(LOCK_KEY, "true");
    } catch {
      /* abaikan */
    }
    // Cabut sesi aktif di server & hapus token lokal saat terkunci (true server-enforced lock / AUD-12)
    try {
      const token = localStorage.getItem("smkn21_auth_token");
      const activeDeviceId =
        localStorage.getItem("perpus_device_id") ||
        localStorage.getItem("smkn21_device_id");
      localStorage.removeItem("smkn21_auth_token");
      delete api.defaults.headers.common["Authorization"];
      if (token) {
        void api
          .post("/auth/logout", null, {
            headers: {
              Authorization: `Bearer ${token}`,
              ...(activeDeviceId ? { "X-Device-ID": activeDeviceId } : {}),
            },
            timeout: 4000,
          })
          .catch(() => {});
      }
    } catch {
      /* abaikan */
    }
  }, []);

  useEffect(() => {
    if (isEligible) return;
    setIsLocked(false);
    try {
      localStorage.removeItem(LOCK_KEY);
      sessionStorage.removeItem(LOCK_KEY);
    } catch {
      /* abaikan */
    }
  }, [isEligible]);

  useEffect(() => {
    if (idleMinutes === 0) {
      setSecondsLeft(null);
    }
  }, [idleMinutes]);

  // Pantau aktivitas dengan timestamp; kiosk (/harian, /perpus) & mode nonaktif (0 menit) tidak dihitung idle
  useEffect(() => {
    if (!isEligible || isLocked) return;
    lastActivity.current = Date.now();
    const touch = () => {
      lastActivity.current = Date.now();
      setSecondsLeft(null);
    };
    const check = () => {
      if (isKiosk || idleMinutes === 0) {
        lastActivity.current = Date.now();
        setSecondsLeft(null);
        return;
      }
      const idleTimeoutMs = idleMinutes * 60 * 1000;
      const warnMs = Math.min(WARN_BEFORE_MS, idleTimeoutMs / 2);
      const remaining = idleTimeoutMs - (Date.now() - lastActivity.current);
      if (remaining <= 0) {
        lock();
      } else {
        setSecondsLeft(
          remaining <= warnMs ? Math.ceil(remaining / 1000) : null,
        );
      }
    };
    // capture: scroll di dalam container (tabel, modal) tetap tertangkap
    ACTIVITY.forEach((e) =>
      window.addEventListener(e, touch, { passive: true, capture: true }),
    );
    document.addEventListener("visibilitychange", check);
    const id = setInterval(check, 1000);
    return () => {
      ACTIVITY.forEach((e) =>
        window.removeEventListener(e, touch, { capture: true }),
      );
      document.removeEventListener("visibilitychange", check);
      clearInterval(id);
    };
  }, [isEligible, isLocked, isKiosk, idleMinutes, lock]);

  // Blokir interaksi dan fokus ke halaman di belakang overlay
  useEffect(() => {
    if (!isLocked) return;
    const root = document.getElementById("root");
    root?.setAttribute("inert", "");
    return () => root?.removeAttribute("inert");
  }, [isLocked]);

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!password) {
      setErrorMsg("Masukkan kata sandi akun Anda.");
      return;
    }
    setLoading(true);
    setErrorMsg("");
    try {
      const deviceId =
        user.role === "perpus"
          ? getOrCreateDeviceId()
          : localStorage.getItem("perpus_device_id") || getDeviceId();
      const res = await api.post("/auth/login", {
        username: user.username,
        password,
        role: user.role,
        device_id: deviceId,
        ...(totpCode.trim() ? { totp_code: totpCode.trim() } : {}),
      });
      if (res.data?.success) {
        if (res.data.token) {
          localStorage.setItem("smkn21_auth_token", res.data.token);
          api.defaults.headers.common["Authorization"] = `Bearer ${res.data.token}`;
        }
        if (res.data.user?.role === "perpus" && res.data.user?.active_device_id) {
          try {
            localStorage.setItem(
              "perpus_device_id",
              String(res.data.user.active_device_id),
            );
          } catch {
            /* abaikan */
          }
        }
        setIsLocked(false);
        setPassword("");
        setTotpCode("");
        setRequires2fa(false);
        lastActivity.current = Date.now();
        try {
          localStorage.removeItem(LOCK_KEY);
          sessionStorage.removeItem(LOCK_KEY);
        } catch {
          /* abaikan */
        }
      } else if (res.data?.requires_2fa) {
        setRequires2fa(true);
        setErrorMsg(
          res.data?.message || "Masukkan kode 6 digit 2FA Authenticator.",
        );
      } else {
        setErrorMsg(res.data?.message || "Kata sandi salah.");
        setPassword("");
      }
    } catch (err: unknown) {
      const data = (
        err as { response?: { data?: { message?: string; requires_2fa?: boolean } } }
      ).response?.data;
      if (data?.requires_2fa) {
        setRequires2fa(true);
      }
      setErrorMsg(data?.message || "Kata sandi salah. Silakan coba lagi.");
      if (!data?.requires_2fa) {
        setPassword("");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchUser = () => {
    try {
      localStorage.removeItem(LOCK_KEY);
      sessionStorage.removeItem(LOCK_KEY);
    } catch {
      /* abaikan */
    }
    logout();
    window.location.href = "/login";
  };

  if (!isEligible) return null;

  return (
    <>
      {secondsLeft !== null &&
        !isLocked &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[60] mx-auto flex max-w-sm items-center gap-3 rounded-2xl border border-amber-200 bg-white/95 backdrop-blur-md px-4 py-3 text-sm text-slate-800 shadow-xl animate-in slide-in-from-bottom duration-300 lg:inset-x-auto lg:right-6 lg:bottom-6 lg:mx-0"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-amber-100 bg-amber-50 text-amber-600">
              <Lock className="h-4 w-4" />
            </span>
            <p className="text-xs leading-snug text-slate-700">
              Layar terkunci dalam{" "}
              <strong className="tabular-nums font-bold text-amber-700">
                {secondsLeft}
              </strong>{" "}
              detik. Gerakkan kursor atau ketuk layar untuk tetap aktif.
            </p>
          </div>,
          document.body,
        )}

      {isLocked &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="lock-title"
            className="fixed inset-0 z-[9999] flex items-end justify-center overflow-y-auto bg-slate-950/90 backdrop-blur-md animate-in fade-in duration-300 sm:items-center sm:p-4 select-none"
          >
            <div className="w-full max-w-md rounded-t-3xl bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center shadow-2xl animate-in slide-in-from-bottom duration-300 sm:rounded-3xl sm:p-8">
              <h2
                id="lock-title"
                className="text-lg font-extrabold tracking-tight text-slate-900"
              >
                Layar terkunci
              </h2>
              <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                Tidak ada aktivitas selama {idleMinutes} menit.
                Masukkan kata sandi untuk melanjutkan
              </p>

              <div className="my-5 flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-left">
                <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-blue-700 text-white font-bold">
                  {user?.foto_profil ? (
                    <img
                      src={user.foto_profil as string}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <User className="h-5 w-5 text-blue-200" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {user?.nama || user?.username}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {user?.role === "piket"
                      ? "Guru Piket"
                      : user?.role === "perpus"
                        ? "Petugas Perpustakaan"
                        : "Administrator"}
                  </p>
                </div>
              </div>

              <form onSubmit={handleUnlock} className="space-y-3 text-left">
                {errorMsg && (
                  <div
                    key={errorMsg}
                    role="alert"
                    className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}
                <div>
                  <label
                    htmlFor="unlock-pw"
                    className="mb-1 block text-xs font-bold text-slate-700"
                  >
                    Kata sandi
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="unlock-pw"
                      autoFocus
                      type={showPw ? "text" : "password"}
                      autoComplete="current-password"
                      enterKeyHint="go"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-11 text-sm focus:border-blue-600 focus:outline-hidden focus:ring-2 focus:ring-blue-600/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={
                        showPw
                          ? "Sembunyikan kata sandi"
                          : "Tampilkan kata sandi"
                      }
                      className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPw ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
                {requires2fa && (
                  <div>
                    <label
                      htmlFor="unlock-totp"
                      className="mb-1 block text-xs font-bold text-slate-700"
                    >
                      Kode 2FA Authenticator (6 digit)
                    </label>
                    <input
                      id="unlock-totp"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="123456"
                      value={totpCode}
                      onChange={(e) =>
                        setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm tracking-widest focus:border-blue-600 focus:outline-hidden focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                )}
                <Button
                  type="submit"
                  variant="primary"
                  loading={loading}
                  icon={<Unlock className="h-4 w-4" />}
                  className="w-full"
                >
                  Buka kunci
                </Button>
              </form>

              <button
                type="button"
                onClick={handleSwitchUser}
                className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" /> Ganti akun atau keluar
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
