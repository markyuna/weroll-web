// Archivo: app/[locale]/chat/page.tsx
// Server Component: bandeja del chat. Tres bloques:
//   - Amigos: mis buddies con su estado en línea (acceso directo al chat).
//   - Randonnées: chats de las próximas randonnées en las que participo.
//   - Conversaciones: las que ya tienen mensajes, con preview y no leídos.
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatEventDateTime } from "@/lib/events";
import { formatRelativeTime } from "@/lib/relative-time";
import { getMyConversations } from "@/lib/chat";
import { getMyBuddies } from "@/lib/buddy-requests";
import { PageHeader, AmberChunk } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Avatar } from "@/components/avatar";
import { Card } from "@/components/card";
import { BuddiesPresenceList } from "@/components/buddies-presence-list";
import { ChatListAutoRefresh } from "@/components/chat-list-auto-refresh";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Chat" });
  return { title: `${t("metaTitle")} · WeRoll` };
}

type UpcomingEvent = { id: string; title: string; starts_at: string };

function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-amber-400 px-1.5 text-xs font-bold text-zinc-950">
      {count > 99 ? "99+" : count}
    </span>
  );
}

export default async function ChatPage() {
  const locale = await getLocale();
  const t = await getTranslations("Chat");
  const tSocial = await getTranslations("Social");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect({ href: "/login", locale });
    return;
  }

  // Randonnées "vivas": las futuras y las de las últimas 12 h (para poder
  // hablar durante y justo después de la salida).
  const since = new Date(new Date().getTime() - 12 * 3_600_000).toISOString();
  const [conversations, buddies, { data: attending }, { data: organizing }] = await Promise.all([
    getMyConversations(supabase),
    getMyBuddies(supabase, user.id),
    supabase
      .from("event_attendees")
      .select("events!inner ( id, title, starts_at )")
      .eq("profile_id", user.id)
      .in("status", ["asistire", "tal_vez"])
      .gt("events.starts_at", since)
      .overrideTypes<{ events: UpcomingEvent }[], { merge: false }>(),
    supabase
      .from("events")
      .select("id, title, starts_at")
      .eq("organizer_id", user.id)
      .gt("starts_at", since)
      .overrideTypes<UpcomingEvent[], { merge: false }>(),
  ]);

  const upcomingById = new Map<string, UpcomingEvent>();
  for (const row of attending ?? []) upcomingById.set(row.events.id, row.events);
  for (const event of organizing ?? []) upcomingById.set(event.id, event);
  const upcoming = [...upcomingById.values()]
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .slice(0, 8);

  const unreadByEvent = new Map(
    conversations.filter((c) => c.kind === "event" && c.event_id).map((c) => [c.event_id!, c.unread_count])
  );
  const withMessages = conversations.filter((c) => c.last_message_at);

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16">
      <ChatListAutoRefresh />
      <div className="mx-auto max-w-3xl">
        <PageHeader
          title={t.rich("title", { amber: AmberChunk })}
          subtitle={t("subtitle")}
          action={
            <Link
              href="/buddies/mapa"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-sm font-medium text-zinc-200 transition hover:border-emerald-400 hover:text-emerald-400"
            >
              📍 <span className="hidden sm:inline">{tSocial("mapLink")}</span>
            </Link>
          }
        />

        <section className="mb-10">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-amber-400">{t("friendsTitle")}</h2>
          {buddies.length > 0 ? (
            <BuddiesPresenceList buddies={buddies} layout="row" />
          ) : (
            <p className="text-sm text-zinc-400">
              {t("noFriends")}{" "}
              <Link href="/buddies" className="text-amber-400 hover:underline">
                {t("findFriends")}
              </Link>
            </p>
          )}
        </section>

        {upcoming.length > 0 && (
          <section className="mb-10">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-amber-400">{t("ridesTitle")}</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {upcoming.map((event) => (
                <li key={event.id}>
                  <Card href={`/chat/evento/${event.id}`} className="flex items-center gap-3 p-4">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-400/10 text-xl" aria-hidden>
                      🛼
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-white">{event.title}</span>
                      <span className="block truncate text-xs text-zinc-400">{formatEventDateTime(event.starts_at, locale)}</span>
                    </span>
                    <UnreadBadge count={unreadByEvent.get(event.id) ?? 0} />
                  </Card>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-amber-400">
            {t("conversationsTitle")}
          </h2>
          {withMessages.length === 0 ? (
            <EmptyState emoji="💬">
              <p>{t("noConversations")}</p>
            </EmptyState>
          ) : (
            <ul className="divide-y divide-zinc-800 overflow-hidden rounded-card border border-zinc-800 bg-zinc-900/60">
              {withMessages.map((c) => {
                const name =
                  c.kind === "direct"
                    ? c.other_display_name || c.other_username || t("unknownUser")
                    : c.event_title || t("eventChat");
                const preview = c.last_message_body
                  ? `${c.last_message_sender_id === user.id ? `${t("you")}: ` : ""}${c.last_message_body}`
                  : "";
                return (
                  <li key={c.id}>
                    <Link href={`/chat/${c.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-zinc-900">
                      {c.kind === "direct" ? (
                        <Avatar username={c.other_username ?? "?"} avatarUrl={c.other_avatar_url} size={44} />
                      ) : (
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-400/10 text-xl" aria-hidden>
                          🛼
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className={`truncate ${c.unread_count > 0 ? "font-bold text-white" : "font-medium text-zinc-200"}`}>
                            {name}
                          </span>
                          {c.last_message_at && (
                            <span className="shrink-0 text-[11px] text-zinc-500">
                              {formatRelativeTime(c.last_message_at, locale)}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 flex items-center justify-between gap-2">
                          <span className={`truncate text-sm ${c.unread_count > 0 ? "text-zinc-200" : "text-zinc-500"}`}>
                            {preview}
                          </span>
                          <UnreadBadge count={c.unread_count} />
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
