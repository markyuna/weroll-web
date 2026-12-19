// Archivo: app/[locale]/chat/directo/[username]/page.tsx
// Abre (o crea) el chat directo con un buddy y redirige a /chat/[id]. La
// rpc exige que seáis buddies aceptados; si no, vuelve a su perfil.
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function OpenDirectChatPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const locale = await getLocale();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect({ href: "/login", locale });
    return;
  }

  const { data: other } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", decodeURIComponent(username))
    .maybeSingle();
  if (!other || other.id === user.id) notFound();

  const { data: conversationId, error } = await supabase.rpc("get_or_create_direct_conversation", {
    p_other: other.id,
  });

  if (error || typeof conversationId !== "string") {
    redirect({ href: `/u/${encodeURIComponent(decodeURIComponent(username))}`, locale });
    return;
  }
  redirect({ href: `/chat/${conversationId}`, locale });
}
