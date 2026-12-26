import React from "react";
import Sheet from "../../ui/Sheet";
import type { HolidayEvent } from "../types";
import { UI_CLASSES } from "../constants";

interface ModalKonfirmasiHapusProps {
  isOpen: boolean;
  item: HolidayEvent | null;
  onClose: () => void;
  onConfirm: () => void;
}

export default function ModalKonfirmasiHapus({
  isOpen,
  item,
  onClose,
  onConfirm,
}: ModalKonfirmasiHapusProps): React.JSX.Element | null {
  if (!item) return null;

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="delete-holiday-title"
      size="sm"
    >
      <div className="p-6 space-y-5">
        <div>
          <h3
            id="delete-holiday-title"
            className="text-base font-semibold text-slate-900"
          >
            Hapus agenda libur?
          </h3>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
            <strong className="font-medium text-slate-900">
              {item.nama}
            </strong>{" "}
            akan dihapus dari kalender sekolah.
          </p>
        </div>
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className={UI_CLASSES.ghostButton}
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-2xs transition-colors cursor-pointer"
          >
            Hapus
          </button>
        </div>
      </div>
    </Sheet>
  );
}

