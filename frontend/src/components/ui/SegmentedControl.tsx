import React from "react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

interface SegmentedControlProps<T extends string> {
  value: T;
  onChange: (v: T) => void;
  options: SegmentedOption<T>[];
  ariaLabel?: string;
  className?: string;
}

export default function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel = "Pilihan",
  className = "",
}: SegmentedControlProps<T>) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`relative grid w-full max-w-full min-w-0 rounded-full bg-[#EAF2FF]/80 p-1 select-none ${className}`}
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
      }}
    >
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 rounded-full bg-white shadow-[0_3px_10px_rgba(37,99,235,0.12)] transition-transform duration-300 ease-out-expo pointer-events-none"
        style={{
          width: `calc((100% - 0.5rem) / ${options.length})`,
          transform: `translateX(${index * 100}%)`,
        }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={`relative z-10 flex min-h-9 min-w-0 overflow-hidden items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-1.5 text-[11px] sm:text-xs leading-tight font-bold transition-colors cursor-pointer ${
            o.value === value ? "text-[#2563EB]" : "text-[#172554]/65 hover:text-[#172554]"
          }`}
        >
          <span className="min-w-0 truncate">{o.label}</span>
          {typeof o.count === "number" && (
            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] leading-none tabular-nums font-extrabold ${
                o.value === value
                  ? "bg-[#EEF5FF] text-[#2563EB]"
                  : "bg-white/75 text-[#172554]/70"
              }`}
            >
              {o.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
