// Archivo: app/[locale]/chat/evento/[id]/page.tsx
// Abre (o crea) el chat de una randonnée y redirige a /chat/[id]. Solo para
// el organizador y quien va o tal vez va; el resto vuelve al evento.
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function OpenEventChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = await getLocale();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect({ href: "/login", locale });
    return;
  }

  const { data: conversationId, error } = await supabase.rpc("get_or_create_event_conversation", {
    p_event_id: id,
  });

  if (error || typeof conversationId !== "string") {
    redirect({ href: `/eventos/${id}`, locale });
    return;
  }
  redirect({ href: `/chat/${conversationId}`, locale });
}
