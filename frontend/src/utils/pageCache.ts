/**
 * Cache memori ringan (Stale-While-Revalidate) antar-navigasi dalam satu sesi.
 * Hanya disimpan di RAM (tidak menyentuh localStorage) dan dibersihkan otomatis
 * saat pengguna keluar atau berganti akun agar data tidak pernah tercampur.
 */

interface CacheEntry<T> {
  data: T;
  savedAt: number;
}

const memoryStore = new Map<string, CacheEntry<unknown>>();

/** Durasi default cache dianggap masih layak langsung ditampilkan saat tombol Kembali ditekan (5 menit). */
const DEFAULT_MAX_AGE_MS = 5 * 60 * 1000;

export function getPageCache<T>(
  key: string,
  maxAgeMs = DEFAULT_MAX_AGE_MS,
): T | null {
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (Date.now() - entry.savedAt > maxAgeMs) {
    memoryStore.delete(key);
    return null;
  }
  return entry.data as T;
}

export function setPageCache<T>(key: string, data: T): void {
  memoryStore.set(key, {
    data,
    savedAt: Date.now(),
  });
}

export function clearPageCache(prefix?: string): void {
  if (!prefix) {
    memoryStore.clear();
    return;
  }
  for (const k of memoryStore.keys()) {
    if (k.startsWith(prefix)) {
      memoryStore.delete(k);
    }
  }
}
