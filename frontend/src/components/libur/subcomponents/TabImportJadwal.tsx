import React from "react";
import { Upload, Check, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import type { ImportStats } from "../types";
import { UI_CLASSES } from "../constants";
import { formatFileSize } from "../utils/holidayUtils";

interface TabImportJadwalProps {
  importFileObj: File | null;
  isImporting: boolean;
  isDragOver: boolean;
  importStats: ImportStats | null;
  onFileSelect: (file: File | null) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onSubmitImport: (e: React.FormEvent<HTMLFormElement>) => void;
}

export default function TabImportJadwal({
  importFileObj,
  isImporting,
  isDragOver,
  importStats,
  onFileSelect,
  onDragOver,
  onDragLeave,
  onDrop,
  onSubmitImport,
}: TabImportJadwalProps): React.JSX.Element {
  return (
    <form onSubmit={onSubmitImport} className="max-w-xl mx-auto space-y-4">
      <div
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={`border border-dashed rounded-2xl px-6 py-10 text-center transition-colors ${
          isDragOver
            ? "border-blue-500 bg-blue-50/40"
            : "border-slate-300 hover:border-blue-400"
        }`}
      >
        <input
          type="file"
          id="excelFileInput"
          accept=".xlsx,.csv,.xls"
          onChange={(e) => {
            const file = e.target.files?.[0] || null;
            onFileSelect(file);
          }}
          className="hidden"
        />

        {importFileObj ? (
          <div className="space-y-1.5">
            <Check className="w-5 h-5 mx-auto text-emerald-600" />
            <p className="text-sm font-medium text-slate-900 break-all">
              {importFileObj.name}
            </p>
            <p className="text-xs text-slate-500">
              {formatFileSize(importFileObj.size)} · siap diimpor
            </p>
            <label
              htmlFor="excelFileInput"
              className="inline-block pt-1 text-xs font-medium text-slate-700 underline underline-offset-4 decoration-slate-300 hover:decoration-slate-900 cursor-pointer"
            >
              Ganti file
            </label>
          </div>
        ) : (
          <label htmlFor="excelFileInput" className="cursor-pointer block space-y-1.5">
            <Upload className="w-5 h-5 mx-auto text-slate-400" />
            <p className="text-sm font-medium text-slate-900">
              {isDragOver
                ? "Lepaskan file di sini"
                : "Tarik file ke sini, atau klik untuk memilih"}
            </p>
            <p className="text-xs text-slate-500">Format .xlsx, .xls, atau .csv</p>
          </label>
        )}
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={!importFileObj || isImporting}
          className={UI_CLASSES.primaryButton}
        >
          {isImporting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Mengimpor…</span>
            </>
          ) : (
            <span>Impor jadwal</span>
          )}
        </button>
      </div>

      {importStats && (
        <div
          className={`p-4 rounded-lg border text-sm space-y-2 ${
            importStats.isError
              ? "border-rose-200 bg-rose-50 text-rose-900"
              : "border-emerald-200 bg-emerald-50 text-emerald-900"
          }`}
        >
          <div className="flex items-start gap-2">
            {importStats.isError ? (
              <AlertCircle className="w-4 h-4 mt-0.5 text-rose-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" />
            )}
            <p className="font-medium">{importStats.message}</p>
          </div>

          {!importStats.isError && (
            <p className="text-xs pl-6">
              Ditambahkan <strong>{importStats.added ?? 0}</strong> · Dilewati (sudah ada){" "}
              <strong>{importStats.skipped ?? 0}</strong>
            </p>
          )}

          {importStats.errors && importStats.errors.length > 0 && (
            <div className="pl-6 text-xs space-y-1">
              <p className="font-medium text-rose-800">
                Baris bermasalah ({importStats.errors.length})
              </p>
              <ul className="max-h-32 overflow-y-auto space-y-0.5 text-rose-700 list-disc pl-4">
                {importStats.errors.map((err, eIdx) => (
                  <li key={eIdx}>{err}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </form>
  );
}

