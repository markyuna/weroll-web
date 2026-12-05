// Archivo: lib/activity-feed.ts
// Consultas del feed social de actividades (/actividades/feed) y de kudos.
// Todo va con el cliente del visitante: RLS ya limita las actividades a las
// públicas (o propias) y los kudos a los de actividades visibles.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ActivityListItem } from "@/lib/activities";

export const FEED_LIMIT = 30;

export type FeedActivity = ActivityListItem & {
  user_id: string;
  profile: { username: string; display_name: string | null; avatar_url: string | null } | null;
};

export type KudosSummary = { count: number; given: boolean };

/**
 * Actividades públicas más recientes. Con `userIds` se limita a esos
 * usuarios (pestaña "Buddies"); sin él, toda la comunidad.
 */
export async function getFeedActivities(
  supabase: SupabaseClient,
  options: { userIds?: string[] } = {}
): Promise<FeedActivity[]> {
  if (options.userIds && options.userIds.length === 0) return [];

  let query = supabase
    .from("activities")
    .select(
      "id, user_id, skate_type, started_at, duration_seconds, distance_km, avg_pace_min_km, visibility, profile:profiles!activities_user_id_fkey ( username, display_name, avatar_url )"
    )
    .eq("visibility", "public")
    .not("ended_at", "is", null)
    .order("started_at", { ascending: false })
    .limit(FEED_LIMIT);

  if (options.userIds) {
    query = query.in("user_id", options.userIds);
  }

  const { data, error } = await query.overrideTypes<FeedActivity[], { merge: false }>();
  if (error) {
    console.error("getFeedActivities:", error.message);
    return [];
  }
  return data ?? [];
}

/** Nº de kudos de cada actividad y si `userId` ya dio el suyo. */
export async function getKudosSummaries(
  supabase: SupabaseClient,
  activityIds: string[],
  userId: string | null
): Promise<Map<string, KudosSummary>> {
  const summaries = new Map<string, KudosSummary>(activityIds.map((id) => [id, { count: 0, given: false }]));
  if (activityIds.length === 0) return summaries;

  const { data } = await supabase
    .from("activity_kudos")
    .select("activity_id, user_id")
    .in("activity_id", activityIds)
    .overrideTypes<{ activity_id: string; user_id: string }[], { merge: false }>();

  for (const row of data ?? []) {
    const summary = summaries.get(row.activity_id);
    if (!summary) continue;
    summary.count += 1;
    if (row.user_id === userId) summary.given = true;
  }
  return summaries;
}
