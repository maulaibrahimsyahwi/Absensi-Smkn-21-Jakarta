import React from "react";
import { MapPin, FileText, X } from "lucide-react";
import type { LogbookItem } from "./pklSiswaTypes";

export interface PklSiswaHistorySectionProps {
  history: LogbookItem[];
  onPreviewFoto: (url: string | null) => void;
}

export function PklSiswaHistorySection({
  history,
  onPreviewFoto,
}: PklSiswaHistorySectionProps): React.JSX.Element {
  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-blue-600" />
          <h2 className="text-sm font-bold text-slate-900">
            Riwayat Logbook PKL Saya
          </h2>
        </div>
        <span className="text-xs font-semibold text-slate-500 tabular-nums">
          {history.length} catatan
        </span>
      </div>

      {history.length === 0 ? (
        <div className="py-10 px-5 text-center text-xs text-slate-500">
          Belum ada riwayat logbook PKL. Lakukan scan wajah &amp; isi logbook
          harian Anda.
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {history.map((item) => {
            const isTelat = item.status_kehadiran.includes("Terlambat");
            return (
              <li
                key={item.id}
                className="p-4 sm:px-5 space-y-2 hover:bg-slate-50/50 transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="font-bold text-slate-900 tabular-nums">
                      {item.tanggal}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="tabular-nums text-slate-500">
                      {item.jam_absen.slice(0, 5)} WIB
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isTelat ? "bg-amber-500" : "bg-emerald-500"
                        }`}
                      />
                      {item.status_kehadiran}
                    </span>
                  </div>
                  {item.maps_url && (
                    <a
                      href={item.maps_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Maps</span>
                    </a>
                  )}
                </div>

                <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                  {item.kegiatan}
                </p>

                {item.kendala && (
                  <p className="text-xs text-slate-500">
                    <strong className="text-slate-700">Kendala:</strong>{" "}
                    {item.kendala}
                  </p>
                )}

                {item.catatan_pembimbing && (
                  <div className="rounded-xl bg-blue-50/70 border border-blue-100 px-3 py-2 text-xs text-blue-900">
                    <strong>Catatan Pembimbing / Piket:</strong>{" "}
                    {item.catatan_pembimbing}
                  </div>
                )}

                {item.foto_kegiatan && (
                  <button
                    type="button"
                    onClick={() => onPreviewFoto(item.foto_kegiatan || null)}
                    className="inline-flex items-center gap-2 mt-1 rounded-xl border border-slate-200 p-1 hover:border-blue-300 transition-colors cursor-pointer"
                  >
                    <img
                      src={item.foto_kegiatan}
                      alt="Foto kegiatan"
                      className="h-14 w-20 object-cover rounded-lg"
                    />
                    <span className="text-xs font-semibold text-blue-600 pr-2">
                      Lihat foto
                    </span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export interface PklSiswaPhotoLightboxProps {
  previewFoto: string | null;
  onClose: () => void;
}

export function PklSiswaPhotoLightbox({
  previewFoto,
  onClose,
}: PklSiswaPhotoLightboxProps): React.JSX.Element | null {
  if (!previewFoto) return null;

  return (
    <div className="fixed inset-0 z-[85] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Tutup pratinjau foto"
        tabIndex={-1}
        onClick={onClose}
        className="fixed inset-0 cursor-default bg-transparent"
      />
      <div className="relative z-10 max-w-3xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <p className="text-xs font-bold text-slate-900">Foto Kegiatan PKL</p>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 bg-slate-50 flex items-center justify-center">
          <img
            src={previewFoto}
            alt="Foto kegiatan PKL"
            className="max-h-[75vh] w-auto object-contain rounded-xl"
          />
        </div>
      </div>
    </div>
  );
}
