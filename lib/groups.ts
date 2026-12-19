import type { SupabaseClient } from "@supabase/supabase-js";

export type GroupCardData = {
  id: string;
  name: string;
  description: string | null;
  city: string | null;
  country: string | null;
  member_count: { count: number }[];
};

export function getGroups(supabase: SupabaseClient, options: { city?: string } = {}) {
  let query = supabase
    .from("groups")
    .select("id, name, description, city, country, member_count:group_members(count)")
    .order("name", { ascending: true });

  if (options.city) {
    query = query.ilike("city", `%${options.city}%`);
  }

  return query.overrideTypes<GroupCardData[], { merge: false }>();
}

export type GroupMemberPreview = { username: string; avatar_url: string | null };

export type GroupCardExtras = {
  /** Hasta 5 miembros, por antigüedad, para la pila de avatares. */
  members: GroupMemberPreview[];
  upcomingCount: number;
  nextStartsAt: string | null;
  isMember: boolean;
};

/**
 * Datos extra para las tarjetas de grupo, en 3 consultas batch para toda la
 * lista. Best-effort: si alguna falla, la tarjeta se pinta sin ese dato.
 */
export async function getGroupCardExtras(
  supabase: SupabaseClient,
  groupIds: string[],
  userId: string | null
): Promise<Map<string, GroupCardExtras>> {
  const extras = new Map<string, GroupCardExtras>(
    groupIds.map((id) => [id, { members: [], upcomingCount: 0, nextStartsAt: null, isMember: false }])
  );
  if (groupIds.length === 0) return extras;

  const [membersRes, eventsRes, mineRes] = await Promise.all([
    supabase
      .from("groups")
      .select("id, group_members ( joined_at, profiles ( username, avatar_url ) )")
      .in("id", groupIds)
      .order("joined_at", { referencedTable: "group_members", ascending: true })
      .limit(5, { referencedTable: "group_members" })
      .overrideTypes<
        { id: string; group_members: { profiles: GroupMemberPreview | null }[] }[],
        { merge: false }
      >(),
    supabase
      .from("events")
      .select("group_id, starts_at")
      .in("group_id", groupIds)
      .gt("starts_at", new Date().toISOString())
      .order("starts_at", { ascending: true })
      .overrideTypes<{ group_id: string; starts_at: string }[], { merge: false }>(),
    userId
      ? supabase.from("group_members").select("group_id").eq("profile_id", userId).in("group_id", groupIds)
      : Promise.resolve({ data: [] as { group_id: string }[] }),
  ]);

  for (const row of membersRes.data ?? []) {
    const entry = extras.get(row.id);
    if (!entry) continue;
    entry.members = (row.group_members ?? [])
      .map((m) => m.profiles)
      .filter((p): p is GroupMemberPreview => Boolean(p));
  }
  for (const row of eventsRes.data ?? []) {
    const entry = extras.get(row.group_id);
    if (!entry) continue;
    entry.upcomingCount += 1;
    entry.nextStartsAt ??= row.starts_at;
  }
  for (const row of (mineRes.data as { group_id: string }[] | null) ?? []) {
    const entry = extras.get(row.group_id);
    if (entry) entry.isMember = true;
  }
  return extras;
}
