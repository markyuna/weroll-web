// Archivo: lib/checkin-actions.ts
// Server Actions del check-in con QR. Toda la validación (organizador,
// ventana horaria, código vigente, XP) la hacen las funciones SECURITY
// DEFINER de la base; aquí solo se llaman con la sesión del usuario.
"use server";

import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/moderation";
import { toCheckinResult, type CheckinResult } from "@/lib/checkin";

export type CheckinCodeResult =
  | { code: string; expiresAt: string; checkedInCount: number }
  | { error: "forbidden" | "closed" | "error" };

/** Código vigente para el QR del organizador + cuántos han hecho check-in. */
export async function getCheckinCode(eventId: string): Promise<CheckinCodeResult> {
  if (!isUuid(eventId)) return { error: "forbidden" };
  const supabase = await createClient();

  const [{ data, error }, { count }] = await Promise.all([
    supabase.rpc("event_checkin_code", { p_event_id: eventId }),
    supabase
      .from("event_attendees")
      .select("profile_id", { count: "exact", head: true })
      .eq("event_id", eventId)
      .eq("checked_in", true),
  ]);

  if (error) {
    if (error.message?.includes("checkin_forbidden")) return { error: "forbidden" };
    if (error.message?.includes("checkin_closed")) return { error: "closed" };
    console.error("getCheckinCode:", error.message);
    return { error: "error" };
  }
  const row = ((data ?? []) as { code: string; expires_at: string }[])[0];
  if (!row) return { error: "error" };
  return { code: row.code, expiresAt: row.expires_at, checkedInCount: count ?? 0 };
}

export async function checkInToEvent(eventId: string, code: string): Promise<CheckinResult> {
  if (!isUuid(eventId) || typeof code !== "string" || code.length > 32) return "invalid_code";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("check_in_to_event", { p_event_id: eventId, p_code: code });
  if (error) {
    console.error("checkInToEvent:", error.message);
    return "error";
  }
  return toCheckinResult(data);
}

export async function setAttendeeCheckin(
  eventId: string,
  profileId: string,
  checked: boolean
): Promise<{ error?: string }> {
  if (!isUuid(eventId) || !isUuid(profileId)) return { error: "invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("organizer_set_checkin", {
    p_event_id: eventId,
    p_profile_id: profileId,
    p_checked: checked,
  });
  if (error) {
    console.error("setAttendeeCheckin:", error.message);
    return { error: "error" };
  }
  return data === "ok" ? {} : { error: typeof data === "string" ? data : "error" };
}
