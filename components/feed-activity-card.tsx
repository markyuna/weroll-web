// Archivo: components/feed-activity-card.tsx
// Tarjeta de una actividad pública en el feed social: quién patinó, cuándo,
// métricas y kudos. No es un Link entero (lleva botón de kudos dentro):
// enlazan el autor (a su perfil) y la distancia (al detalle).
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { formatDistance, formatDuration, formatPace } from "@/lib/activities";
import type { FeedActivity, KudosSummary } from "@/lib/activity-feed";
import { formatRelativeTime } from "@/lib/relative-time";
import { Avatar } from "./avatar";
import { Card } from "./card";
import { KudosButton } from "./kudos-button";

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
  const tSkateType = await getTranslations("SkateType");
  const username = activity.profile?.username ?? "";
  const name = activity.profile?.display_name || username;

  return (
    <Card interactive className="p-5">
      <div className="flex items-center gap-3">
        <Avatar username={username} avatarUrl={activity.profile?.avatar_url ?? null} size={40} />
        <div className="min-w-0 flex-1">
          <Link href={`/u/${username}`} className="block truncate font-medium text-white hover:text-amber-400 transition">
            {name}
          </Link>
          <p className="text-xs text-zinc-500">{formatRelativeTime(activity.started_at, locale)}</p>
        </div>
        <span className="shrink-0 rounded-full bg-zinc-800 text-zinc-300 px-2.5 py-1 text-xs font-medium">
          {tSkateType(activity.skate_type)}
        </span>
      </div>

      <Link
        href={`/actividades/${activity.id}`}
        className="mt-4 block text-2xl font-display text-white hover:text-amber-400 transition"
      >
        {formatDistance(activity.distance_km)}
      </Link>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-zinc-400">
        <span>{formatPace(activity.avg_pace_min_km)}</span>
        <span>{formatDuration(activity.duration_seconds)}</span>
        <span className="ml-auto">
          <KudosButton
            activityId={activity.id}
            initialCount={kudos.count}
            initialGiven={kudos.given}
            canGive={viewerId !== null && viewerId !== activity.user_id}
          />
        </span>
      </div>
    </Card>
  );
}
