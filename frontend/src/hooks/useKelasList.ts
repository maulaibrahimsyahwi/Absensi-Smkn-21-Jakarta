import { useState, useEffect, useCallback, useMemo } from "react";
import api from "../services/api";
import { useRealtimeSubscription } from "../services/realtimeService";
import {
  JURUSAN_SMKN21,
  DAFTAR_KELAS_SMKN21,
  KELAS_PER_JURUSAN,
  KelasDropdownGroup,
} from "../constants/schoolData";

export interface MasterKelasItem {
  id: number;
  nama: string;
  tingkat: string;
  jurusan: string;
  nama_jurusan: string;
  urutan: number;
  jumlah_siswa_aktif: number;
  jumlah_siswa_total: number;
  created_at?: string | null;
}

const BADGE_PALETTE = [
  "bg-blue-100 text-blue-800 border-blue-200",
  "bg-emerald-100 text-emerald-800 border-emerald-200",
  "bg-amber-100 text-amber-800 border-amber-200",
  "bg-purple-100 text-purple-800 border-purple-200",
  "bg-rose-100 text-rose-800 border-rose-200",
  "bg-cyan-100 text-cyan-800 border-cyan-200",
  "bg-indigo-100 text-indigo-800 border-indigo-200",
];

function badgeForJurusan(kode: string): string {
  const known = JURUSAN_SMKN21.find((j) => j.kode === kode);
  if (known) return known.badge;
  let hash = 0;
  for (let i = 0; i < kode.length; i++) {
    hash = (hash * 31 + kode.charCodeAt(i)) % BADGE_PALETTE.length;
  }
  return BADGE_PALETTE[Math.abs(hash) % BADGE_PALETTE.length];
}

// Shared module-level cache so all dropdowns update instantaneously together
let cachedItems: MasterKelasItem[] | null = null;
let inFlightPromise: Promise<MasterKelasItem[]> | null = null;
const listeners = new Set<(items: MasterKelasItem[]) => void>();

function broadcastCache(items: MasterKelasItem[]) {
  cachedItems = items;
  listeners.forEach((fn) => fn(items));
}

async function fetchKelasFromServer(force = false): Promise<MasterKelasItem[]> {
  if (!force && cachedItems !== null) {
    return cachedItems;
  }
  if (!force && inFlightPromise) {
    return inFlightPromise;
  }
  const req = api
    .get<{ success: boolean; data: MasterKelasItem[] }>("/kelas")
    .then((res) => {
      const items = res.data?.success && Array.isArray(res.data.data) ? res.data.data : [];
      broadcastCache(items);
      return items;
    })
    .catch((err) => {
      console.error("Gagal memuat master kelas:", err);
      return cachedItems ?? [];
    })
    .finally(() => {
      if (inFlightPromise === req) {
        inFlightPromise = null;
      }
    });
  inFlightPromise = req;
  return req;
}

export function invalidateKelasCache() {
  void fetchKelasFromServer(true);
}

export function buildKelasDropdownGroups(
  items: MasterKelasItem[],
): KelasDropdownGroup[] {
  const byJur = new Map<
    string,
    { kode: string; nama: string; options: Array<{ value: string; label: string }> }
  >();

  items.forEach((item) => {
    const kode = item.jurusan || "LAINNYA";
    if (!byJur.has(kode)) {
      const defaultMeta = JURUSAN_SMKN21.find((j) => j.kode === kode);
      byJur.set(kode, {
        kode,
        nama: item.nama_jurusan || defaultMeta?.nama || `Jurusan ${kode}`,
        options: [],
      });
    }
    byJur.get(kode)!.options.push({
      value: item.nama,
      label: item.nama,
    });
  });

  return Array.from(byJur.values()).map((entry) => ({
    group:
      entry.nama && entry.nama !== `Jurusan ${entry.kode}`
        ? `${entry.nama} (${entry.kode})`
        : entry.kode,
    badge: entry.kode,
    badgeClass: badgeForJurusan(entry.kode),
    options: entry.options,
  }));
}

export function useKelasList() {
  const [items, setItems] = useState<MasterKelasItem[] | null>(cachedItems);
  const [loading, setLoading] = useState<boolean>(cachedItems === null);

  const refreshKelas = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchKelasFromServer(true);
      setItems(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const onUpdate = (next: MasterKelasItem[]) => {
      setItems(next);
      setLoading(false);
    };
    listeners.add(onUpdate);
    if (cachedItems === null) {
      void fetchKelasFromServer(false).then((data) => {
        setItems(data);
        setLoading(false);
      });
    } else {
      setItems(cachedItems);
      setLoading(false);
    }
    return () => {
      listeners.delete(onUpdate);
    };
  }, []);

  useRealtimeSubscription(["kelas", "siswa"], () => {
    void fetchKelasFromServer(true);
  });

  const kelasList = useMemo(() => items ?? [], [items]);

  const daftarKelas = useMemo(() => {
    if (items === null) return DAFTAR_KELAS_SMKN21;
    return items.map((i) => i.nama);
  }, [items]);

  const kelasPerJurusan = useMemo(() => {
    if (items === null) return KELAS_PER_JURUSAN;
    const map: Record<string, string[]> = {};
    items.forEach((i) => {
      const jur = i.jurusan || "LAINNYA";
      if (!map[jur]) map[jur] = [];
      map[jur].push(i.nama);
    });
    return map;
  }, [items]);

  const kelasGroupsDropdown = useMemo<KelasDropdownGroup[]>(() => {
    if (items === null) {
      return JURUSAN_SMKN21.map((jur) => ({
        group: `${jur.nama} (${jur.kode})`,
        badge: jur.kode,
        badgeClass: jur.badge,
        options: (KELAS_PER_JURUSAN[jur.kode] || []).map((k) => ({
          value: k,
          label: k,
        })),
      }));
    }
    return buildKelasDropdownGroups(items);
  }, [items]);

  const jurusanOptions = useMemo(() => {
    const map = new Map<string, string>();
    JURUSAN_SMKN21.forEach((j) => map.set(j.kode, j.nama));
    kelasList.forEach((k) => {
      if (k.jurusan && !map.has(k.jurusan)) {
        map.set(k.jurusan, k.nama_jurusan || k.jurusan);
      }
    });
    return Array.from(map.entries()).map(([kode, nama]) => ({
      kode,
      nama,
      badge: badgeForJurusan(kode),
    }));
  }, [kelasList]);

  return {
    kelasList,
    daftarKelas,
    kelasPerJurusan,
    kelasGroupsDropdown,
    jurusanOptions,
    loading,
    refreshKelas,
  };
}
