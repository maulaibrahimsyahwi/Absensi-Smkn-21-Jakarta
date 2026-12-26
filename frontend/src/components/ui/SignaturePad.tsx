import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Check, RotateCcw } from "lucide-react";

/* ══ Signature pad ════════════════════════════════════════
   Sign on the line. The ink thins as the pen moves faster and
   pools as it slows, the way a real nib does.

   ── AUTO-FOLD ("YANG NUNGGU BEBERAPA DETIK") ─────────────
   Pause after the last stroke and the pad smoothly folds itself
   into a pill that says "Tertanda" — confirming the signature is
   recognized. Tap the pill anytime to sign again.

   ── REWIND CLEAR ANIMATION ──────────────────────────────
   Clear does not abruptly wipe. The ink un-draws backwards,
   last point first, all the way back to the first touch.

   ── RESPONSIVE & CRISP VECTOR SVG ───────────────────────
   Dynamically adapts to any container width & height on HP,
   tablet, or laptop. 1 SVG unit = 1 device pixel, so strokes
   follow your stylus or finger with zero lag and zero distortion.
   ──────────────────────────────────────────────────────── */

const PILL_W = 128;
const PILL_H = 42;

type Pt = { x: number; y: number; w: number };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (k: number) =>
  k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;

/* one stroke as short quadratic pieces through the midpoints,
   each as wide as the pen was there */
function pieces(s: Pt[], upto: number, key: string) {
  const out: React.ReactNode[] = [];
  const n = Math.min(s.length, upto);
  if (n <= 0) return out;
  if (n === 1 || s.length === 1) {
    out.push(
      <circle
        key={key}
        cx={s[0].x}
        cy={s[0].y}
        r={s[0].w / 2}
        fill="currentColor"
      />,
    );
    return out;
  }
  for (let i = 1; i < n; i++) {
    const a = s[i - 1];
    const b = s[i];
    const start =
      i === 1 ? a : { x: (s[i - 2].x + a.x) / 2, y: (s[i - 2].y + a.y) / 2 };
    const end =
      i === s.length - 1 ? b : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    out.push(
      <path
        key={`${key}-${i}`}
        d={`M${start.x.toFixed(1)} ${start.y.toFixed(1)}Q${a.x.toFixed(1)} ${a.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`}
        strokeWidth={((a.w + b.w) / 2).toFixed(2)}
      />,
    );
  }
  return out;
}

export interface SignaturePadHandle {
  clear(): void;
  undo(): void;
  toDataURL(): string | null;
}

export interface SignaturePadProps {
  /* how heavy the pen is, 0..100 */
  pen?: number;
  /* how much the hand's wobble is taken out, 0..100 */
  smooth?: number;
  ink?: "Black" | "Blue" | string;
  /* how fast Clear un-draws, 0..100 */
  rewind?: number;
  corner?: number;
  autoFold?: boolean;
  autoFoldDelay?: number;
  /* whether to show the Ulangi button in the top-right corner (default: true) */
  showClear?: boolean;
  clearLabel?: string;
  placeholder?: string;
  onChange?: (valid: boolean) => void;
  className?: string;
}

export const SignaturePad = forwardRef<SignaturePadHandle, SignaturePadProps>(
  function SignaturePad(
    {
      pen = 50,
      smooth = 50,
      ink = "Black",
      rewind = 50,
      corner = 16,
      autoFold = true,
      autoFoldDelay = 1500,
      showClear = true,
      clearLabel = "Hapus",
      placeholder = "Tanda tangani di atas garis ini",
      onChange,
      className = "",
    },
    ref,
  ) {
    const frameRef = useRef<HTMLDivElement>(null);
    const pad = useRef<HTMLDivElement>(null);
    const strokes = useRef<Pt[][]>([]);
    const [, setV] = useState(0);
    const redraw = () => setV((v) => v + 1);
    const [cut, setCut] = useState<number | null>(null);
    const [signed, setSigned] = useState(false);
    const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

    const down = useRef(false);
    const last = useRef({ x: 0, y: 0, t: 0, w: 0 });
    const later = useRef(0);
    const raf = useRef(0);
    const knobs = useRef({ pen, smooth, rewind });
    knobs.current = { pen, smooth, rewind };

    const notify = useRef(onChange);
    notify.current = onChange;

    // Observe actual container dimensions dynamically for responsive layout across devices
    useEffect(() => {
      const el = frameRef.current;
      if (!el) return;

      const updateSize = () => {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setDimensions({
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          });
        }
      };

      updateSize();

      if (typeof ResizeObserver !== "undefined") {
        const ro = new ResizeObserver((entries) => {
          for (const entry of entries) {
            const { width, height } = entry.contentRect;
            if (width > 0 && height > 0) {
              setDimensions({
                width: Math.round(width),
                height: Math.round(height),
              });
            }
          }
        });
        ro.observe(el);
        return () => {
          ro.disconnect();
          clearTimeout(later.current);
          cancelAnimationFrame(raf.current);
        };
      } else {
        window.addEventListener("resize", updateSize);
        return () => {
          window.removeEventListener("resize", updateSize);
          clearTimeout(later.current);
          cancelAnimationFrame(raf.current);
        };
      }
    }, []);

    const calcLength = useCallback(() => {
      return strokes.current.reduce(
        (sum, s) =>
          sum +
          s
            .slice(1)
            .reduce((a, p, i) => a + Math.hypot(p.x - s[i].x, p.y - s[i].y), 0),
        0,
      );
    }, []);

    const checkValidity = useCallback(() => {
      const len = calcLength();
      notify.current?.(len >= 30 || strokes.current.length >= 2);
    }, [calcLength]);

    /* the pen's two widths, variable nib */
    const widths = () => {
      const p = clamp(knobs.current.pen, 0, 100) / 100;
      return { thin: 0.9 + p * 2.2, thick: 2.4 + p * 5.2 };
    };

    /* pointer position in 1:1 pixel coordinates */
    const local = (e: React.PointerEvent) => {
      const r = pad.current!.getBoundingClientRect();
      return {
        x: clamp(e.clientX - r.left, 0, r.width),
        y: clamp(e.clientY - r.top, 0, r.height),
      };
    };

    const rewinding = cut !== null;
    const total = strokes.current.reduce((n, s) => n + s.length, 0);
    const inked = total > 0;

    const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (rewinding || signed) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* a scripted pointer */
      }
      down.current = true;
      clearTimeout(later.current);
      setSigned(false);
      const p = local(e);
      const { thin, thick } = widths();
      const w = (thin + thick) / 2;
      last.current = { ...p, t: performance.now(), w };
      strokes.current.push([{ ...p, w }]);
      redraw();
      checkValidity();
    };

    const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!down.current) return;
      const raw = local(e);
      const l = last.current;
      /* smoothing: the pen follows the hand on a slight lag */
      const k = 1 - (clamp(knobs.current.smooth, 0, 100) / 100) * 0.75;
      const x = l.x + (raw.x - l.x) * k;
      const y = l.y + (raw.y - l.y) * k;
      const d = Math.hypot(x - l.x, y - l.y);
      if (d < 0.8) return;
      const t = performance.now();
      const v = d / Math.max(1, t - l.t);
      const { thin, thick } = widths();
      /* fast is thin, slow pools */
      const target = thick - (thick - thin) * clamp(v / 1.6, 0, 1);
      const w = l.w + (target - l.w) * 0.35;
      last.current = { x, y, t, w };
      strokes.current[strokes.current.length - 1].push({ x, y, w });
      redraw();
      checkValidity();
    };

    const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* never captured */
      }
      if (!down.current) return;
      down.current = false;
      clearTimeout(later.current);
      checkValidity();

      if (autoFold) {
        /* a pause after the last stroke auto-folds into "Tertanda" */
        later.current = window.setTimeout(() => {
          if (!down.current && strokes.current.length > 0) {
            setSigned(true);
          }
        }, autoFoldDelay);
      }
    };

    /* Rewind un-draw animation on clear */
    const clear = useCallback(() => {
      if (!strokes.current.length || cut !== null) return;
      clearTimeout(later.current);
      setSigned(false);
      const n = strokes.current.reduce((acc, s) => acc + s.length, 0);
      const per = 2 + ((100 - clamp(knobs.current.rewind, 0, 100)) / 100) * 8;
      const dur = clamp(n * per, 350, 2200);
      const t0 = performance.now();
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / dur);
        setCut(Math.round(n * (1 - ease(k))));
        if (k < 1) {
          raf.current = requestAnimationFrame(step);
          return;
        }
        strokes.current = [];
        setCut(null);
        redraw();
        notify.current?.(false);
      };
      raf.current = requestAnimationFrame(step);
    }, [cut]);

    /* Unfold pill to sign again */
    const again = () => {
      strokes.current = [];
      setSigned(false);
      redraw();
      notify.current?.(false);
    };

    const undo = useCallback(() => {
      if (strokes.current.length === 0 || cut !== null) return;
      clearTimeout(later.current);
      strokes.current.pop();
      setSigned(false);
      redraw();
      checkValidity();
    }, [cut, checkValidity]);

    const toDataURL = useCallback((): string | null => {
      const allPts = strokes.current.flat();
      if (allPts.length === 0) return null;

      const padMargin = 16;
      const minX = Math.max(0, Math.min(...allPts.map((p) => p.x)) - padMargin);
      const maxX = Math.max(...allPts.map((p) => p.x)) + padMargin;
      const minY = Math.max(0, Math.min(...allPts.map((p) => p.y)) - padMargin);
      const maxY = Math.max(...allPts.map((p) => p.y)) + padMargin;
      const sw = Math.max(20, maxX - minX);
      const sh = Math.max(20, maxY - minY);

      const scale = 2;
      const out = document.createElement("canvas");
      out.width = Math.round(sw * scale);
      out.height = Math.round(sh * scale);
      const ctx = out.getContext("2d");
      if (!ctx) return null;

      ctx.scale(scale, scale);
      ctx.translate(-minX, -minY);
      ctx.strokeStyle = ink === "Blue" ? "#2446d8" : "#0f172a";
      ctx.fillStyle = ink === "Blue" ? "#2446d8" : "#0f172a";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      for (const s of strokes.current) {
        if (s.length === 0) continue;
        if (s.length === 1) {
          ctx.beginPath();
          ctx.arc(s[0].x, s[0].y, s[0].w / 2, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        for (let i = 1; i < s.length; i++) {
          const a = s[i - 1];
          const b = s[i];
          const start =
            i === 1
              ? a
              : { x: (s[i - 2].x + a.x) / 2, y: (s[i - 2].y + a.y) / 2 };
          const end =
            i === s.length - 1 ? b : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          ctx.beginPath();
          ctx.lineWidth = (a.w + b.w) / 2;
          ctx.moveTo(start.x, start.y);
          ctx.quadraticCurveTo(a.x, a.y, end.x, end.y);
          ctx.stroke();
        }
      }

      return out.toDataURL("image/png");
    }, [ink]);

    useImperativeHandle(
      ref,
      () => ({
        clear,
        undo,
        toDataURL,
      }),
      [clear, undo, toDataURL],
    );

    /* draw up to the cut, stroke by stroke */
    const ink$: React.ReactNode[] = [];
    let left = cut ?? Infinity;
    strokes.current.forEach((s, i) => {
      if (left <= 0) return;
      ink$.push(...pieces(s, left, String(i)));
      left -= s.length;
    });

    const currentWidth = dimensions.width || 360;
    const currentHeight = dimensions.height || 200;
    const r = clamp(corner, 0, 24);

    return (
      <div
        ref={frameRef}
        className={`sig-frame relative w-full overflow-hidden select-none ${className}`}
      >
        {/* Tombol Ulangi di pojok kanan atas kanvas */}
        {showClear && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={clear}
            className={`absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all duration-200 cursor-pointer shadow-2xs ${
              (inked || signed) && !rewinding
                ? "opacity-100 scale-100 pointer-events-auto bg-white/95 text-slate-700 hover:text-slate-900 hover:bg-slate-100 border-slate-300"
                : "opacity-0 scale-95 pointer-events-none bg-white text-slate-400 border-slate-200"
            }`}
            aria-label="Hapus tanda tangan"
            title="Hapus goresan tanda tangan"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{clearLabel}</span>
          </button>
        )}

        <div
          ref={pad}
          className="sig"
          data-ink={ink}
          data-inked={(inked && !rewinding && !signed) || undefined}
          data-signed={signed || undefined}
          style={
            {
              width: signed
                ? `${PILL_W}px`
                : dimensions.width
                  ? `${dimensions.width}px`
                  : "100%",
              height: signed
                ? `${PILL_H}px`
                : dimensions.height
                  ? `${dimensions.height}px`
                  : "100%",
              "--r": signed ? `${PILL_H / 2}px` : `${r}px`,
            } as React.CSSProperties
          }
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="sig-face">
            <span className="sig-line" aria-hidden="true" />
            <span className="sig-hint" aria-hidden="true">
              {placeholder}
            </span>
            <svg
              className="sig-ink"
              viewBox={`0 0 ${currentWidth} ${currentHeight}`}
              width="100%"
              height="100%"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              role="img"
              aria-label={
                inked ? "Tanda tangan digital" : "Area tanda tangan kosong"
              }
            >
              {ink$}
            </svg>
          </div>

          <span className="sig-said" aria-live="polite">
            {signed && (
              <div
                className="sig-pill select-none pointer-events-none cursor-default"
                aria-label="Tanda tangan tersimpan"
              >
                <span>Tersimpan</span>
              </div>
            )}
          </span>
        </div>
      </div>
    );
  },
);

export const Signature = SignaturePad;
export default SignaturePad;
