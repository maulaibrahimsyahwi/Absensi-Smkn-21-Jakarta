import React, { useState, useEffect } from "react";
import { Monitor, Clock, Check, ChevronDown, ChevronUp } from "lucide-react";
import {
  IDLE_TIMEOUT_OPTIONS,
  IdleTimeoutOption,
  getStoredIdleTimeout,
  setStoredIdleTimeout,
  IDLE_TIMEOUT_CHANGE_EVENT,
} from "../../utils/idleTimeout";

export interface TabIdleLockProps {
  defaultOpen?: boolean;
}

export default function TabIdleLock({
  defaultOpen = false,
}: TabIdleLockProps = {}): React.JSX.Element {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [selectedMinutes, setSelectedMinutes] = useState<IdleTimeoutOption>(
    () => getStoredIdleTimeout(),
  );
  const [showSavedToast, setShowSavedToast] = useState(false);

  useEffect(() => {
    const handleSync = (e: Event) => {
      const custom = e as CustomEvent<IdleTimeoutOption>;
      if (custom.detail !== undefined) {
        setSelectedMinutes(custom.detail);
      } else {
        setSelectedMinutes(getStoredIdleTimeout());
      }
    };
    window.addEventListener(IDLE_TIMEOUT_CHANGE_EVENT, handleSync);
    return () => {
      window.removeEventListener(IDLE_TIMEOUT_CHANGE_EVENT, handleSync);
    };
  }, []);

  const handleSelect = (val: IdleTimeoutOption) => {
    setSelectedMinutes(val);
    setStoredIdleTimeout(val);
    setShowSavedToast(true);
    const timer = setTimeout(() => {
      setShowSavedToast(false);
    }, 2400);
    return () => clearTimeout(timer);
  };

  const isEnabled = selectedMinutes > 0;

  return (
    <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white space-y-4">
      {/* Header Pengaturan Idle Lock dengan Tombol Toggle Buka/Tutup */}
      <div
        className={`flex items-center justify-between gap-3 ${
          isOpen ? "pb-2.5 border-b border-slate-100" : ""
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${
              isEnabled
                ? "bg-blue-50 text-blue-600"
                : "bg-slate-100 text-slate-500"
            }`}
          >
            {isEnabled ? (
              <Clock className="w-5 h-5" />
            ) : (
              <Monitor className="w-5 h-5" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h5 className="font-bold text-slate-800 text-xs sm:text-sm">
                Kunci Layar Otomatis
              </h5>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  isEnabled
                    ? "bg-blue-100 text-blue-700"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {isEnabled ? `${selectedMinutes} Menit` : "Nonaktif"}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
              Kunci layar secara otomatis jika perangkat tidak disentuh atau
              tidak ada aktivitas mouse &amp; keyboard
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 flex-shrink-0 ${
            isOpen
              ? "bg-slate-100 text-slate-700 hover:bg-slate-200"
              : "bg-blue-50 text-blue-600 hover:bg-blue-100"
          }`}
          aria-label={
            isOpen ? "Tutup pengaturan kunci layar" : "Buka pengaturan kunci layar"
          }
        >
          <span>
            {isOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </span>
        </button>
      </div>

      {/* Konten Pilihan Durasi (Tampil saat Buka/Open) */}
      {isOpen && (
        <div className="pt-1 space-y-4 animate-in fade-in duration-150">
          {/* Pesan Notifikasi Sukses Simpan Singkat */}
          {showSavedToast && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-800 animate-in fade-in slide-in-from-top-1 duration-200"
            >
              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                {selectedMinutes === 0
                  ? "Kunci layar otomatis telah dinonaktifkan."
                  : `Layar akan terkunci setelah ${selectedMinutes} menit tanpa aktivitas.`}
              </span>
            </div>
          )}

          {/* Grid Pilihan Durasi */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Pilih Waktu Tenggang
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {IDLE_TIMEOUT_OPTIONS.map((opt) => {
                const active = selectedMinutes === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelect(opt.value)}
                    className={`press relative flex items-center justify-between p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? "border-blue-600 bg-blue-50/70 text-blue-950 shadow-xs ring-1 ring-blue-600"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:border-slate-300"
                    }`}
                  >
                    <span className="font-bold text-xs sm:text-sm">
                      {opt.label}
                    </span>
                    {active && (
                      <Check className="w-4 h-4 text-blue-600 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
