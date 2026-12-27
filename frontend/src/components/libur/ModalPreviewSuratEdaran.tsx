import React, { useEffect } from "react";
import { ExternalLink, Download, X } from "lucide-react";

export interface ModalPreviewSuratEdaranProps {
  isOpen: boolean;
  onClose: () => void;
  suratData: {
    lampiran_surat?: string | null;
    url?: string | null;
    nama?: string;
    judul?: string;
    nama_file_surat?: string | null;
    filename?: string | null;
    [key: string]: any;
  } | null;
}

const actionBtn =
  "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer";

export default function ModalPreviewSuratEdaran({
  isOpen,
  onClose,
  suratData,
}: ModalPreviewSuratEdaranProps): React.JSX.Element | null {
  // Tutup dengan tombol Esc
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !suratData) return null;

  const url = suratData.lampiran_surat || suratData.url || "";
  const nama = suratData.nama || suratData.judul || "Surat Edaran Resmi";
  const namaFile =
    suratData.nama_file_surat || suratData.filename || "Dokumen Lampiran";
  const isPdf = url.toLowerCase().includes(".pdf");

  return (
    <div
      className="fixed inset-0 z-70 flex items-center justify-center p-3 sm:p-6 bg-slate-900/60"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={nama}
    >
      <div className="bg-white rounded-lg w-full max-w-4xl max-h-[92vh] flex flex-col border border-slate-200 shadow-lg overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 truncate">
              {nama}
            </h3>
            <p className="text-xs text-slate-500 truncate">{namaFile}</p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {url && (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className={actionBtn}
                title="Buka di tab baru"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Buka</span>
              </a>
            )}
            {url && (
              <a href={url} download className={actionBtn} title="Unduh berkas">
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Unduh</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 ml-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              title="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Isi */}
        <div className="flex-1 overflow-auto bg-slate-50 flex items-center justify-center min-h-[380px]">
          {isPdf ? (
            <iframe
              src={url}
              title={nama}
              className="w-full h-[72vh] bg-white border-none"
            />
          ) : (
            <div className="p-4 flex items-center justify-center w-full">
              <img
                src={url}
                alt={nama}
                className="max-w-full max-h-[70vh] rounded-md object-contain"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
