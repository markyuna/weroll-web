// Archivo: app/[locale]/actividades/nueva/actions.ts
// Server Action: recalcula las métricas server-side a partir de la serie de
// puntos GPS cruda (no confía en distancia/ritmo calculados por el cliente)
// y guarda la actividad.
"use server";

import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { ACTIVITY_SKATE_TYPES, computeActivityMetrics, type ActivitySkateType, type TrackPoint } from "@/lib/activities";

export async function createActivity(formData: FormData) {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "ActivityTracker" });

  function backToFormWithError(message: string): never {
    const params = new URLSearchParams({ error: message });
    return redirect({ href: `/actividades/nueva?${params.toString()}`, locale });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect({ href: "/login", locale });
    return;
  }

  const skateType = ((formData.get("skate_type") as string) ?? "").trim();
  const spotId = ((formData.get("spot_id") as string) ?? "").trim();
  const visibility = ((formData.get("visibility") as string) ?? "private").trim();
  const pointsRaw = ((formData.get("points") as string) ?? "").trim();

  if (!ACTIVITY_SKATE_TYPES.includes(skateType as ActivitySkateType)) {
    backToFormWithError(t("errorSkateTypeInvalid"));
  }
  if (visibility !== "private" && visibility !== "public") {
    backToFormWithError(t("errorSubmit"));
  }

  let points: TrackPoint[] = [];
  try {
    const parsed = JSON.parse(pointsRaw);
    const isValid =
      Array.isArray(parsed) &&
      parsed.every(
        (p) => p && typeof p.lat === "number" && typeof p.lng === "number" && typeof p.timestamp === "number"
      );
    points = isValid ? parsed : [];
  } catch {
    points = [];
  }

  if (points.length < 2) {
    backToFormWithError(t("errorNoPoints"));
  }

  const metrics = computeActivityMetrics(points);
  if (metrics.distanceKm <= 0) {
    backToFormWithError(t("errorNoMovement"));
  }

  const sorted = [...points].sort((a, b) => a.timestamp - b.timestamp);

  const { data: activity, error } = await supabase
    .from("activities")
    .insert({
      user_id: user.id,
      skate_type: skateType,
      started_at: new Date(sorted[0].timestamp).toISOString(),
      ended_at: new Date(sorted[sorted.length - 1].timestamp).toISOString(),
      duration_seconds: metrics.durationSeconds,
      distance_km: metrics.distanceKm,
      avg_pace_min_km: metrics.avgPaceMinKm,
      max_speed_kmh: metrics.maxSpeedKmh,
      route_path: metrics.cleanPath,
      spot_id: spotId || null,
      visibility,
    })
    .select("id")
    .single();

  if (error || !activity) {
    backToFormWithError(t("errorSubmit"));
  }

  redirect({ href: `/actividades/${activity.id}`, locale });
}
