// Archivo: lib/moderation-actions.ts
// Server Actions de moderación.
//   - reportContent: cualquier usuario con sesión denuncia un perfil,
//     actividad, evento o grupo. El trigger validate_content_report valida
//     el objetivo (visible para quien denuncia y no suyo) y limita a 10/hora.
//   - moderateTarget / setContactHandled: solo admins. Se comprueba
//     is_app_admin con la sesión del usuario ANTES de usar el cliente admin
//     (service_role) para borrar contenido o leer/escribir contacto.
"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  REPORT_DETAILS_MAX,
  RESOLUTION_NOTE_MAX,
  isAppAdmin,
  isReportReason,
  isReportTargetType,
  isUuid,
  type ReportActionTaken,
} from "@/lib/moderation";

export type ReportErrorCode = "not_authenticated" | "invalid" | "already" | "rate_limited" | "submit";

export async function reportContent(input: {
  targetType: string;
  targetId: string;
  reason: string;
  details?: string;
}): Promise<{ ok?: true; error?: ReportErrorCode }> {
  const details = (input.details ?? "").trim();
  if (
    !isReportTargetType(input.targetType) ||
    !isUuid(input.targetId) ||
    !isReportReason(input.reason) ||
    details.length > REPORT_DETAILS_MAX
  ) {
    return { error: "invalid" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "not_authenticated" };

  const { error } = await supabase.from("content_reports").insert({
    reporter_id: user.id,
    target_type: input.targetType,
    target_id: input.targetId,
    reason: input.reason,
    details: details || null,
  });

  if (error) {
    if (error.code === "23505") return { error: "already" };
    if (error.message?.includes("report_rate_limited")) return { error: "rate_limited" };
    if (error.message?.includes("report_invalid_target")) return { error: "invalid" };
    console.error("reportContent:", error.message);
    return { error: "submit" };
  }
  return { ok: true };
}

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !(await isAppAdmin(supabase))) return null;
  return { supabase, userId: user.id };
}

export type ModerationAction = "dismiss" | "resolve" | "remove";

/**
 * Cierra todas las denuncias abiertas de un objetivo.
 *   - dismiss: no había nada que hacer.
 *   - resolve: resuelto sin tocar el contenido (p. ej. se habló con el autor).
 *   - remove: borra la actividad (y su XP por km)/evento/grupo, o en un perfil limpia nombre
 *     visible, bio, avatar e Instagram (no se borra la cuenta: eso se hace
 *     desde Supabase Auth si hace falta).
 */
export async function moderateTarget(input: {
  targetType: string;
  targetId: string;
  action: ModerationAction;
  note?: string;
}): Promise<{ error?: "forbidden" | "invalid" | "remove" | "submit" }> {
  const note = (input.note ?? "").trim();
  if (
    !isReportTargetType(input.targetType) ||
    !isUuid(input.targetId) ||
    !["dismiss", "resolve", "remove"].includes(input.action) ||
    note.length > RESOLUTION_NOTE_MAX
  ) {
    return { error: "invalid" };
  }

  const ctx = await requireAdmin();
  if (!ctx) return { error: "forbidden" };

  let actionTaken: ReportActionTaken | null = null;
  if (input.action === "remove") {
    const admin = createAdminClient();
    if (input.targetType === "profile") {
      const { error } = await admin
        .from("profiles")
        .update({ display_name: null, bio: null, avatar_url: null, instagram_handle: null })
        .eq("id", input.targetId);
      if (error) {
        console.error("moderateTarget (perfil):", error.message);
        return { error: "remove" };
      }
      actionTaken = "profile_cleared";
    } else {
      const table = { activity: "activities", event: "events", group: "groups" }[input.targetType];
      const { error } = await admin.from(table).delete().eq("id", input.targetId);
      if (error) {
        console.error("moderateTarget (borrado):", error.message);
        return { error: "remove" };
      }
      actionTaken = "content_removed";
      // Una actividad falsa no debe dejar su XP por km (el XP total se
      // suma desde xp_events, así que basta con borrar el evento).
      if (input.targetType === "activity") {
        await admin
          .from("xp_events")
          .delete()
          .eq("action", "km_patinados")
          .eq("reference_id", input.targetId);
      }
    }
  }

  // Con la sesión del admin: RLS ("Los admins revisan denuncias") y el
  // trigger rellenan reviewed_by / reviewed_at.
  const { error } = await ctx.supabase
    .from("content_reports")
    .update({
      status: input.action === "dismiss" ? "dismissed" : "resolved",
      resolution_note: note || null,
      action_taken: actionTaken,
    })
    .eq("target_type", input.targetType)
    .eq("target_id", input.targetId)
    .eq("status", "open");

  if (error) {
    console.error("moderateTarget (denuncias):", error.message);
    return { error: "submit" };
  }
  return {};
}

export async function setContactHandled(
  messageId: string,
  handled: boolean
): Promise<{ error?: "forbidden" | "invalid" | "submit" }> {
  if (!isUuid(messageId)) return { error: "invalid" };
  const ctx = await requireAdmin();
  if (!ctx) return { error: "forbidden" };

  const { error } = await createAdminClient()
    .from("contact_messages")
    .update(
      handled
        ? { handled_at: new Date().toISOString(), handled_by: ctx.userId }
        : { handled_at: null, handled_by: null }
    )
    .eq("id", messageId);

  if (error) {
    console.error("setContactHandled:", error.message);
    return { error: "submit" };
  }
  return {};
}
