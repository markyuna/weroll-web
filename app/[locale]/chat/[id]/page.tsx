// Archivo: app/[locale]/chat/[id]/page.tsx
// Server Component: una conversación. La RLS de conversations ya oculta las
// que no son tuyas (notFound); aquí se cargan participantes, los últimos
// mensajes y tu relación de buddy con cada participante. El tiempo real
// vive en <ChatRoom>.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatEventDateTime } from "@/lib/events";
import { getConversation, getConversationParticipants, getMessages } from "@/lib/chat";
import { getRelationshipsWith } from "@/lib/buddy-requests";
import { ChatRoom } from "@/components/chat-room";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Chat" });
  return { title: `${t("metaTitle")} · WeRoll` };
}

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = await getLocale();
  const t = await getTranslations("Chat");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect({ href: "/login", locale });
    return;
  }

  const conversation = await getConversation(supabase, id);
  if (!conversation) notFound();

  const [participants, messages, event] = await Promise.all([
    getConversationParticipants(supabase, conversation),
    getMessages(supabase, conversation.id),
    conversation.kind === "event" && conversation.event_id
      ? supabase
          .from("events")
          .select("id, title, starts_at")
          .eq("id", conversation.event_id)
          .maybeSingle()
          .then(({ data }) => data as { id: string; title: string; starts_at: string } | null)
      : Promise.resolve(null),
  ]);

  const relationships = await getRelationshipsWith(
    supabase,
    user.id,
    participants.map((p) => p.id)
  );

  const other = conversation.kind === "direct" ? participants.find((p) => p.id !== user.id) ?? null : null;
  // Escribir: en un chat directo hay que seguir siendo buddies; en el de una
  // randonnée basta con tener acceso (la RLS de messages lo vuelve a exigir).
  const canSend = conversation.kind === "event" || (other !== null && relationships[other.id] === "buddies");

  const title =
    conversation.kind === "direct"
      ? other
        ? other.display_name || other.username
        : t("unknownUser")
      : event?.title ?? t("eventChat");

  return (
    <main className="bg-zinc-950">
      <ChatRoom
        conversationId={conversation.id}
        userId={user.id}
        kind={conversation.kind}
        title={title}
        subtitle={event ? formatEventDateTime(event.starts_at, locale) : null}
        titleHref={conversation.kind === "direct" ? (other ? `/u/${other.username}` : null) : event ? `/eventos/${event.id}` : null}
        backHref="/chat"
        participants={participants}
        relationships={relationships}
        initialMessages={messages}
        canSend={canSend}
      />
    </main>
  );
}
