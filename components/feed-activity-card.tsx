// Archivo: components/feed-activity-card.tsx
// Tarjeta de una actividad pública en el feed social: quién patinó, cuándo,
// métricas, intensidad y kudos. Toda la tarjeta enlaza al detalle mediante un
// enlace "estirado" (la distancia); el autor y el botón de kudos quedan por
// encima con `relative z-10`, así nunca se anidan elementos interactivos.
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { FeedActivity, KudosSummary } from "@/lib/activity-feed";
import { formatRelativeTime } from "@/lib/relative-time";
import { Avatar } from "./avatar";
import { KudosButton } from "./kudos-button";
import {
  ActivityStatGrid,
  averageSpeedKmh,
  DistanceHero,
  INTENSITY_THEME,
  IntensityChip,
  intensityFor,
  SkateTypeChip,
  SpeedLines,
} from "./activity-visuals";

export async function FeedActivityCard({
  activity,
  kudos,
  viewerId,
}: {
  activity: FeedActivity;
  kudos: KudosSummary;
  viewerId: string | null;
}) {
  const locale = await getLocale();
  const t = await getTranslations("Actividades");
  const tSkateType = await getTranslations("SkateType");
  const username = activity.profile?.username ?? "";
  const name = activity.profile?.display_name || username;

  const speed = averageSpeedKmh(activity.distance_km, activity.duration_seconds);
  const intensity = intensityFor(speed);
  const theme = intensity ? INTENSITY_THEME[intensity] : null;

  return (
    <article
      data-press-root
      className="group/activity relative overflow-hidden rounded-card border border-zinc-800 bg-zinc-900/60 p-5 transition duration-300 ease-out-expo hover:-translate-y-1 hover:border-amber-400/50 hover:bg-zinc-900 hover:shadow-glow-soft focus-within:border-amber-400/50"
    >
      <div
        aria-hidden
        className={`pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full blur-3xl opacity-50 transition-opacity duration-500 group-hover/activity:opacity-100 ${
          theme?.glow ?? "bg-amber-400/10"
        }`}
      />
      <SpeedLines />

      <div className="relative">
        {/* Autor */}
        <div className="flex items-center gap-3">
          <Link href={`/u/${username}`} className="group/author relative z-10 flex min-w-0 flex-1 items-center gap-3">
            <span className="rounded-full bg-gradient-brand p-[2px] transition-transform duration-300 group-hover/author:scale-105">
              <Avatar
                username={username}
                avatarUrl={activity.profile?.avatar_url ?? null}
                size={40}
                className="ring-2 ring-zinc-900"
              />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-semibold text-white transition group-hover/author:text-amber-300">
                {name}
              </span>
              <span className="block text-xs text-zinc-500">{formatRelativeTime(activity.started_at, locale)}</span>
            </span>
          </Link>
          <SkateTypeChip type={activity.skate_type} label={tSkateType(activity.skate_type)} />
        </div>

        {/* Distancia (enlace estirado: toda la tarjeta lleva al detalle) + intensidad */}
        <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
          <Link
            href={`/actividades/${activity.id}`}
            data-press-stretched
            className="outline-none after:absolute after:inset-0 after:rounded-card after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-amber-400/70"
          >
            <span className="sr-only">{t("viewActivity")}: </span>
            <DistanceHero km={activity.distance_km} />
          </Link>
          {intensity && <IntensityChip intensity={intensity} label={t(`intensity.${intensity}`)} />}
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

        {/* Pie: kudos · ver actividad */}
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-zinc-800/80 pt-3">
          <span className="relative z-10">
            <KudosButton
              activityId={activity.id}
              initialCount={kudos.count}
              initialGiven={kudos.given}
              canGive={viewerId !== null && viewerId !== activity.user_id}
            />
          </span>
          <span
            aria-hidden
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-400 transition-colors duration-300 group-hover/activity:text-amber-300"
          >
            {t("viewActivity")}
            <span className="transition-transform duration-300 ease-out-expo group-hover/activity:translate-x-1">→</span>
          </span>
        </div>
      </div>
    </article>
  );
}
