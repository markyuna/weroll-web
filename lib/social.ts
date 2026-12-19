// Archivo: lib/social.ts
// Presencia en línea, ajustes de privacidad y ubicación de buddies
// (migración 20261220000000_chat_presence_locations.sql). Sin dependencias
// de servidor: seguro de importar desde Server y Client Components.
import type { SupabaseClient } from "@supabase/supabase-js";

export type SocialSettings = {
  show_online: boolean;
  share_location: boolean;
};

export const DEFAULT_SOCIAL_SETTINGS: SocialSettings = { show_online: true, share_location: false };

export type PresenceInfo = {
  isOnline: boolean;
  lastSeenAt: string | null;
};

export type FriendLocation = {
  user_id: string;
  latitude: number;
  longitude: number;
  accuracy_m: number | null;
  updated_at: string;
};

/** Cada cuánto la web abierta manda su latido (el servidor da 90 s de margen). */
export const HEARTBEAT_INTERVAL_MS = 30_000;
/** Cada cuánto se refresca el estado en línea de los demás. */
export const PRESENCE_POLL_MS = 30_000;
/** Una posición más vieja que esto se muestra como "desactualizada". */
export const LOCATION_STALE_MS = 15 * 60_000;

export async function getSocialSettings(supabase: SupabaseClient, userId: string): Promise<SocialSettings> {
  const { data } = await supabase
    .from("social_settings")
    .select("show_online, share_location")
    .eq("user_id", userId)
    .maybeSingle()
    .overrideTypes<SocialSettings | null, { merge: false }>();
  return data ?? DEFAULT_SOCIAL_SETTINGS;
}

/** Estado de los usuarios que puedo ver (buddies / compañeros de randonnée). */
export async function fetchPresence(
  supabase: SupabaseClient,
  userIds: string[]
): Promise<Map<string, PresenceInfo>> {
  const result = new Map<string, PresenceInfo>();
  if (userIds.length === 0) return result;
  const { data, error } = await supabase.rpc("get_presence", { p_user_ids: userIds });
  if (error) return result;
  const rows = (data as { user_id: string; is_online: boolean; last_seen_at: string | null }[] | null) ?? [];
  for (const row of rows) {
    result.set(row.user_id, { isOnline: row.is_online, lastSeenAt: row.last_seen_at });
  }
  return result;
}

/** Mi posición y la de los buddies que la comparten (la RLS filtra). */
export async function getFriendLocations(supabase: SupabaseClient): Promise<FriendLocation[]> {
  const { data } = await supabase
    .from("friend_locations")
    .select("user_id, latitude, longitude, accuracy_m, updated_at")
    .overrideTypes<FriendLocation[], { merge: false }>();
  return data ?? [];
}
