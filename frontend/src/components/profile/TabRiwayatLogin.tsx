import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  History,
  ChevronDown,
  ChevronUp,
  LogIn,
  LogOut,
  AlertTriangle,
  Monitor,
  Loader2,
  MapPin,
  ExternalLink,
  Navigation,
} from "lucide-react";
import api from "../../services/api";
import { AuthUser } from "../../types/auth";

interface LoginHistoryItem {
  id: number;
  action: "LOGIN_SUCCESS" | "LOGOUT" | "SESSION_OVERRIDDEN" | string;
  perangkat: string;
  device_id?: string | null;
  ip_address: string;
  latitude?: number | null;
  longitude?: number | null;
  lokasi?: string | null;
  maps_url?: string | null;
  waktu: string | null;
  is_latest_login?: boolean;
}

interface CurrentSessionInfo {
  perangkat: string;
  ip_address: string;
  device_id?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  lokasi?: string | null;
  maps_url?: string | null;
}

export interface TabRiwayatLoginProps {
  user: AuthUser | null;
}

function formatWibShort(raw: string | null): string {
  if (!raw) return "-";
  const d = new Date(raw.replace(" ", "T") + "+07:00");
  if (Number.isNaN(d.getTime())) return raw;
  try {
    return (
      new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
        .format(d)
        .replace(/\./g, ":") + " WIB"
    );
  } catch {
    return raw + " WIB";
  }
}

export default function TabRiwayatLogin({
  user,
}: TabRiwayatLoginProps): React.JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const [items, setItems] = useState<LoginHistoryItem[]>([]);
  const [currentSession, setCurrentSession] =
    useState<CurrentSessionInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [loadedOnce, setLoadedOnce] = useState(false);
  const autoLocatedRef = useRef(false);

  const fetchHistory = useCallback(async () => {
    if (!user) return null;
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/auth/login_history", {
        params: { limit: 15 },
      });
      if (res.data?.success) {
        const list = Array.isArray(res.data.data) ? res.data.data : [];
        const curr = res.data.current_session || null;
        setItems(list);
        setCurrentSession(curr);
        return curr as CurrentSessionInfo | null;
      } else {
        setError(res.data?.message || "Gagal memuat riwayat login.");
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.message || "Gagal memuat riwayat login akun.",
      );
    } finally {
      setLoading(false);
      setLoadedOnce(true);
    }
    return null;
  }, [user]);

  const detectCurrentSessionLocation = useCallback(
    (silent = false) => {
      if (
        typeof navigator === "undefined" ||
        !navigator.geolocation ||
        locating
      ) {
        if (!silent) {
          setError("Browser perangkat ini tidak mendukung sensor lokasi.");
        }
        return;
      }
      setLocating(true);
      if (!silent) setError("");
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const res = await api.post("/auth/login_location", {
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            });
            if (res.data?.success) {
              await fetchHistory();
            }
          } catch {
            if (!silent) {
              setError("Gagal menyimpan titik lokasi login ke server.");
            }
          } finally {
            setLocating(false);
          }
        },
        () => {
          setLocating(false);
          if (!silent) {
            setError(
              "Izin lokasi ditolak atau sinyal lokasi belum tersedia pada browser.",
            );
          }
        },
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 180000 },
      );
    },
    [fetchHistory, locating],
  );

  useEffect(() => {
    if (!expanded || loadedOnce) return;
    fetchHistory().then((curr) => {
      // Jika sesi aktif belum memiliki titik lokasi Maps, coba sinkronkan otomatis 1x
      if (!curr?.maps_url && !autoLocatedRef.current) {
        autoLocatedRef.current = true;
        detectCurrentSessionLocation(true);
      }
    });
  }, [expanded, loadedOnce, fetchHistory, detectCurrentSessionLocation]);

  const badgeMeta = (action: string) => {
    if (action === "LOGIN_SUCCESS") {
      return {
        label: "Masuk",
        icon: LogIn,
        cls: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
        iconWrap: "bg-emerald-50 text-emerald-600",
      };
    }
    if (action === "SESSION_OVERRIDDEN") {
      return {
        label: "Sesi Digantikan",
        icon: AlertTriangle,
        cls: "bg-amber-50 text-amber-700 border-amber-200/80",
        iconWrap: "bg-amber-50 text-amber-600",
      };
    }
    return {
      label: "Keluar",
      icon: LogOut,
      cls: "bg-slate-100 text-slate-600 border-slate-200",
      iconWrap: "bg-slate-100 text-slate-500",
    };
  };

  return (
    <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white space-y-4">
      <div
        className={`flex items-center justify-between gap-3 ${
          expanded ? "pb-2.5 border-b border-slate-100" : ""
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center flex-shrink-0">
            <History className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h5 className="font-bold text-slate-800 text-xs sm:text-sm">
              Riwayat Login
            </h5>
            <p className="text-[11px] text-slate-500">
              Catatan perangkat, lokasi login, dan tautan peta aktivitas masuk
              akun Anda
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 flex-shrink-0 ${
            expanded
              ? "bg-slate-100 text-slate-700 hover:bg-slate-200"
              : "bg-blue-50 text-blue-600 hover:bg-blue-100"
          }`}
          aria-label={expanded ? "Tutup riwayat login" : "Buka riwayat login"}
        >
          <span>
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </span>
        </button>
      </div>

      {expanded && (
        <div className="space-y-3 animate-in fade-in duration-150">
          {/* Sesi Saat Ini */}
          {currentSession && (
            <div className="rounded-xl bg-blue-50/60 border border-blue-200/80 px-3.5 py-3 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Monitor className="w-4 h-4 text-blue-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {currentSession.perangkat}
                    </p>
                    <p className="text-[11px] text-slate-600 font-mono truncate">
                      IP {currentSession.ip_address}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Sesi Aktif
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-blue-200/60 text-[11px]">
                <span className="inline-flex items-center gap-1 text-slate-700 min-w-0">
                  <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span className="truncate">
                    {currentSession.lokasi ||
                      (locating
                        ? "Mendeteksi lokasi perangkat..."
                        : "Lokasi belum terdeteksi")}
                  </span>
                </span>

                {currentSession.maps_url ? (
                  <a
                    href={currentSession.maps_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 font-semibold transition shrink-0"
                  >
                    <MapPin className="w-3 h-3" />
                    <span>Maps</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={locating}
                    onClick={() => detectCurrentSessionLocation(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 font-semibold transition cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {locating ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Navigation className="w-3 h-3" />
                    )}
                    <span>{locating ? "Mencari..." : "Deteksi Lokasi"}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {loading ? (
            <div className="py-8 flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
              <p className="text-xs">Memuat riwayat login...</p>
            </div>
          ) : error ? (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {error}
            </div>
          ) : items.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              Belum ada catatan riwayat login yang tersimpan. Aktivitas masuk
              dan keluar berikutnya akan tampil otomatis di sini.
            </div>
          ) : (
            <ul className="max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200/80">
              {items.map((item) => {
                const meta = badgeMeta(item.action);
                const Icon = meta.icon;
                return (
                  <li
                    key={item.id}
                    className="px-3.5 py-2.5 flex items-start justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${meta.iconWrap}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${meta.cls}`}
                            >
                              {meta.label}
                            </span>
                            {item.is_latest_login && (
                              <span className="text-[10px] font-semibold text-blue-600">
                                Terbaru
                              </span>
                            )}
                          </div>

                          {item.maps_url && (
                            <a
                              href={item.maps_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 text-[10px] font-semibold transition shrink-0"
                              title="Buka titik lokasi login di Google Maps"
                            >
                              <MapPin className="w-2.5 h-2.5" />
                              <span>Maps</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </div>

                        <p className="text-xs font-medium text-slate-800 mt-1 break-words">
                          {item.perangkat}
                        </p>

                        {item.lokasi && (
                          <p className="text-[11px] text-slate-600 mt-0.5 flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{item.lokasi}</span>
                          </p>
                        )}

                        <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                          IP {item.ip_address} · {formatWibShort(item.waktu)}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
