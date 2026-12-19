// Archivo: lib/chat.ts
// Tipos y consultas del chat (conversations/messages, migración
// 20261220000000_chat_presence_locations.sql). Sin dependencias de
// servidor: seguro de importar desde Server y Client Components.
// Crear una conversación pasa siempre por las rpc get_or_create_*, que
// validan que seáis buddies o participantes de la randonnée.
import type { SupabaseClient } from "@supabase/supabase-js";

export const MESSAGE_MAX_LENGTH = 2000;
export const MESSAGES_PAGE_SIZE = 50;

export type ChatProfile = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
};

export type ChatMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

export type ConversationSummary = {
  id: string;
  kind: "direct" | "event";
  event_id: string | null;
  event_title: string | null;
  event_starts_at: string | null;
  other_user_id: string | null;
  other_username: string | null;
  other_display_name: string | null;
  other_avatar_url: string | null;
  last_message_body: string | null;
  last_message_sender_id: string | null;
  last_message_at: string | null;
  unread_count: number;
};

export type ConversationRow = {
  id: string;
  kind: "direct" | "event";
  event_id: string | null;
  user_a: string | null;
  user_b: string | null;
};

const PROFILE_COLUMNS = "id, username, display_name, avatar_url";

export async function getMyConversations(supabase: SupabaseClient): Promise<ConversationSummary[]> {
  const { data, error } = await supabase.rpc("my_conversations");
  if (error) {
    console.error("my_conversations:", error.message);
    return [];
  }
  return (data as ConversationSummary[] | null) ?? [];
}

export async function getUnreadConversationsCount(supabase: SupabaseClient): Promise<number> {
  const { data, error } = await supabase.rpc("unread_conversations_count");
  if (error) return 0;
  return typeof data === "number" ? data : 0;
}

/** null si no existe o el usuario no tiene acceso (la RLS la oculta). */
export async function getConversation(
  supabase: SupabaseClient,
  conversationId: string
): Promise<ConversationRow | null> {
  const { data } = await supabase
    .from("conversations")
    .select("id, kind, event_id, user_a, user_b")
    .eq("id", conversationId)
    .maybeSingle()
    .overrideTypes<ConversationRow | null, { merge: false }>();
  return data ?? null;
}

/** Los últimos mensajes (o los anteriores a `before`), en orden cronológico. */
export async function getMessages(
  supabase: SupabaseClient,
  conversationId: string,
  before?: string
): Promise<ChatMessage[]> {
  let query = supabase
    .from("messages")
    .select("id, conversation_id, sender_id, body, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(MESSAGES_PAGE_SIZE);
  if (before) query = query.lt("created_at", before);
  const { data } = await query.overrideTypes<ChatMessage[], { merge: false }>();
  return (data ?? []).reverse();
}

/**
 * Participantes de una conversación: los dos del chat directo, o el
 * organizador + quien va / tal vez va a la randonnée.
 */
export async function getConversationParticipants(
  supabase: SupabaseClient,
  conversation: ConversationRow
): Promise<ChatProfile[]> {
  if (conversation.kind === "direct") {
    const ids = [conversation.user_a, conversation.user_b].filter((id): id is string => Boolean(id));
    const { data } = await supabase
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .in("id", ids)
      .overrideTypes<ChatProfile[], { merge: false }>();
    return data ?? [];
  }

  if (!conversation.event_id) return [];
  const [{ data: event }, { data: attendees }] = await Promise.all([
    supabase
      .from("events")
      .select(`organizer:profiles!organizer_id ( ${PROFILE_COLUMNS} )`)
      .eq("id", conversation.event_id)
      .maybeSingle()
      .overrideTypes<{ organizer: ChatProfile | null } | null, { merge: false }>(),
    supabase
      .from("event_attendees")
      .select(`profiles ( ${PROFILE_COLUMNS} )`)
      .eq("event_id", conversation.event_id)
      .in("status", ["asistire", "tal_vez"])
      .order("responded_at", { ascending: true })
      .overrideTypes<{ profiles: ChatProfile | null }[], { merge: false }>(),
  ]);

  const byId = new Map<string, ChatProfile>();
  if (event?.organizer) byId.set(event.organizer.id, event.organizer);
  for (const row of attendees ?? []) {
    if (row.profiles) byId.set(row.profiles.id, row.profiles);
  }
  return [...byId.values()];
}
