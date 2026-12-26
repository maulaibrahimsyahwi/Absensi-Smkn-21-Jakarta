import React from "react";
import { Loader2 } from "lucide-react";

const VARIANT = {
  primary:
    "bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] text-white shadow-[0_6px_16px_rgba(37,99,235,0.24)] hover:from-[#1D4ED8] hover:to-[#1E40AF] focus-visible:ring-2 focus-visible:ring-blue-500/30",
  secondary:
    "bg-[#EEF5FF] text-[#2563EB] hover:bg-[#DCEAFE] focus-visible:ring-2 focus-visible:ring-blue-500/25",
  success:
    "bg-[#10B981] text-white shadow-[0_6px_14px_rgba(16,185,129,0.22)] hover:bg-[#059669] focus-visible:ring-2 focus-visible:ring-emerald-500/30",
  danger:
    "bg-[#F43F5E] text-white shadow-[0_6px_14px_rgba(244,63,94,0.22)] hover:bg-[#E11D48] focus-visible:ring-2 focus-visible:ring-rose-500/30",
  dangerSoft:
    "bg-[#FFEFF2] text-[#E11D48] hover:bg-[#FFE4E8] focus-visible:ring-2 focus-visible:ring-rose-500/20",
  outline:
    "border border-slate-200/90 bg-white text-[#172554] shadow-[0_2px_8px_rgba(37,99,235,0.05)] hover:bg-[#F3F7FF] hover:border-blue-200 focus-visible:ring-2 focus-visible:ring-blue-500/20",
  ghost:
    "bg-transparent text-slate-600 hover:bg-[#EEF5FF] hover:text-[#172554] focus-visible:ring-2 focus-visible:ring-blue-500/20",
  soft: "bg-[#F3F7FF] text-[#172554] hover:bg-[#EAF2FF] focus-visible:ring-2 focus-visible:ring-blue-500/20",
} as const;

const SIZE = {
  md: "min-h-10 px-4 text-sm",
  sm: "min-h-9 px-3 text-xs",
} as const;

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANT;
  size?: keyof typeof SIZE;
  loading?: boolean;
  icon?: React.ReactNode;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "soft",
    size = "md",
    loading = false,
    icon,
    disabled,
    className = "",
    children,
    type = "button",
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`press inline-flex items-center justify-center gap-1.5 rounded-full font-bold transition-all disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${VARIANT[variant]} ${SIZE[size]} ${className}`}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : icon}
      {children}
    </button>
  );
});

export default Button;
