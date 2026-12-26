import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Users, Search, Loader2 } from "lucide-react";
import api from "../../services/api";
import { useRealtimeSubscription } from "../../services/realtimeService";
import { useDelayedLoading } from "../../hooks/useDelayedLoading";
import { getPageCache, setPageCache } from "../../utils/pageCache";

interface ClassmateAttendance {
  id: number;
  nis: string;
  nama: string;
  is_ketua_kelas: boolean;
  status: string;
  kategori: "hadir" | "izin" | "alpa" | "belum";
  jam_masuk: string | null;
}

interface KelasKehadiranResponse {
  success: boolean;
  kelas: string;
  tanggal: string;
  ringkasan: {
    total: number;
    hadir: number;
    tepat_waktu: number;
    terlambat: number;
    izin_sakit: number;
    alpa: number;
    belum: number;
  };
  daftar: ClassmateAttendance[];
}

type FilterKey = "semua" | "belum" | "hadir" | "izin";

const statusDot = (
  status: string,
  kategori: ClassmateAttendance["kategori"],
) => {
  if (kategori === "belum") return "bg-slate-300";
  if (kategori === "alpa") return "bg-rose-500";
  if (kategori === "izin") return "bg-blue-500";
  if (status.includes("Terlambat")) return "bg-amber-500";
  return "bg-emerald-500";
};

export default function KetuaKelasCard(): React.JSX.Element | null {
  const initialCached = getPageCache<KelasKehadiranResponse>(
    "ketua_kelas_today",
  );
  const [data, setData] = useState<KelasKehadiranResponse | null>(
    initialCached,
  );
  const [loading, setLoading] = useState<boolean>(!initialCached);
  const showLoader = useDelayedLoading(loading, Boolean(data));
  const [filter, setFilter] = useState<FilterKey>("belum");
  const [search, setSearch] = useState<string>("");

  const fetchClassAttendance = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get<KelasKehadiranResponse>(
        "/siswa/kelas/kehadiran_hari_ini",
      );
      if (res.data?.success) {
        setData(res.data);
        setPageCache("ketua_kelas_today", res.data);
      }
    } catch {
      // silent if revoked or network issue
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchClassAttendance(Boolean(initialCached));
  }, [fetchClassAttendance]);

  useRealtimeSubscription(["presensi", "izin", "siswa", "pkl"], () => {
    fetchClassAttendance(true);
  });

  const filteredList = useMemo(() => {
    const list = data?.daftar || [];
    const term = search.trim().toLowerCase();
    return list.filter((item) => {
      if (filter === "belum" && item.kategori !== "belum") return false;
      if (filter === "hadir" && item.kategori !== "hadir") return false;
      if (
        filter === "izin" &&
        item.kategori !== "izin" &&
        item.kategori !== "alpa"
      ) {
        return false;
      }
      if (term) {
        return (
          item.nama.toLowerCase().includes(term) ||
          item.nis.toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [data?.daftar, filter, search]);

  if (showLoader) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs p-5 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
        <span>Memuat status kehadiran kelas...</span>
      </section>
    );
  }

  if (!data) return null;

  const r = data.ringkasan;
  const filterTabs: Array<{ key: FilterKey; label: string; count: number }> = [
    { key: "belum", label: "Belum Absen", count: r.belum },
    { key: "hadir", label: "Hadir", count: r.hadir },
    { key: "izin", label: "Izin / Sakit", count: r.izin_sakit + r.alpa },
    { key: "semua", label: "Semua", count: r.total },
  ];

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 grid place-items-center shrink-0">
            <Users className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-bold text-slate-900">
                Pantau Kehadiran Kelas · {data.kelas}
              </h2>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-100">
                Ketua / Wakil
              </span>
            </div>
            <p className="text-xs text-slate-500 tabular-nums mt-0.5">
              {r.hadir} dari {r.total} hadir · {r.izin_sakit} izin/sakit ·{" "}
              <span
                className={r.belum > 0 ? "font-semibold text-amber-700" : ""}
              >
                {r.belum} belum presensi
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/60 space-y-2.5">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          {filterTabs.map((t) => {
            const active = filter === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setFilter(t.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center justify-between sm:justify-center gap-1.5 border ${
                  active
                    ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <span className="truncate">{t.label}</span>
                <span
                  className={`tabular-nums text-[11px] px-1.5 py-0.2 rounded-md ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau NIS teman sekelas..."
            className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 bg-white text-xs placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-hidden"
          />
        </div>
      </div>

      {/* Student List (Read-Only, Privacy Safe) */}
      {filteredList.length === 0 ? (
        <div className="py-8 px-5 text-center text-xs text-slate-500">
          {filter === "belum" && !search
            ? "Seluruh siswa di kelas ini sudah tercatat presensi / izin hari ini."
            : "Tidak ada siswa yang sesuai dengan filter saat ini."}
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto overscroll-contain">
          {filteredList.map((item) => (
            <li
              key={item.id}
              className="px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50/60 transition-colors"
            >
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 truncate">
                  {item.nama}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  NIS {item.nis}
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                  <span
                    className={`w-2 h-2 rounded-full ${statusDot(item.status, item.kategori)}`}
                    aria-hidden
                  />
                  {item.status}
                </span>
                {item.jam_masuk && (
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    {item.jam_masuk} WIB
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
