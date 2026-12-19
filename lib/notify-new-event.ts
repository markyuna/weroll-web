// Archivo: lib/notify-new-event.ts
// Aviso 'event_created' cuando alguien crea una randonnée: lo reciben sus
// buddies aceptados y, si el evento es de un grupo, los miembros de ese
// grupo. Se excluye al organizador y a quien ya recibió una invitación
// directa (event_invite) para no avisar dos veces del mismo evento.
//
// Best-effort como el resto de notificaciones: cualquier fallo se registra
// y nunca impide crear el evento. El push al móvil sale solo, desde el
// trigger de notifications (ver la migración de push_notifications).
import { createAdminClient } from "./supabase/admin";
import { notifySafely } from "./notify-safely";

export async function notifyNewEvent({
  eventId,
  title,
  startsAt,
  organizerId,
  groupId,
  excludeIds = [],
}: {
  eventId: string;
  title: string;
  startsAt: string;
  organizerId: string;
  groupId: string | null;
  excludeIds?: string[];
}): Promise<void> {
  try {
    const admin = createAdminClient();

    const [buddiesResult, membersResult, organizerResult, groupResult] = await Promise.all([
      admin
        .from("buddy_requests")
        .select("requester_id, addressee_id")
        .eq("status", "accepted")
        .or(`requester_id.eq.${organizerId},addressee_id.eq.${organizerId}`),
      groupId
        ? admin.from("group_members").select("profile_id").eq("group_id", groupId)
        : Promise.resolve({ data: [] as { profile_id: string }[] }),
      admin.from("profiles").select("username, display_name").eq("id", organizerId).maybeSingle(),
      groupId
        ? admin.from("groups").select("name").eq("id", groupId).maybeSingle()
        : Promise.resolve({ data: null as { name: string } | null }),
    ]);

    const recipients = new Set<string>();
    for (const b of (buddiesResult.data ?? []) as { requester_id: string; addressee_id: string }[]) {
      recipients.add(b.requester_id === organizerId ? b.addressee_id : b.requester_id);
    }
    for (const m of (membersResult.data ?? []) as { profile_id: string }[]) {
      recipients.add(m.profile_id);
    }
    recipients.delete(organizerId);
    for (const id of excludeIds) recipients.delete(id);
    if (recipients.size === 0) return;

    const organizer = organizerResult.data as { username: string; display_name: string | null } | null;
    const group = groupResult.data as { name: string } | null;
    const payload = {
      title,
      startsAt,
      fromUsername: organizer?.username ?? "",
      fromDisplayName: organizer?.display_name ?? null,
      groupName: group?.name ?? null,
    };

    await notifySafely(
      [...recipients].map((userId) => ({
        user_id: userId,
        type: "event_created",
        event_id: eventId,
        payload,
      }))
    );
  } catch (err) {
    console.error("No se pudo avisar de la randonnée nueva:", err instanceof Error ? err.message : err);
  }
}
