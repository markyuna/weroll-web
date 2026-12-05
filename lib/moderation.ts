// Archivo: lib/moderation.ts
// Dominio de moderación: tipos y validación de denuncias, comprobación de
// admin (rpc is_app_admin) y lecturas del panel /moderacion.
//   - Las denuncias se leen con el cliente normal: RLS deja ver todas solo
//     a los admins (y a cada denunciante las suyas).
//   - Los objetivos denunciados y los mensajes de contacto se leen con el
//     cliente admin (service_role), siempre después de comprobar
//     isAppAdmin en el servidor: un admin tiene que poder ver una actividad
//     aunque su dueño la haya vuelto privada después de la denuncia.
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDistance } from "@/lib/activities";

export const REPORT_TARGET_TYPES = ["profile", "activity", "event", "group"] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

export const REPORT_REASONS = ["spam", "inappropriate", "harassment", "fake", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type ReportStatus = "open" | "resolved" | "dismissed";
export type ReportActionTaken = "content_removed" | "profile_cleared";

export const REPORT_DETAILS_MAX = 500;
export const RESOLUTION_NOTE_MAX = 500;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function isReportTargetType(value: unknown): value is ReportTargetType {
  return typeof value === "string" && (REPORT_TARGET_TYPES as readonly string[]).includes(value);
}

export function isReportReason(value: unknown): value is ReportReason {
  return typeof value === "string" && (REPORT_REASONS as readonly string[]).includes(value);
}

export const TARGET_EMOJI: Record<ReportTargetType, string> = {
  profile: "👤",
  activity: "🛼",
  event: "📅",
  group: "👥",
};

/** false también si la rpc falla (p. ej. migración sin aplicar). */
export async function isAppAdmin(supabase: SupabaseClient): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_app_admin");
  return !error && data === true;
}

export type ReportRow = {
  id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  resolution_note: string | null;
  action_taken: ReportActionTaken | null;
  reviewed_at: string | null;
  created_at: string;
  reporter: { username: string } | null;
  reviewer: { username: string } | null;
};

export type ReportGroup = {
  key: string;
  targetType: ReportTargetType;
  targetId: string;
  reports: ReportRow[];
  lastAt: string;
};

const REPORT_SELECT =
  "id, target_type, target_id, reason, details, status, resolution_note, action_taken, reviewed_at, created_at, reporter:profiles!content_reports_reporter_id_fkey ( username ), reviewer:profiles!content_reports_reviewed_by_fkey ( username )";

export async function getOpenReports(supabase: SupabaseClient): Promise<ReportRow[]> {
  const { data } = await supabase
    .from("content_reports")
    .select(REPORT_SELECT)
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(300)
    .overrideTypes<ReportRow[], { merge: false }>();
  return data ?? [];
}

export async function getClosedReports(supabase: SupabaseClient, limit = 50): Promise<ReportRow[]> {
  const { data } = await supabase
    .from("content_reports")
    .select(REPORT_SELECT)
    .neq("status", "open")
    .order("reviewed_at", { ascending: false, nullsFirst: false })
    .limit(limit)
    .overrideTypes<ReportRow[], { merge: false }>();
  return data ?? [];
}

/** Agrupa por objetivo: lo más denunciado primero, luego lo más reciente. */
export function groupReportsByTarget(rows: ReportRow[]): ReportGroup[] {
  const groups = new Map<string, ReportGroup>();
  for (const row of rows) {
    const key = `${row.target_type}:${row.target_id}`;
    const group = groups.get(key);
    if (group) {
      group.reports.push(row);
      if (row.created_at > group.lastAt) group.lastAt = row.created_at;
    } else {
      groups.set(key, {
        key,
        targetType: row.target_type,
        targetId: row.target_id,
        reports: [row],
        lastAt: row.created_at,
      });
    }
  }
  return [...groups.values()].sort(
    (a, b) => b.reports.length - a.reports.length || b.lastAt.localeCompare(a.lastAt)
  );
}

export type TargetInfo = {
  /** Texto principal: nombre, título o distancia. */
  label: string;
  /** Dueño / autor del contenido, si aplica. */
  ownerUsername: string | null;
  href: string;
  /** Solo actividades: ya no es pública (no se ve en la app). */
  isPrivate?: boolean;
};

/**
 * Resuelve qué es cada objetivo denunciado. Usa el cliente admin: llamar
 * solo tras isAppAdmin. Un objetivo ausente del mapa ya no existe.
 */
export async function getTargetInfos(
  admin: SupabaseClient,
  targets: { targetType: ReportTargetType; targetId: string }[]
): Promise<Map<string, TargetInfo>> {
  const idsOf = (type: ReportTargetType) =>
    [...new Set(targets.filter((t) => t.targetType === type).map((t) => t.targetId))];
  const profileIds = idsOf("profile");
  const activityIds = idsOf("activity");
  const eventIds = idsOf("event");
  const groupIds = idsOf("group");

  const [profiles, activities, events, groups] = await Promise.all([
    profileIds.length
      ? admin
          .from("profiles")
          .select("id, username, display_name")
          .in("id", profileIds)
          .overrideTypes<{ id: string; username: string; display_name: string | null }[], { merge: false }>()
      : null,
    activityIds.length
      ? admin
          .from("activities")
          .select("id, distance_km, visibility, owner:profiles!activities_user_id_fkey ( username )")
          .in("id", activityIds)
          .overrideTypes<
            { id: string; distance_km: number | null; visibility: string; owner: { username: string } | null }[],
            { merge: false }
          >()
      : null,
    eventIds.length
      ? admin
          .from("events")
          .select("id, title, owner:profiles!organizer_id ( username )")
          .in("id", eventIds)
          .overrideTypes<{ id: string; title: string; owner: { username: string } | null }[], { merge: false }>()
      : null,
    groupIds.length
      ? admin
          .from("groups")
          .select("id, name, owner:profiles!created_by ( username )")
          .in("id", groupIds)
          .overrideTypes<{ id: string; name: string; owner: { username: string } | null }[], { merge: false }>()
      : null,
  ]);

  const infos = new Map<string, TargetInfo>();
  for (const p of profiles?.data ?? []) {
    infos.set(`profile:${p.id}`, {
      label: p.display_name ? `${p.display_name} (@${p.username})` : `@${p.username}`,
      ownerUsername: null,
      href: `/u/${p.username}`,
    });
  }
  for (const a of activities?.data ?? []) {
    infos.set(`activity:${a.id}`, {
      label: formatDistance(a.distance_km),
      ownerUsername: a.owner?.username ?? null,
      href: `/actividades/${a.id}`,
      isPrivate: a.visibility !== "public",
    });
  }
  for (const e of events?.data ?? []) {
    infos.set(`event:${e.id}`, {
      label: e.title,
      ownerUsername: e.owner?.username ?? null,
      href: `/eventos/${e.id}`,
    });
  }
  for (const g of groups?.data ?? []) {
    infos.set(`group:${g.id}`, {
      label: g.name,
      ownerUsername: g.owner?.username ?? null,
      href: `/grupos/${g.id}`,
    });
  }
  return infos;
}

export type ContactMessageRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  weroll_nickname: string;
  subject: string;
  message: string;
  created_at: string;
  handled_at: string | null;
};

/** Cliente admin: llamar solo tras isAppAdmin. */
export async function getContactMessages(
  admin: SupabaseClient,
  handled: boolean,
  limit = 50
): Promise<ContactMessageRow[]> {
  let query = admin
    .from("contact_messages")
    .select("id, name, email, phone, weroll_nickname, subject, message, created_at, handled_at");
  query = handled ? query.not("handled_at", "is", null) : query.is("handled_at", null);
  const { data } = await query
    .order(handled ? "handled_at" : "created_at", { ascending: false })
    .limit(limit)
    .overrideTypes<ContactMessageRow[], { merge: false }>();
  return data ?? [];
}

export async function countPendingContactMessages(admin: SupabaseClient): Promise<number> {
  const { count } = await admin
    .from("contact_messages")
    .select("id", { count: "exact", head: true })
    .is("handled_at", null);
  return count ?? 0;
}
