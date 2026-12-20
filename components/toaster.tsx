"use client";
// Archivo: components/toaster.tsx
// Pinta los avisos de lib/toast.ts: pila arriba al centro, bajo el header
// (así no choca con la barra de pestañas ni con la burbuja del chat).
// Cristal oscuro con icono, barra de tiempo restante que se pausa al pasar
// el ratón o enfocar, cierre con ✕ o deslizando hacia un lado, y salida
// animada. Los errores se anuncian con role="alert"; el resto, "status".
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { dismissToast, getToasts, subscribeToasts, type ToastItem, type ToastType } from "@/lib/toast";

const EMPTY: ToastItem[] = [];

export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, () => EMPTY);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(5.5rem+env(safe-area-inset-top))] z-[1070] flex flex-col items-center gap-2 px-3"
    >
      {toasts.map((t) => (
        <ToastCard key={t.id} toast={t} />
      ))}
    </div>
  );
}

const THEME: Record<ToastType, { icon: string; ring: string; iconBg: string; bar: string }> = {
  success: {
    icon: "✓",
    ring: "border-emerald-400/30",
    iconBg: "bg-gradient-to-br from-emerald-300 to-emerald-500 text-zinc-950 shadow-[0_4px_14px_-4px_rgb(52_211_153/0.7)]",
    bar: "from-emerald-300 to-emerald-500",
  },
  error: {
    icon: "!",
    ring: "border-red-400/35",
    iconBg: "bg-gradient-to-br from-red-400 to-rose-600 text-white shadow-[0_4px_14px_-4px_rgb(244_63_94/0.7)]",
    bar: "from-red-400 to-rose-600",
  },
  info: {
    icon: "i",
    ring: "border-amber-400/30",
    iconBg: "bg-gradient-to-br from-amber-300 to-orange-500 text-zinc-950 shadow-[0_4px_14px_-4px_rgb(249_115_22/0.7)]",
    bar: "from-amber-300 to-orange-500",
  },
};

const EXIT_MS = 260;

function ToastCard({ toast }: { toast: ToastItem }) {
  const t = useTranslations("Toast");
  const theme = THEME[toast.type];
  const [leaving, setLeaving] = useState(false);
  const [paused, setPaused] = useState(false);
  const [dragX, setDragX] = useState(0);
  const remaining = useRef(toast.duration);
  const startedAt = useRef(0);
  const dragStart = useRef<number | null>(null);

  const close = useCallback(() => {
    setLeaving(true);
    setTimeout(() => dismissToast(toast.id), EXIT_MS);
  }, [toast.id]);

  // Cuenta atrás que se pausa (y conserva lo que quedaba) con hover/foco.
  useEffect(() => {
    if (!toast.duration || paused || leaving) return;
    startedAt.current = Date.now();
    const timer = setTimeout(close, remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - startedAt.current;
    };
  }, [toast.duration, paused, leaving, close]);

  function onPointerDown(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest("button")) return;
    dragStart.current = e.clientX;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent) {
    if (dragStart.current == null) return;
    setDragX(e.clientX - dragStart.current);
  }
  function onPointerUp() {
    if (dragStart.current == null) return;
    dragStart.current = null;
    if (Math.abs(dragX) > 80) close();
    else setDragX(0);
  }

  return (
    <div
      role={toast.type === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={
        dragX
          ? { transform: `translateX(${dragX}px)`, opacity: Math.max(0.2, 1 - Math.abs(dragX) / 200), transition: "none" }
          : undefined
      }
      className={`toast-card pointer-events-auto relative w-full max-w-sm touch-pan-y select-none overflow-hidden rounded-2xl border ${theme.ring} ${
        leaving ? "toast-leave" : "toast-enter"
      }`}
    >
      <div className="flex items-start gap-3 px-4 py-3.5">
        <span
          aria-hidden
          className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold ${theme.iconBg}`}
        >
          {theme.icon}
        </span>
        <p className="min-w-0 flex-1 pt-1 text-sm font-medium leading-snug text-zinc-100">{toast.message}</p>
        <button
          type="button"
          onClick={close}
          aria-label={t("close")}
          data-no-press
          className="-mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-zinc-500 transition hover:bg-white/10 hover:text-white"
        >
          ✕
        </button>
      </div>
      {toast.duration > 0 && (
        <span
          aria-hidden
          className={`toast-progress absolute inset-x-0 bottom-0 h-[3px] origin-left bg-gradient-to-r ${theme.bar}`}
          style={{ animationDuration: `${toast.duration}ms`, animationPlayState: paused || leaving ? "paused" : "running" }}
        />
      )}
    </div>
  );
}
