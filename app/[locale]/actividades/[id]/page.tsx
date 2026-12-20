// Archivo: app/[locale]/actividades/[id]/page.tsx
// Server Component: detalle de una actividad. RLS ya resuelve el acceso
// (dueño siempre, terceros solo si visibility = 'public'), así que una fila
// ausente aquí ya significa "no autorizado o no existe" — notFound() cubre
// ambos casos sin distinguirlos (no delata qué actividades privadas existen).
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  formatDistance,
  formatDuration,
  formatPace,
  getActivityById,
  getActivityRecords,
  privatizeRoutePath,
} from "@/lib/activities";
import { RouteDisplayMapLoader } from "@/components/route-display-map-loader";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/card";
import { KM_XP_DAILY_CAP, KM_XP_MAX_AVG_SPEED_KMH } from "@/lib/gamification";
import { getKudosSummaries } from "@/lib/activity-feed";
import { KudosButton } from "@/components/kudos-button";
import { ActivityVisibilityToggle } from "@/components/activity-visibility-toggle";
import { ReportContentButton } from "@/components/report-content-button";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="text-xl font-display text-white">{value}</p>
    </div>
  );
}

export default async function ActividadDetallePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const t = await getTranslations("ActivityDetail");
  const tSkateType = await getTranslations("SkateType");
  const supabase = await createClient();

  const [{ data: activity }, { data: { user } }] = await Promise.all([
    getActivityById(supabase, id),
    supabase.auth.getUser(),
  ]);

  if (!activity) {
    notFound();
  }

  const isOwner = user?.id === activity.user_id;
  const rawPath = activity.route_path ?? [];
  const displayPath = activity.visibility === "public" && !isOwner ? privatizeRoutePath(rawPath) : rawPath;

  const [records, { data: xpEvent }, kudosSummaries] = await Promise.all([
    isOwner ? getActivityRecords(supabase, activity.user_id) : Promise.resolve(null),
    supabase
      .from("xp_events")
      .select("points")
      .eq("action", "km_patinados")
      .eq("reference_id", activity.id)
      .maybeSingle<{ points: number }>(),
    getKudosSummaries(supabase, [activity.id], user?.id ?? null),
  ]);
  const kudos = kudosSummaries.get(activity.id) ?? { count: 0, given: false };

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16">
      <div className="mx-auto max-w-2xl">
        <Link transitionTypes={["nav-back"]} href="/actividades" className="text-sm text-amber-400 hover:underline">
          {t("back")}
        </Link>

        <PageHeader
          className="mt-4"
          title={formatDistance(activity.distance_km)}
          subtitle={`${tSkateType(activity.skate_type)}${
            activity.spot ? ` · ${activity.spot.name}${activity.spot.city ? `, ${activity.spot.city}` : ""}` : ""
          }`}
        />

        <Card className="p-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Stat label={t("distanceLabel")} value={formatDistance(activity.distance_km)} />
            <Stat label={t("paceLabel")} value={formatPace(activity.avg_pace_min_km)} />
            <Stat label={t("durationLabel")} value={formatDuration(activity.duration_seconds)} />
            <Stat
              label={t("maxSpeedLabel")}
              value={activity.max_speed_kmh != null ? `${activity.max_speed_kmh.toFixed(1)} km/h` : "—"}
            />
          </div>
        </Card>

        {(activity.visibility === "public" || isOwner) && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            {isOwner ? (
              <ActivityVisibilityToggle activityId={activity.id} initialVisibility={activity.visibility} />
            ) : (
              <span />
            )}
            {activity.visibility === "public" && (
              <KudosButton
                activityId={activity.id}
                initialCount={kudos.count}
                initialGiven={kudos.given}
                canGive={user !== null && !isOwner}
              />
            )}
          </div>
        )}

        {xpEvent ? (
          <p className="mt-3 text-sm font-medium text-amber-400">{t("xpEarned", { xp: xpEvent.points })}</p>
        ) : (
          isOwner && (
            <p className="mt-3 text-xs text-zinc-500">
              {t("xpNone", { dailyCap: KM_XP_DAILY_CAP, maxSpeed: KM_XP_MAX_AVG_SPEED_KMH })}
            </p>
          )
        )}

        {displayPath.length > 1 && (
          <div className="mt-8">
            <h2 className="text-sm font-semibold text-amber-400 uppercase tracking-wide mb-3">
              {t("routeTitle")}
            </h2>
            {activity.visibility === "public" && !isOwner && (
              <p className="text-xs text-zinc-500 mb-2">{t("croppedNotice")}</p>
            )}
            <RouteDisplayMapLoader points={displayPath} pauseSpot={null} />
          </div>
        )}

        {isOwner && records && (
          <div className="mt-8">
            <h2 className="text-sm font-semibold text-amber-400 uppercase tracking-wide mb-3">
              {t("recordsTitle")}
            </h2>
            <Card className="p-5 grid grid-cols-2 gap-4">
              <Stat label={t("bestPaceLabel")} value={formatPace(records.bestPaceMinKm)} />
              <Stat label={t("maxDistanceLabel")} value={formatDistance(records.maxDistanceKm)} />
              <Stat label={t("thisMonthLabel")} value={formatDistance(records.thisMonthKm)} />
              <Stat label={t("lastMonthLabel")} value={formatDistance(records.lastMonthKm)} />
            </Card>
          </div>
        )}

        {user && !isOwner && activity.visibility === "public" && (
          <div className="mt-10">
            <ReportContentButton targetType="activity" targetId={activity.id} />
          </div>
        )}
      </div>
    </main>
  );
}
