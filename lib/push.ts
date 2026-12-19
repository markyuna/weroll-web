// Archivo: lib/push.ts
// Envío de Web Push a los dispositivos suscritos (tabla push_subscriptions).
// Solo servidor: usa la clave privada VAPID y el cliente admin. Lo llama
// app/api/push/dispatch, que a su vez recibe la llamada del trigger SQL que
// hay sobre notifications.
import { sendNotification, setVapidDetails } from "web-push";
import { createAdminClient } from "./supabase/admin";
import { buildPushContent, toPushLocale } from "./push-content";
import { isChatMessagePayload, type NotificationRow } from "./notifications";

type SubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  locale: string;
  time_zone: string | null;
};

type DispatchNotification = Pick<NotificationRow, "id" | "type" | "event_id" | "payload"> & {
  user_id: string;
};

let vapidConfigured = false;

function configureVapid(): boolean {
  if (vapidConfigured) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  const subject =
    process.env.VAPID_SUBJECT ?? process.env.NEXT_PUBLIC_SITE_URL ?? "mailto:notificaciones@weroll.app";
  setVapidDetails(subject, publicKey, privateKey);
  vapidConfigured = true;
  return true;
}

export function isPushConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

/**
 * Envía el push de cada notificación a todos los dispositivos de su
 * destinatario. Las suscripciones que el servicio de push da por muertas
 * (404/410: el usuario revocó el permiso o desinstaló la app) se borran.
 */
export async function sendPushForNotifications(ids: string[]): Promise<{ sent: number; failed: number }> {
  if (ids.length === 0 || !configureVapid()) return { sent: 0, failed: 0 };

  const admin = createAdminClient();
  const { data: notifications } = await admin
    .from("notifications")
    .select("id, user_id, type, event_id, payload")
    .in("id", ids)
    .is("read_at", null)
    .overrideTypes<DispatchNotification[], { merge: false }>();
  if (!notifications || notifications.length === 0) return { sent: 0, failed: 0 };

  const userIds = [...new Set(notifications.map((n) => n.user_id))];
  const { data: subscriptions } = await admin
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth, locale, time_zone")
    .in("user_id", userIds)
    .overrideTypes<SubscriptionRow[], { merge: false }>();
  if (!subscriptions || subscriptions.length === 0) return { sent: 0, failed: 0 };

  // Contador para el globo del icono de la app (Badging API).
  const unreadByUser = new Map<string, number>();
  await Promise.all(
    userIds.map(async (userId) => {
      const { count } = await admin
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .is("read_at", null);
      unreadByUser.set(userId, count ?? 0);
    })
  );

  const deadSubscriptionIds: string[] = [];
  let sent = 0;
  let failed = 0;

  await Promise.all(
    notifications.flatMap((notification) =>
      subscriptions
        .filter((s) => s.user_id === notification.user_id)
        .map(async (sub) => {
          const content = buildPushContent(notification, toPushLocale(sub.locale), sub.time_zone);
          const message = JSON.stringify({
            ...content,
            notificationId: notification.id,
            // Los avisos de chat se agrupan por conversación en el móvil.
            tag: isChatMessagePayload(notification.payload)
              ? `chat_message:${notification.payload.conversationId}`
              : `${notification.type}:${notification.event_id ?? notification.id}`,
            unreadCount: unreadByUser.get(notification.user_id) ?? 0,
          });
          try {
            await sendNotification(
              { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
              message,
              { TTL: 60 * 60 * 24, urgency: notification.type === "buddy_live" ? "high" : "normal" }
            );
            sent++;
          } catch (err) {
            failed++;
            const statusCode = (err as { statusCode?: number }).statusCode;
            if (statusCode === 404 || statusCode === 410) {
              deadSubscriptionIds.push(sub.id);
            } else {
              console.error("Push fallido:", statusCode ?? (err instanceof Error ? err.message : err));
            }
          }
        })
    )
  );

  if (deadSubscriptionIds.length > 0) {
    await admin.from("push_subscriptions").delete().in("id", deadSubscriptionIds);
  }

  return { sent, failed };
}

/** Push de prueba a todos los dispositivos de un usuario (botón en /notificaciones). */
export async function sendTestPush(
  userId: string,
  content: { title: string; body: string; url: string }
): Promise<{ sent: number }> {
  if (!configureVapid()) return { sent: 0 };
  const admin = createAdminClient();
  const { data: subscriptions } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId)
    .overrideTypes<Pick<SubscriptionRow, "id" | "endpoint" | "p256dh" | "auth">[], { merge: false }>();

  let sent = 0;
  const dead: string[] = [];
  await Promise.all(
    (subscriptions ?? []).map(async (sub) => {
      try {
        await sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify({ ...content, tag: "test" }),
          { TTL: 60 }
        );
        sent++;
      } catch (err) {
        const statusCode = (err as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) dead.push(sub.id);
        else console.error("Push de prueba fallido:", statusCode ?? (err instanceof Error ? err.message : err));
      }
    })
  );
  if (dead.length > 0) await admin.from("push_subscriptions").delete().in("id", dead);
  return { sent };
}
