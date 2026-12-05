// Archivo: lib/activity-actions.ts
// Server Actions sociales de actividades: dar/quitar kudos y cambiar la
// visibilidad. Usan el cliente normal: RLS valida que el kudos sea sobre
// una actividad pública ajena y que solo el dueño cambie la visibilidad
// (el trigger lock_activity_metrics impide tocar las métricas). La
// notificación al dueño la crea el trigger notify_activity_kudos.
"use server";

import { createClient } from "@/lib/supabase/server";
import type { ActivityVisibility } from "@/lib/activities";

export type KudosResult = { error?: string; given?: boolean; count?: number };

export async function toggleKudos(activityId: string): Promise<KudosResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "not_authenticated" };

  const { data: existing } = await supabase
    .from("activity_kudos")
    .select("activity_id")
    .eq("activity_id", activityId)
    .eq("user_id", user.id)
    .maybeSingle();

  const { error } = existing
    ? await supabase.from("activity_kudos").delete().eq("activity_id", activityId).eq("user_id", user.id)
    : await supabase.from("activity_kudos").insert({ activity_id: activityId, user_id: user.id });

  if (error) return { error: "submit" };

  const { count } = await supabase
    .from("activity_kudos")
    .select("activity_id", { count: "exact", head: true })
    .eq("activity_id", activityId);

  return { given: !existing, count: count ?? 0 };
}

export async function setActivityVisibility(
  activityId: string,
  visibility: ActivityVisibility
): Promise<{ error?: string }> {
  if (visibility !== "public" && visibility !== "private") return { error: "invalid" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "not_authenticated" };

  const { data, error } = await supabase
    .from("activities")
    .update({ visibility })
    .eq("id", activityId)
    .eq("user_id", user.id)
    .select("id");

  if (error || !data || data.length === 0) return { error: "submit" };
  return {};
}
