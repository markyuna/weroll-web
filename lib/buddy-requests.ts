// Archivo: lib/buddy-requests.ts
// Queries del sistema de buddies real (tabla buddy_requests). Sin
// dependencias de servidor: seguro de importar desde Server y Client
// Components. Las mutaciones (con notificación vía cliente admin) viven en
// app/[locale]/buddies/actions.ts.
import type { SupabaseClient } from "@supabase/supabase-js";

export type BuddyRequestStatus = "pending" | "accepted" | "declined";

export type BuddyRelationship =
  | { state: "none" }
  | { state: "sent" }
  | { state: "received" }
  | { state: "buddies" };

type RequestRow = {
  requester_id: string;
  addressee_id: string;
  status: BuddyRequestStatus;
};

/** La relación entre `meId` y `otherId`, vista desde `meId`. */
export async function getBuddyRelationship(
  supabase: SupabaseClient,
  meId: string,
  otherId: string
): Promise<BuddyRelationship> {
  const { data } = await supabase
    .from("buddy_requests")
    .select("requester_id, addressee_id, status")
    .or(
      `and(requester_id.eq.${meId},addressee_id.eq.${otherId}),and(requester_id.eq.${otherId},addressee_id.eq.${meId})`
    )
    .maybeSingle()
    .overrideTypes<RequestRow | null, { merge: false }>();

  if (!data || data.status === "declined") return { state: "none" };
  if (data.status === "accepted") return { state: "buddies" };
  return { state: data.requester_id === meId ? "sent" : "received" };
}

export type BuddyProfile = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  city: string | null;
};

const PROFILE_COLUMNS = "id, username, display_name, avatar_url, city";

/** Mis buddies aceptados (el otro perfil de cada par), por nombre. */
export async function getMyBuddies(
  supabase: SupabaseClient,
  userId: string
): Promise<BuddyProfile[]> {
  const [asRequester, asAddressee] = await Promise.all([
    supabase
      .from("buddy_requests")
      .select(`addressee:profiles!buddy_requests_addressee_id_fkey ( ${PROFILE_COLUMNS} )`)
      .eq("requester_id", userId)
      .eq("status", "accepted")
      .overrideTypes<{ addressee: BuddyProfile | null }[], { merge: false }>(),
    supabase
      .from("buddy_requests")
      .select(`requester:profiles!buddy_requests_requester_id_fkey ( ${PROFILE_COLUMNS} )`)
      .eq("addressee_id", userId)
      .eq("status", "accepted")
      .overrideTypes<{ requester: BuddyProfile | null }[], { merge: false }>(),
  ]);

  const buddies: BuddyProfile[] = [
    ...(asRequester.data ?? []).flatMap((r) => (r.addressee ? [r.addressee] : [])),
    ...(asAddressee.data ?? []).flatMap((r) => (r.requester ? [r.requester] : [])),
  ];
  buddies.sort((a, b) => a.username.localeCompare(b.username));
  return buddies;
}

export type PendingRequest = {
  requester: BuddyProfile;
  created_at: string;
};

/** Solicitudes pendientes recibidas (para la pestaña "Solicitudes"). */
export async function getPendingRequestsReceived(
  supabase: SupabaseClient,
  userId: string
): Promise<PendingRequest[]> {
  const { data } = await supabase
    .from("buddy_requests")
    .select(`created_at, requester:profiles!buddy_requests_requester_id_fkey ( ${PROFILE_COLUMNS} )`)
    .eq("addressee_id", userId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .overrideTypes<{ created_at: string; requester: BuddyProfile | null }[], { merge: false }>();

  return (data ?? []).flatMap((r) => (r.requester ? [{ requester: r.requester, created_at: r.created_at }] : []));
}

/**
 * De `otherIds`, cuáles son buddies aceptados de `meId` — para marcar el
 * distintivo "✓ Buddy" junto al organizador en tarjetas de evento, en una
 * sola consulta batch en vez de una por tarjeta.
 */
export async function getBuddyOrganizerIds(
  supabase: SupabaseClient,
  meId: string,
  otherIds: string[]
): Promise<Set<string>> {
  const uniqueIds = [...new Set(otherIds)].filter((id) => id !== meId);
  if (uniqueIds.length === 0) return new Set();

  const { data } = await supabase
    .from("buddy_requests")
    .select("requester_id, addressee_id")
    .eq("status", "accepted")
    .or(
      `and(requester_id.eq.${meId},addressee_id.in.(${uniqueIds.join(",")})),and(addressee_id.eq.${meId},requester_id.in.(${uniqueIds.join(",")}))`
    )
    .overrideTypes<{ requester_id: string; addressee_id: string }[], { merge: false }>();

  const ids = new Set<string>();
  for (const row of data ?? []) {
    ids.add(row.requester_id === meId ? row.addressee_id : row.requester_id);
  }
  return ids;
}

export async function getPendingRequestsCount(supabase: SupabaseClient, userId: string) {
  const { count } = await supabase
    .from("buddy_requests")
    .select("id", { count: "exact", head: true })
    .eq("addressee_id", userId)
    .eq("status", "pending");
  return count ?? 0;
}

/**
 * La relación de `meId` con cada uno de `otherIds`, en una sola consulta
 * (lista de participantes del chat de una randonnée).
 */
export async function getRelationshipsWith(
  supabase: SupabaseClient,
  meId: string,
  otherIds: string[]
): Promise<Record<string, BuddyRelationship["state"]>> {
  const uniqueIds = [...new Set(otherIds)].filter((id) => id !== meId);
  const result: Record<string, BuddyRelationship["state"]> = {};
  for (const id of uniqueIds) result[id] = "none";
  if (uniqueIds.length === 0) return result;

  const list = uniqueIds.join(",");
  const { data } = await supabase
    .from("buddy_requests")
    .select("requester_id, addressee_id, status")
    .or(
      `and(requester_id.eq.${meId},addressee_id.in.(${list})),and(addressee_id.eq.${meId},requester_id.in.(${list}))`
    )
    .overrideTypes<RequestRow[], { merge: false }>();

  for (const row of data ?? []) {
    const other = row.requester_id === meId ? row.addressee_id : row.requester_id;
    if (row.status === "accepted") result[other] = "buddies";
    else if (row.status === "pending") result[other] = row.requester_id === meId ? "sent" : "received";
  }
  return result;
}

export type NewMember = BuddyProfile & { created_at: string };

/**
 * Los últimos patinadores que se han registrado (sin mí ni mis buddies), con
 * mi relación con cada uno, para la sección "Nuevos en WeRoll" de Descubrir.
 */
export async function getNewMembers(
  supabase: SupabaseClient,
  meId: string,
  limit = 8
): Promise<{ members: NewMember[]; relationships: Record<string, BuddyRelationship["state"]> }> {
  // Pido de más para que quitar a los que ya son buddies no deje la lista corta.
  const { data } = await supabase
    .from("profiles")
    .select(`${PROFILE_COLUMNS}, created_at`)
    .neq("id", meId)
    .order("created_at", { ascending: false })
    .limit(limit * 3)
    .overrideTypes<NewMember[], { merge: false }>();

  const candidates = data ?? [];
  const relationships = await getRelationshipsWith(
    supabase,
    meId,
    candidates.map((m) => m.id)
  );
  const members = candidates.filter((m) => relationships[m.id] !== "buddies").slice(0, limit);
  return { members, relationships };
}
