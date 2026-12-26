import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from "react";
import {
  useLocation,
  useNavigate,
  useNavigationType,
} from "react-router-dom";
import { useAuth } from "./AuthContext";

interface HistoryEntry {
  key: string;
  url: string;
  pathname: string;
  idx: number;
}

export interface GoBackOptions {
  /** Daftar pathname yang tidak boleh menjadi tujuan `navigate(-1)`. */
  disallowPaths?: string[];
  /** Jika true, izinkan kembali ke `/login` (mis. untuk tamu di Kebijakan Privasi). */
  allowLogin?: boolean;
}

export interface NavigationHistoryContextType {
  /**
   * Kembali ke halaman sebelumnya dalam sesi aplikasi jika valid dan aman;
   * bila tidak ada riwayat aman (mis. buka tab baru, reload, atau riwayat sebelumnya `/login`),
   * arahkan dengan `replace: true` ke `fallbackPath` agar tumpukan riwayat tetap bersih.
   */
  goBack: (fallbackPath: string, options?: GoBackOptions) => void;
  /** Mengembalikan URL (`pathname + search`) tepat satu langkah sebelum halaman saat ini, bila ada. */
  getPreviousUrl: () => string | null;
}

const NavigationHistoryContext =
  createContext<NavigationHistoryContextType | null>(null);

function readHistoryIdx(): number {
  if (typeof window === "undefined") return 0;
  const idx = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof idx === "number" ? idx : 0;
}

export function NavigationHistoryProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const navigate = useNavigate();
  const { user, role, isAuthenticated } = useAuth();

  const currentUrl = `${location.pathname}${location.search}`;
  const currentEntry: HistoryEntry = {
    key: location.key,
    url: currentUrl,
    pathname: location.pathname,
    idx: readHistoryIdx(),
  };

  const stackRef = useRef<HistoryEntry[]>([currentEntry]);
  const indexRef = useRef<number>(0);
  const lastAuthSigRef = useRef<string>(`${role ?? "guest"}:${user?.id ?? ""}`);

  // Reset jejak riwayat saat pengguna berganti akun / login / logout agar tidak kembali ke sesi lama
  useEffect(() => {
    const sig = `${role ?? "guest"}:${user?.id ?? ""}`;
    if (sig !== lastAuthSigRef.current) {
      lastAuthSigRef.current = sig;
      stackRef.current = [
        {
          key: location.key,
          url: `${location.pathname}${location.search}`,
          pathname: location.pathname,
          idx: readHistoryIdx(),
        },
      ];
      indexRef.current = 0;
    }
  }, [role, user?.id, location.key, location.pathname, location.search]);

  // Catat setiap perpindahan rute secara sinkron dengan React Router
  useEffect(() => {
    const url = `${location.pathname}${location.search}`;
    const idx = readHistoryIdx();
    const entry: HistoryEntry = {
      key: location.key,
      url,
      pathname: location.pathname,
      idx,
    };

    const stack = stackRef.current;
    const cur = stack[indexRef.current];

    if (cur && cur.key === entry.key && cur.url === entry.url) {
      return;
    }

    if (navigationType === "PUSH") {
      // Pangkas cabang forward bila sebelumnya pengguna sempat tekan Back
      const nextStack = stack.slice(0, indexRef.current + 1);
      nextStack.push(entry);
      // Batasi panjang jejak di memori agar ringan
      if (nextStack.length > 60) {
        nextStack.shift();
      }
      stackRef.current = nextStack;
      indexRef.current = nextStack.length - 1;
      return;
    }

    if (navigationType === "REPLACE") {
      const nextStack = [...stack];
      nextStack[indexRef.current] = entry;
      stackRef.current = nextStack;
      return;
    }

    // POP (Browser Back / Forward atau navigate(-1))
    const byKey = stack.findIndex((item) => item.key === entry.key);
    if (byKey !== -1) {
      stack[byKey] = entry;
      indexRef.current = byKey;
      return;
    }

    const byIdx = stack.findIndex((item) => item.idx === entry.idx);
    if (byIdx !== -1) {
      stack[byIdx] = entry;
      indexRef.current = byIdx;
      return;
    }

    // POP menuju entri pra-refresh yang tidak diketahui — mulai ulang jejak dengan aman
    stackRef.current = [entry];
    indexRef.current = 0;
  }, [location.key, location.pathname, location.search, navigationType]);

  const getPreviousUrl = useCallback((): string | null => {
    if (indexRef.current <= 0) return null;
    return stackRef.current[indexRef.current - 1]?.url ?? null;
  }, []);

  const goBack = useCallback(
    (fallbackPath: string, options?: GoBackOptions) => {
      const disallow = new Set<string>(options?.disallowPaths ?? []);
      if (isAuthenticated) {
        disallow.add("/");
        if (!options?.allowLogin) disallow.add("/login");
        if (location.pathname !== "/libur") disallow.add("/libur");
      }

      const curUrl = `${location.pathname}${location.search}`;

      if (indexRef.current > 0) {
        const prev = stackRef.current[indexRef.current - 1];
        if (
          prev &&
          prev.url !== curUrl &&
          !disallow.has(prev.pathname)
        ) {
          navigate(-1);
          return;
        }
      }

      // Tidak ada langkah mundur yang aman → arahkan ke fallback dengan replace agar tidak membuat loop
      navigate(fallbackPath, { replace: true });
    },
    [isAuthenticated, location.pathname, location.search, navigate],
  );

  const value = useMemo(
    () => ({ goBack, getPreviousUrl }),
    [goBack, getPreviousUrl],
  );

  return (
    <NavigationHistoryContext.Provider value={value}>
      {children}
    </NavigationHistoryContext.Provider>
  );
}

export function useNavigationHistory(): NavigationHistoryContextType {
  const ctx = useContext(NavigationHistoryContext);
  if (!ctx) {
    throw new Error(
      "useNavigationHistory harus digunakan di dalam NavigationHistoryProvider",
    );
  }
  return ctx;
}
