// Archivo: components/activity-visuals.tsx
// Piezas visuales compartidas por las tarjetas de actividad (historial
// propio y feed social): intensidad según la velocidad media, rejilla de
// métricas, chip de tipo de patín y distancia en grande.
import { formatDuration, formatPace, type ActivitySkateType } from "@/lib/activities";

export type Intensity = "chill" | "steady" | "fast" | "blazing";

/** Velocidad media en km/h a partir de distancia y duración (null si no hay datos). */
export function averageSpeedKmh(distanceKm: number | null, durationSeconds: number | null): number | null {
  if (distanceKm == null || !durationSeconds || durationSeconds <= 0) return null;
  const speed = distanceKm / (durationSeconds / 3600);
  return Number.isFinite(speed) ? speed : null;
}

/** Umbrales pensados para patinaje urbano: paseo < 9, ritmo < 14, rápido < 19. */
export function intensityFor(speedKmh: number | null): Intensity | null {
  if (speedKmh == null) return null;
  if (speedKmh < 9) return "chill";
  if (speedKmh < 14) return "steady";
  if (speedKmh < 19) return "fast";
  return "blazing";
}

export const INTENSITY_THEME: Record<
  Intensity,
  { level: number; chip: string; bar: string; glow: string; text: string }
> = {
  chill: {
    level: 1,
    chip: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
    bar: "from-emerald-300 to-emerald-500",
    glow: "bg-emerald-400/20",
    text: "text-emerald-300",
  },
  steady: {
    level: 2,
    chip: "border-amber-400/30 bg-amber-400/10 text-amber-300",
    bar: "from-amber-300 to-amber-500",
    glow: "bg-amber-400/20",
    text: "text-amber-300",
  },
  fast: {
    level: 3,
    chip: "border-orange-400/30 bg-orange-400/10 text-orange-300",
    bar: "from-amber-300 via-orange-400 to-orange-600",
    glow: "bg-orange-500/25",
    text: "text-orange-300",
  },
  blazing: {
    level: 4,
    chip: "border-rose-400/30 bg-rose-400/10 text-rose-300",
    bar: "from-amber-300 via-orange-500 to-rose-500",
    glow: "bg-rose-500/25",
    text: "text-rose-300",
  },
};

/** Chip de intensidad con barras de energía (1–4). */
export function IntensityChip({ intensity, label }: { intensity: Intensity; label: string }) {
  const theme = INTENSITY_THEME[intensity];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${theme.chip}`}>
      <span className="flex items-end gap-0.5" aria-hidden>
        {[1, 2, 3, 4].map((n) => (
          <span
            key={n}
            className={`w-[3px] rounded-full ${n <= theme.level ? "bg-current" : "bg-zinc-600/70"}`}
            style={{ height: `${3 + n * 2}px` }}
          />
        ))}
      </span>
      {label}
    </span>
  );
}

const SKATE_TONES: Record<ActivitySkateType, string> = {
  inline: "border-sky-400/30 bg-sky-400/10 text-sky-300",
  quad: "border-fuchsia-400/30 bg-fuchsia-400/10 text-fuchsia-300",
};

export function SkateTypeChip({ type, label }: { type: ActivitySkateType; label: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        SKATE_TONES[type] ?? "border-zinc-700 bg-zinc-800 text-zinc-300"
      }`}
    >
      <span aria-hidden>🛼</span>
      {label}
    </span>
  );
}

/** Distancia como número protagonista: "12.48" grande + "km" pequeño. */
export function DistanceHero({ km, size = "md" }: { km: number | null; size?: "md" | "lg" }) {
  const big = size === "lg";
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span
        className={`font-display leading-none tracking-tight tabular-nums ${
          big ? "text-gradient-brand text-6xl sm:text-7xl" : "text-white text-5xl"
        }`}
      >
        {km != null ? km.toFixed(2) : "—"}
      </span>
      <span className={`font-semibold uppercase tracking-wider text-zinc-400 ${big ? "text-base" : "text-sm"}`}>km</span>
    </span>
  );
}

/** Rejilla de 3 métricas: ritmo, duración y velocidad media. */
export function ActivityStatGrid({
  pace,
  durationSeconds,
  speedKmh,
  labels,
  accentClass = "text-white",
}: {
  pace: number | null;
  durationSeconds: number | null;
  speedKmh: number | null;
  labels: { pace: string; duration: string; speed: string };
  accentClass?: string;
}) {
  const stats = [
    { label: labels.pace, value: formatPace(pace).replace(" /km", ""), unit: "/km" },
    { label: labels.duration, value: formatDuration(durationSeconds), unit: "" },
    { label: labels.speed, value: speedKmh != null ? speedKmh.toFixed(1) : "—", unit: "km/h" },
  ];
  return (
    <dl className="grid grid-cols-3 divide-x divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-950/40">
      {stats.map((s, i) => (
        <div key={s.label} className="min-w-0 px-3 py-2.5 text-center">
          <dt className="truncate text-[10px] font-semibold uppercase tracking-wider text-zinc-500">{s.label}</dt>
          <dd className={`mt-0.5 truncate text-base font-bold tabular-nums ${i === 2 ? accentClass : "text-white"}`}>
            {s.value}
            {s.value !== "—" && s.unit && <span className="ml-0.5 text-[11px] font-medium text-zinc-500">{s.unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function VisibilityIcon({ visibility }: { visibility: "public" | "private" }) {
  return visibility === "public" ? (
    <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="8" cy="8" r="6.25" />
      <path d="M1.75 8h12.5M8 1.75c1.9 2 2.75 4 2.75 6.25S9.9 12.25 8 14.25C6.1 12.25 5.25 10.25 5.25 8S6.1 3.75 8 1.75Z" />
    </svg>
  ) : (
    <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="3" y="7" width="10" height="7" rx="1.75" />
      <path d="M5.25 7V5.25a2.75 2.75 0 0 1 5.5 0V7" />
    </svg>
  );
}

/** Líneas de velocidad decorativas que se desplazan al pasar el ratón. */
export function SpeedLines({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 160 80"
      className={`pointer-events-none absolute right-0 top-1/2 h-24 w-48 -translate-y-1/2 text-white/[0.05] transition duration-700 ease-out-expo group-hover/activity:-translate-x-4 group-hover/activity:text-amber-300/10 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
    >
      <path d="M20 14h120" strokeWidth="5" />
      <path d="M50 30h100" strokeWidth="7" />
      <path d="M8 46h132" strokeWidth="9" />
      <path d="M60 62h86" strokeWidth="5" />
    </svg>
  );
}
