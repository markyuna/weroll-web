// Archivo: components/activity-card.tsx
// Tarjeta de actividad para el historial (/actividades). `featured` agranda
// la más reciente. La distancia es el número protagonista; la intensidad
// (según la velocidad media) da el color de acento y la barra de energía.
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { ActivityListItem } from "@/lib/activities";
import {
  ActivityStatGrid,
  averageSpeedKmh,
  DistanceHero,
  INTENSITY_THEME,
  IntensityChip,
  intensityFor,
  SkateTypeChip,
  SpeedLines,
  VisibilityIcon,
} from "./activity-visuals";

const DATE_LOCALES: Record<string, string> = { es: "es-ES", en: "en-US", fr: "fr-FR" };

function formatActivityDate(iso: string, locale: string): string {
  const formatted = new Intl.DateTimeFormat(DATE_LOCALES[locale] ?? locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export async function ActivityCard({
  activity,
  featured = false,
}: {
  activity: ActivityListItem;
  featured?: boolean;
}) {
  const locale = await getLocale();
  const t = await getTranslations("Actividades");
  const tSkateType = await getTranslations("SkateType");

  const speed = averageSpeedKmh(activity.distance_km, activity.duration_seconds);
  const intensity = intensityFor(speed);
  const theme = intensity ? INTENSITY_THEME[intensity] : null;
  const energy = speed != null ? Math.min(speed / 25, 1) : 0;

  return (
    <Link
      href={`/actividades/${activity.id}`}
      className={`group/activity relative block overflow-hidden rounded-card border bg-zinc-900/60 outline-none transition duration-300 ease-out-expo hover:-translate-y-1 hover:bg-zinc-900 hover:shadow-glow-soft focus-visible:ring-2 focus-visible:ring-amber-400/50 ${
        featured
          ? "border-amber-400/40 p-6 shadow-[0_0_0_1px_rgb(251_191_36/0.08),0_20px_50px_-24px_rgb(249_115_22/0.45)] hover:border-amber-400/70"
          : "border-zinc-800 p-5 hover:border-amber-400/50"
      }`}
    >
      {/* Halo del color de la intensidad. */}
      <div
        aria-hidden
        className={`pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full blur-3xl transition-opacity duration-500 ${
          theme?.glow ?? "bg-amber-400/10"
        } ${featured ? "opacity-100" : "opacity-50 group-hover/activity:opacity-100"}`}
      />
      <SpeedLines />

      <div className="relative">
        {/* Cabecera: fecha · tipo de patín y visibilidad */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {featured && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-brand px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-zinc-950 shadow-glow">
                <span className="relative flex h-1.5 w-1.5" aria-hidden>
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-zinc-950/60" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-zinc-950" />
                </span>
                {t("featuredLabel")}
              </span>
            )}
            <span className="text-sm text-zinc-400">{formatActivityDate(activity.started_at, locale)}</span>
          </div>
          <div className="flex items-center gap-2">
            <SkateTypeChip type={activity.skate_type} label={tSkateType(activity.skate_type)} />
            <span
              title={activity.visibility === "public" ? t("publicLabel") : t("privateLabel")}
              className={`inline-flex h-6 w-6 items-center justify-center rounded-full border ${
                activity.visibility === "public"
                  ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                  : "border-zinc-700 bg-zinc-800/60 text-zinc-400"
              }`}
            >
              <VisibilityIcon visibility={activity.visibility} />
              <span className="sr-only">{activity.visibility === "public" ? t("publicLabel") : t("privateLabel")}</span>
            </span>
          </div>
        </div>

        {/* Distancia + intensidad */}
        <div className={`flex flex-wrap items-end justify-between gap-3 ${featured ? "mt-5" : "mt-4"}`}>
          <DistanceHero km={activity.distance_km} size={featured ? "lg" : "md"} />
          {intensity && <IntensityChip intensity={intensity} label={t(`intensity.${intensity}`)} />}
        </div>

        {/* Barra de energía: velocidad media sobre 25 km/h. */}
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-zinc-800" aria-hidden>
          <div
            className={`h-full rounded-full bg-gradient-to-r ${theme?.bar ?? "from-zinc-600 to-zinc-500"} transition-[width] duration-700 ease-out-expo`}
            style={{ width: `${Math.max(energy * 100, 4)}%` }}
          />
        </div>

        <div className="mt-4">
          <ActivityStatGrid
            pace={activity.avg_pace_min_km}
            durationSeconds={activity.duration_seconds}
            speedKmh={speed}
            labels={{ pace: t("statPace"), duration: t("statDuration"), speed: t("statSpeed") }}
            accentClass={theme?.text ?? "text-white"}
          />
        </div>
      </div>
    </Link>
  );
}
