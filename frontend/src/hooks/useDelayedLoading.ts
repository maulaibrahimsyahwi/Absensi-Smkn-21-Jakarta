import { useEffect, useState } from "react";

interface NetworkInfoLike {
  effectiveType?: string;
  rtt?: number;
  saveData?: boolean;
}

/**
 * Mengukur jeda ideal sebelum menampilkan skeleton sesuai kualitas jaringan perangkat.
 * - Koneksi lambat (2G/3G atau RTT tinggi): tampilkan skeleton lebih cepat agar terasa responsif.
 * - Koneksi normal/cepat (4G/Wi-Fi): tunda ~260ms supaya tidak muncul kedipan skeleton saat data cepat masuk.
 */
export function getNetworkAwareSkeletonDelay(baseDelayMs = 260): number {
  if (typeof navigator === "undefined") return baseDelayMs;
  const conn = (navigator as Navigator & { connection?: NetworkInfoLike })
    .connection;
  if (!conn) return baseDelayMs;

  const eff = String(conn.effectiveType || "").toLowerCase();
  const rtt = typeof conn.rtt === "number" ? conn.rtt : 0;

  if (eff === "slow-2g" || eff === "2g" || rtt >= 600) {
    return 80;
  }
  if (eff === "3g" || rtt >= 300 || conn.saveData) {
    return 150;
  }
  return baseDelayMs;
}

/**
 * Hook penunda skeleton adaptif:
 * - Tidak pernah menampilkan skeleton jika data cache sudah tersedia (`hasData = true`).
 * - Hanya memunculkan skeleton saat `isLoading` benar-benar melewati ambang jeda jaringan.
 */
export function useDelayedLoading(
  isLoading: boolean,
  hasData = false,
  baseDelayMs = 260,
): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isLoading || hasData) {
      setVisible(false);
      return;
    }

    const delay = getNetworkAwareSkeletonDelay(baseDelayMs);
    const timer = window.setTimeout(() => {
      setVisible(true);
    }, delay);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isLoading, hasData, baseDelayMs]);

  return isLoading && !hasData && visible;
}
