// Archivo: components/empty-state.tsx
// Estado vacío del sistema: el emoji flota dentro de un orbe con halo ámbar,
// un anillo discontinuo que gira despacio y dos chispas en órbita; debajo,
// título opcional, mensaje y CTA, que entran escalonados. Marco con borde
// punteado y un brillo radial muy suave. Sin movimiento con reduced motion
// o intensidad "zero" (ver .empty-* en globals.css).
import type { ReactNode } from "react";

export function EmptyState({
  emoji,
  title,
  children,
  cta,
  compact = false,
  className = "",
}: {
  emoji: string;
  /** Titular corto opcional (ya traducido). */
  title?: ReactNode;
  /** Mensaje principal (ya traducido). */
  children: ReactNode;
  /** CTA opcional, normalmente un <Link>. */
  cta?: ReactNode;
  /** Versión reducida para secciones dentro de una página (menos aire, orbe más pequeño). */
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`empty-state relative overflow-hidden rounded-card border border-dashed border-zinc-800 text-center ${
        compact ? "px-5 py-8 text-sm" : "px-6 py-12"
      } ${className}`}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-radial from-amber-400/[0.07] via-transparent to-transparent" />

      <div aria-hidden className={`relative mx-auto grid place-items-center ${compact ? "h-20 w-20" : "h-28 w-28"}`}>
        <span className="empty-glow absolute inset-3 rounded-full bg-amber-400/20 blur-xl" />
        <span className="empty-ring absolute inset-0 rounded-full border border-dashed border-amber-400/30" />
        <span className="empty-orbit absolute inset-0">
          <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-300 shadow-[0_0_10px_2px_rgb(251_191_36/0.6)]" />
          <span className="absolute bottom-2 right-1 h-1.5 w-1.5 rounded-full bg-orange-400/80 shadow-[0_0_8px_1px_rgb(249_115_22/0.6)]" />
        </span>
        <span className={`relative grid place-items-center rounded-full ${compact ? "h-14 w-14" : "h-20 w-20"} border border-zinc-700/70 bg-gradient-to-br from-zinc-800 to-zinc-900 shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_12px_30px_-10px_rgb(0_0_0/0.8)]`}>
          <span className={`empty-float ${compact ? "text-2xl" : "text-4xl"}`}>{emoji}</span>
        </span>
      </div>

      {title && (
        <p className="empty-step font-display relative mt-6 text-2xl uppercase leading-none tracking-tight text-white" style={{ animationDelay: "80ms" }}>
          {title}
        </p>
      )}
      <div
        className={`empty-step relative mx-auto max-w-md text-zinc-400 ${title ? "mt-2" : compact ? "mt-4" : "mt-6"}`}
        style={{ animationDelay: "140ms" }}
      >
        {children}
      </div>
      {cta && (
        <div className="empty-step relative mt-6" style={{ animationDelay: "220ms" }}>
          {cta}
        </div>
      )}
    </div>
  );
}
