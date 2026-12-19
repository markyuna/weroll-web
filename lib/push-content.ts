// Archivo: lib/push-content.ts
// Convierte una fila de notifications en el título/texto/enlace del push,
// en el idioma y la zona horaria del dispositivo suscrito. Se ejecuta en el
// servidor (route handler de dispatch), fuera de una petición con locale,
// así que usa createTranslator con los mensajes importados directamente.
import { createTranslator } from "next-intl";
import es from "@/messages/es.json";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";
import {
  getPayloadTitle,
  isBuddyLivePayload,
  isBuddyPayload,
  isChatMessagePayload,
  isEventCreatedPayload,
  isGroupInvitePayload,
  isKudosPayload,
  type NotificationRow,
} from "./notifications";

const MESSAGES = { es, en, fr } as const;
export type PushLocale = keyof typeof MESSAGES;

export type PushContent = {
  title: string;
  body: string;
  /** Ruta relativa con prefijo de idioma, p. ej. /es/eventos/123. */
  url: string;
};

export function toPushLocale(value: string | null | undefined): PushLocale {
  return value === "en" || value === "fr" ? value : "es";
}

function formatDate(iso: string, locale: PushLocale, timeZone: string | null): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const options: Intl.DateTimeFormatOptions = {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  };
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: timeZone ?? "Europe/Paris" }).format(date);
  } catch {
    // Zona horaria desconocida para este runtime.
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: "Europe/Paris" }).format(date);
  }
}

export function buildPushContent(
  notification: Pick<NotificationRow, "type" | "event_id" | "payload">,
  locale: PushLocale,
  timeZone: string | null
): PushContent {
  const t = createTranslator({ locale, messages: MESSAGES[locale], namespace: "Push" });
  const payload = notification.payload;
  const title = getPayloadTitle(payload);
  const name = isBuddyPayload(payload) ? payload.fromDisplayName || payload.fromUsername : "";

  // Mismo destino que al tocar la notificación en la campana.
  let path = "/notificaciones";
  if (notification.type === "buddy_live") path = "/spots";
  else if (isChatMessagePayload(payload)) path = `/chat/${payload.conversationId}`;
  else if (notification.event_id) path = `/eventos/${notification.event_id}`;
  else if (isGroupInvitePayload(payload)) path = `/grupos/${payload.groupId}`;
  else if (isKudosPayload(payload)) path = `/actividades/${payload.activityId}`;
  else if (isBuddyPayload(payload) && payload.fromUsername) path = `/u/${payload.fromUsername}`;
  const url = `/${locale}${path}`;

  switch (notification.type) {
    case "evento_modificado":
      return { title: t("modifiedTitle", { title }), body: t("modifiedBody"), url };
    case "evento_cancelado":
      return { title: t("cancelledTitle"), body: t("cancelledBody", { title }), url };
    case "buddy_request":
      return { title: t("buddyRequestTitle"), body: t("buddyRequestBody", { name }), url };
    case "buddy_accepted":
      return { title: t("buddyAcceptedTitle"), body: t("buddyAcceptedBody", { name }), url };
    case "event_invite":
      return { title: t("eventInviteTitle"), body: t("eventInviteBody", { name, title }), url };
    case "group_invite":
      return { title: t("groupInviteTitle"), body: t("groupInviteBody", { name, title }), url };
    case "event_left":
      return { title: t("eventLeftTitle"), body: t("eventLeftBody", { name, title }), url };
    case "group_left":
      return { title: t("groupLeftTitle"), body: t("groupLeftBody", { name, title }), url };
    case "invitation_accepted":
      return { title: t("invitationAcceptedTitle"), body: t("invitationAcceptedBody", { name, title }), url };
    case "event_story":
      return { title: t("eventStoryTitle", { title }), body: t("eventStoryBody", { name }), url };
    case "activity_kudos": {
      const km = isKudosPayload(payload) && payload.distanceKm != null ? Number(payload.distanceKm).toFixed(1) : null;
      return {
        title: t("kudosTitle", { name }),
        body: km ? t("kudosBody", { km }) : t("kudosBodyNoDistance"),
        url,
      };
    }
    case "event_created": {
      const date = isEventCreatedPayload(payload) ? formatDate(payload.startsAt, locale, timeZone) : "";
      const group = isEventCreatedPayload(payload) ? payload.groupName : null;
      return {
        title: t("eventCreatedTitle", { title }),
        body: group ? t("eventCreatedGroupBody", { name, date, group }) : t("eventCreatedBody", { name, date }),
        url,
      };
    }
    case "buddy_live": {
      const message = isBuddyLivePayload(payload) ? payload.message?.trim() : "";
      return {
        title: t("buddyLiveTitle", { name }),
        body: message ? t("buddyLiveBodyMessage", { message }) : t("buddyLiveBody"),
        url,
      };
    }
    case "chat_message": {
      const chat = isChatMessagePayload(payload) ? payload : null;
      const preview = chat?.preview?.trim() ?? "";
      return chat?.chatTitle
        ? { title: chat.chatTitle, body: t("chatMessageEventBody", { name, preview }), url }
        : { title: t("chatMessageTitle", { name }), body: preview || t("chatMessageBody"), url };
    }
    default:
      return { title: t("fallbackTitle"), body: t("fallbackBody"), url };
  }
}
