import React, { useEffect, useId, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import api from "../../services/api";
import { unwrapList } from "../../utils/api";
import { INPUT_CLASS } from "../ui/Field";
import Button from "../ui/Button";
import { Siswa } from "../../types/auth";

export default function StudentPicker({
  value,
  onChange,
  label = "Siswa",
}: {
  value: Siswa | null;
  onChange: (s: Siswa | null) => void;
  label?: string;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Siswa[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (value || q.length < 2) {
      setResults([]);
      setHasSearched(false);
      return;
    }
    let stale = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.get("/siswa", {
          params: { search: q, status: "Aktif", limit: 20 },
        });
        if (!stale) {
          const qLower = q.toLowerCase();
          const matched = unwrapList<Siswa>(res.data)
            .filter((s) => {
              if (s.status === "Alumni") return false;
              const nama = (s.nama || "").toLowerCase();
              const nis = (s.nis || "").toLowerCase();
              const kelas = (s.kelas || "").toLowerCase();
              return (
                nama.includes(qLower) ||
                nis.includes(qLower) ||
                kelas.includes(qLower)
              );
            })
            .sort((a, b) => {
              const aExact =
                (a.nis || "").toLowerCase().startsWith(qLower) ||
                (a.nama || "").toLowerCase().startsWith(qLower);
              const bExact =
                (b.nis || "").toLowerCase().startsWith(qLower) ||
                (b.nama || "").toLowerCase().startsWith(qLower);
              if (aExact !== bExact) return aExact ? -1 : 1;
              return (a.nama || "").localeCompare(b.nama || "");
            })
            .slice(0, 10);
          setResults(matched);
          setHasSearched(true);
        }
      } catch {
        if (!stale) {
          setResults([]);
          setHasSearched(true);
        }
      } finally {
        if (!stale) setLoading(false);
      }
    }, 220);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [query, value]);

  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 flex h-5 items-center gap-1 text-xs font-bold text-[#172554]"
      >
        <span>{label}</span>
        <span className="text-rose-500">*</span>
      </label>
      {value ? (
        <div className="flex min-h-11 items-center justify-between gap-2.5 rounded-xl border border-[#C7DCFD] bg-[#EEF5FF]/70 px-3 py-1.5">
          <div className="min-w-0">
            <p className="truncate text-xs sm:text-sm font-bold text-[#172554] leading-tight">
              {value.nama}
            </p>
            <p className="text-[11px] text-slate-600 truncate leading-tight">
              <span className="font-mono">{value.nis}</span> &middot;{" "}
              {value.kelas}
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              onChange(null);
              setQuery("");
            }}
          >
            Ganti
          </Button>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#2563EB]/70" />
            <input
              id={id}
              type="text"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ketik nama atau NIS (min. 2 huruf)"
              className={`${INPUT_CLASS} pl-10 pr-10`}
            />
            {loading ? (
              <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#2563EB]" />
            ) : query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setResults([]);
                }}
                aria-label="Hapus pencarian siswa"
                className="press absolute right-2 top-1/2 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-full bg-[#EEF5FF] text-[#2563EB] hover:bg-[#DCEAFE] transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
          {results.length > 0 && (
            <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              {results.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(s);
                      setQuery("");
                      setResults([]);
                    }}
                    className="flex min-h-12 w-full flex-col items-start justify-center px-3 py-2 text-left hover:bg-blue-50/60 transition-colors cursor-pointer"
                  >
                    <span className="text-sm font-semibold text-slate-900">
                      {s.nama}
                    </span>
                    <span className="text-xs text-slate-500">
                      <span className="font-mono">{s.nis}</span> &middot;{" "}
                      {s.kelas}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {hasSearched &&
            !loading &&
            results.length === 0 &&
            query.trim().length >= 2 && (
              <div className="mt-2 rounded-xl border border-dashed border-slate-200 bg-[#F8FBFF] px-3.5 py-2.5 text-xs text-slate-500">
                Tidak ada siswa aktif yang cocok dengan{" "}
                <span className="font-semibold text-[#172554]">
                  &ldquo;{query.trim()}&rdquo;
                </span>
                .
              </div>
            )}
        </>
      )}
    </div>
  );
}
