// Archivo: components/activity-card.tsx
// Tarjeta de actividad para el historial (/actividades). `featured` agranda
// la más reciente, igual criterio visual que el resto del sistema de tarjetas.
import { getLocale, getTranslations } from "next-intl/server";
import { formatDistance, formatDuration, formatPace, type ActivityListItem } from "@/lib/activities";
import { Card } from "./card";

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

  return (
    <Card href={`/actividades/${activity.id}`} className={featured ? "p-6" : "p-5"}>
      <div className="flex items-start justify-between gap-4">
        <div>
          {featured && (
            <span className="inline-block text-xs font-medium text-amber-400 uppercase tracking-wide mb-1">
              {t("featuredLabel")}
            </span>
          )}
          <p className={featured ? "text-xl font-semibold text-white" : "text-base font-semibold text-white"}>
            {formatDistance(activity.distance_km)}
          </p>
          <p className="text-sm text-zinc-400 mt-1">{formatActivityDate(activity.started_at, locale)}</p>
        </div>
        <span className="shrink-0 rounded-full bg-zinc-800 text-zinc-300 px-2.5 py-1 text-xs font-medium">
          {tSkateType(activity.skate_type)}
        </span>
      </div>

      <div className="flex items-center gap-4 mt-4 text-sm text-zinc-400">
        <span>{formatPace(activity.avg_pace_min_km)}</span>
        <span>{formatDuration(activity.duration_seconds)}</span>
        {activity.visibility === "public" && (
          <span className="ml-auto text-xs text-emerald-400">{t("publicLabel")}</span>
        )}
      </div>
    </Card>
  );
}
