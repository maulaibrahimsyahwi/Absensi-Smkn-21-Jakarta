import React, { useId, useRef, useState } from "react";
import { ChevronDown, Download, FileSpreadsheet, FileText } from "lucide-react";
import Button from "./Button";
import Sheet, { SheetBody, SheetHeader } from "./Sheet";
import FloatingPanel from "./FloatingPanel";
import { useMediaQuery } from "../../hooks/useMediaQuery";

export const EXPORT_FORMATS = {
  pdf: {
    format: "pdf",
    label: "Dokumen PDF",
    ext: ".pdf",
    hint: "Siap cetak dengan KOP sekolah",
    icon: <FileText className="h-4 w-4" />,
    tone: "bg-rose-50 text-rose-600",
  },
  xlsx: {
    format: "xlsx",
    label: "Microsoft Excel",
    ext: ".xlsx",
    hint: "Spreadsheet modern",
    icon: <FileSpreadsheet className="h-4 w-4" />,
    tone: "bg-emerald-50 text-emerald-600",
  },
  xls: {
    format: "xls",
    label: "Excel 97-2003",
    ext: ".xls",
    hint: "Untuk aplikasi lama",
    icon: <FileSpreadsheet className="h-4 w-4" />,
    tone: "bg-slate-100 text-slate-600",
  },
  csv: {
    format: "csv",
    label: "File CSV",
    ext: ".csv",
    hint: "Untuk diolah di aplikasi lain",
    icon: <Download className="h-4 w-4" />,
    tone: "bg-blue-50 text-blue-600",
  },
} as const;

export interface ExportOption<F extends string> {
  format: F;
  label: string;
  ext: string;
  hint?: string;
  icon: React.ReactNode;
  tone: string;
}

interface ExportMenuProps<F extends string> {
  title: string;
  subtitle?: string;
  options: readonly ExportOption<F>[];
  onSelect: (format: F) => void;
  className?: string;
}

export default function ExportMenu<F extends string>({
  title,
  subtitle,
  options,
  onSelect,
  className = "",
}: ExportMenuProps<F>) {
  const isMobile = useMediaQuery("(max-width: 639px)");
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  const list = (
    <ul role="menu" className="space-y-1 p-1.5 list-none m-0">
      {options.map((o) => (
        <li key={o.format} role="none">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onSelect(o.format);
            }}
            className="press flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-slate-50 transition-colors cursor-pointer select-none"
          >
            <span
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${o.tone}`}
            >
              {o.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-900">
                {o.label}
              </span>
              {o.hint && (
                <span className="block text-xs text-slate-500">{o.hint}</span>
              )}
            </span>
            <span className="text-[11px] font-bold text-slate-400">
              {o.ext}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className={`relative min-w-0 ${className}`}>
      <Button
        ref={triggerRef}
        variant="outline"
        size="sm"
        className="w-full min-w-0 min-h-10 px-2.5 sm:px-3.5 text-xs sm:text-sm font-semibold"
        aria-haspopup="menu"
        aria-expanded={open}
        icon={<Download className="h-4 w-4 shrink-0" />}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="truncate">Unduh rekap</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 ${
            open ? "rotate-180 text-slate-700" : ""
          }`}
        />
      </Button>

      {isMobile ? (
        <Sheet
          isOpen={open}
          onClose={() => setOpen(false)}
          size="sm"
          labelledBy={titleId}
        >
          <SheetHeader
            id={titleId}
            title={title}
            subtitle={subtitle}
            onClose={() => setOpen(false)}
          />
          <SheetBody>{list}</SheetBody>
        </Sheet>
      ) : (
        <FloatingPanel
          anchorRef={triggerRef}
          open={open}
          onClose={() => setOpen(false)}
          align="right"
          width={288}
          maxHeight={420}
        >
          {subtitle && (
            <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
              <p className="text-xs font-bold text-slate-800">{title}</p>
              <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                {subtitle}
              </p>
            </div>
          )}
          {list}
        </FloatingPanel>
      )}
    </div>
  );
}
