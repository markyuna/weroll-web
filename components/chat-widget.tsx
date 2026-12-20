// Archivo: components/chat-widget.tsx
// Client component: el chat como burbuja flotante abajo a la derecha (estilo
// chatbot). Al tocarla abre un panel con la bandeja (amigos en línea,
// chats de tus randonnées, conversaciones) y las conversaciones se abren
// dentro del mismo panel. En móvil el panel ocupa toda la pantalla.
// El globo de no leídos llega del header (servidor) y se mantiene al día
// con Realtime. En /chat (pantalla completa) la burbuja no se muestra.
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatEventDateTime } from "@/lib/events";
import { formatRelativeTime } from "@/lib/relative-time";
import {
  getConversation,
  getConversationParticipants,
  getMessages,
  getMyConversations,
  type ChatMessage,
  type ChatProfile,
  type ConversationRow,
  type ConversationSummary,
} from "@/lib/chat";
import { getMyBuddies, getRelationshipsWith, type BuddyProfile, type BuddyRelationship } from "@/lib/buddy-requests";
import { Avatar } from "./avatar";
import { BuddiesPresenceList } from "./buddies-presence-list";
import { ChatRoom } from "./chat-room";

type View = { type: "inbox" } | { type: "conversation"; id: string };
type UpcomingEvent = { id: string; title: string; starts_at: string };

function ChatIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className} aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8.625 9.75a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM2.25 12.76c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.184-4.183a1.14 1.14 0 0 1 .778-.332 48.294 48.294 0 0 0 5.83-.498c1.585-.233 2.708-1.626 2.708-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z"
      />
    </svg>
  );
}

export function ChatWidget({ userId, initialUnread }: { userId: string; initialUnread: number }) {
  const t = useTranslations("Chat");
  const pathname = usePathname();
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>({ type: "inbox" });
  const [unread, setUnread] = useState(initialUnread);
  const [inboxVersion, setInboxVersion] = useState(0);
  const [openError, setOpenError] = useState(false);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // El header vuelve a pasar el contador tras cada router.refresh().
  const [serverUnread, setServerUnread] = useState(initialUnread);
  if (serverUnread !== initialUnread) {
    setServerUnread(initialUnread);
    setUnread(initialUnread);
  }

  // Navegar a otra página (p. ej. un perfil desde el chat) cierra el panel.
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setOpen(false);
  }

  const refreshUnread = useCallback(() => {
    supabase.rpc("unread_conversations_count").then(({ data }) => {
      if (typeof data === "number") setUnread(data);
    });
  }, [supabase]);

  // Mensajes nuevos en cualquiera de mis conversaciones (la RLS filtra).
  useEffect(() => {
    const channel = supabase
      .channel("chat-widget")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (payload) => {
        if ((payload.new as ChatMessage).sender_id === userId) return;
        if (refreshTimer.current) clearTimeout(refreshTimer.current);
        refreshTimer.current = setTimeout(() => {
          refreshUnread();
          setInboxVersion((v) => v + 1);
        }, 600);
      })
      .subscribe();
    return () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      supabase.removeChannel(channel);
    };
  }, [supabase, userId, refreshUnread]);

  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  async function openWith(rpc: "get_or_create_direct_conversation" | "get_or_create_event_conversation", args: Record<string, string>) {
    setOpenError(false);
    const { data, error } = await supabase.rpc(rpc, args);
    if (error || typeof data !== "string") {
      setOpenError(true);
      return;
    }
    setView({ type: "conversation", id: data });
  }

  const openDirect = (user: { id: string }) => openWith("get_or_create_direct_conversation", { p_other: user.id });
  const openEvent = (eventId: string) => openWith("get_or_create_event_conversation", { p_event_id: eventId });

  function backToInbox() {
    setView({ type: "inbox" });
    setInboxVersion((v) => v + 1);
    refreshUnread();
  }

  // La página /chat ya es el chat a pantalla completa.
  if (pathname === "/chat" || pathname.startsWith("/chat/")) return null;

  return (
    <>
      {open && (
        // Velo semitransparente: la app sigue viéndose detrás; tocarlo cierra.
        <div aria-hidden className="chat-backdrop fixed inset-0 z-[1049]" onClick={() => setOpen(false)} />
      )}
      {open && (
        <div
          role="dialog"
          aria-label={t("metaTitle")}
          className="chat-glass fixed inset-x-2 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] top-[calc(0.5rem+env(safe-area-inset-top))] z-[1050] flex flex-col rounded-3xl sm:inset-auto sm:bottom-[calc(10rem+env(safe-area-inset-bottom))] sm:right-4 sm:h-[min(640px,calc(100dvh-13rem))] sm:w-[400px] md:bottom-24 md:h-[min(640px,calc(100dvh-8rem))]"
        >
          <div className="chat-aurora" aria-hidden />
          <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
            <p className="flex items-center gap-2.5 font-display text-xl uppercase tracking-tight">
              <span className="bg-gradient-live flex h-8 w-8 items-center justify-center rounded-full text-zinc-950 shadow-[0_4px_16px_-4px_rgb(249_115_22/0.7)]">
                <ChatIcon className="h-[18px] w-[18px]" />
              </span>
              <span className="text-gradient-brand">{t("metaTitle")}</span>
            </p>
            <div className="flex items-center gap-1">
              <Link
                href={view.type === "conversation" ? `/chat/${view.id}` : "/chat"}
                aria-label={t("openFullPage")}
                title={t("openFullPage")}
                className="rounded-full px-2.5 py-1 text-zinc-300 transition hover:bg-white/10 hover:text-amber-300"
              >
                ⤢
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("widgetClose")}
                className="rounded-full px-2.5 py-1 text-lg text-zinc-300 transition hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </div>
          </div>

          {openError && <p className="border-b border-white/10 px-4 py-2 text-xs text-red-400">{t("openError")}</p>}

          <div className="min-h-0 flex-1">
            {view.type === "inbox" ? (
              <WidgetInbox
                key={inboxVersion}
                userId={userId}
                onOpenConversation={(id) => setView({ type: "conversation", id })}
                onOpenDirect={openDirect}
                onOpenEvent={openEvent}
              />
            ) : (
              <WidgetConversation
                key={view.id}
                conversationId={view.id}
                userId={userId}
                onBack={backToInbox}
                onOpenDirect={openDirect}
              />
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? t("widgetClose") : unread > 0 ? `${t("widgetOpen")} (${unread})` : t("widgetOpen")}
        className={`chat-launcher bg-gradient-live fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-[1050] md:bottom-4 h-14 w-14 items-center justify-center rounded-full text-zinc-950 transition duration-300 hover:scale-110 active:scale-95 ${
          open ? "hidden sm:flex" : "flex"
        } ${!open && unread > 0 ? "chat-launcher-alert" : ""}`}
      >
        {open ? <span className="text-xl font-bold">✕</span> : <ChatIcon className="h-7 w-7" />}
        {!open && unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-zinc-950 bg-red-500 px-1 text-[11px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
    </>
  );
}

function WidgetInbox({
  userId,
  onOpenConversation,
  onOpenDirect,
  onOpenEvent,
}: {
  userId: string;
  onOpenConversation: (id: string) => void;
  onOpenDirect: (user: BuddyProfile) => void;
  onOpenEvent: (eventId: string) => void;
}) {
  const t = useTranslations("Chat");
  const tSocial = useTranslations("Social");
  const locale = useLocale();
  const supabase = useMemo(() => createClient(), []);
  const [data, setData] = useState<{
    conversations: ConversationSummary[];
    buddies: BuddyProfile[];
    upcoming: UpcomingEvent[];
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Randonnées "vivas": futuras y de las últimas 12 h.
    const since = new Date(new Date().getTime() - 12 * 3_600_000).toISOString();
    Promise.all([
      getMyConversations(supabase),
      getMyBuddies(supabase, userId),
      supabase
        .from("event_attendees")
        .select("events!inner ( id, title, starts_at )")
        .eq("profile_id", userId)
        .in("status", ["asistire", "tal_vez"])
        .gt("events.starts_at", since)
        .overrideTypes<{ events: UpcomingEvent }[], { merge: false }>(),
      supabase
        .from("events")
        .select("id, title, starts_at")
        .eq("organizer_id", userId)
        .gt("starts_at", since)
        .overrideTypes<UpcomingEvent[], { merge: false }>(),
    ]).then(([conversations, buddies, attending, organizing]) => {
      if (cancelled) return;
      const byId = new Map<string, UpcomingEvent>();
      for (const row of attending.data ?? []) byId.set(row.events.id, row.events);
      for (const event of organizing.data ?? []) byId.set(event.id, event);
      const upcoming = [...byId.values()].sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 5);
      setData({ conversations, buddies, upcoming });
    });
    return () => {
      cancelled = true;
    };
  }, [supabase, userId]);

  if (!data) {
    return (
      <div className="space-y-3 p-4" aria-busy>
        <div className="flex gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-12 w-12 rounded-full" />
          ))}
        </div>
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="skeleton h-14 rounded-xl" />
        ))}
      </div>
    );
  }

  const unreadByEvent = new Map(
    data.conversations.filter((c) => c.kind === "event" && c.event_id).map((c) => [c.event_id!, c.unread_count])
  );
  const withMessages = data.conversations.filter((c) => c.last_message_at);
  const sectionTitle = "mb-2 text-xs font-semibold uppercase tracking-wide text-amber-400";

  return (
    <div className="h-full space-y-5 overflow-y-auto p-4">
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className={sectionTitle.replace("mb-2 ", "")}>{t("friendsTitle")}</h2>
          <Link href="/buddies/mapa" className="text-xs font-medium text-emerald-400 hover:underline">
            📍 {tSocial("mapLink")}
          </Link>
        </div>
        {data.buddies.length > 0 ? (
          <BuddiesPresenceList buddies={data.buddies} layout="row" onSelect={onOpenDirect} />
        ) : (
          <p className="text-sm text-zinc-400">
            {t("noFriends")}{" "}
            <Link href="/buddies" className="text-amber-400 hover:underline">
              {t("findFriends")}
            </Link>
          </p>
        )}
      </section>

      {data.upcoming.length > 0 && (
        <section>
          <h2 className={sectionTitle}>{t("ridesTitle")}</h2>
          <ul className="space-y-2">
            {data.upcoming.map((event) => (
              <li key={event.id}>
                <button
                  type="button"
                  onClick={() => onOpenEvent(event.id)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-left transition hover:border-amber-400/40 hover:bg-white/[0.08]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-400/10" aria-hidden>
                    🛼
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-white">{event.title}</span>
                    <span className="block truncate text-xs text-zinc-400">{formatEventDateTime(event.starts_at, locale)}</span>
                  </span>
                  <WidgetBadge count={unreadByEvent.get(event.id) ?? 0} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className={sectionTitle}>{t("conversationsTitle")}</h2>
        {withMessages.length === 0 ? (
          <p className="text-sm text-zinc-400">{t("noConversations")}</p>
        ) : (
          <ul className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
            {withMessages.map((c) => {
              const name =
                c.kind === "direct"
                  ? c.other_display_name || c.other_username || t("unknownUser")
                  : c.event_title || t("eventChat");
              const preview = c.last_message_body
                ? `${c.last_message_sender_id === userId ? `${t("you")}: ` : ""}${c.last_message_body}`
                : "";
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => onOpenConversation(c.id)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-white/[0.07]"
                  >
                    {c.kind === "direct" ? (
                      <Avatar username={c.other_username ?? "?"} avatarUrl={c.other_avatar_url} size={38} />
                    ) : (
                      <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-amber-400/10" aria-hidden>
                        🛼
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={`truncate text-sm ${c.unread_count > 0 ? "font-bold text-white" : "font-medium text-zinc-200"}`}>
                          {name}
                        </span>
                        {c.last_message_at && (
                          <span className="shrink-0 text-[10px] text-zinc-500">{formatRelativeTime(c.last_message_at, locale)}</span>
                        )}
                      </span>
                      <span className="mt-0.5 flex items-center justify-between gap-2">
                        <span className={`truncate text-xs ${c.unread_count > 0 ? "text-zinc-200" : "text-zinc-500"}`}>{preview}</span>
                        <WidgetBadge count={c.unread_count} />
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function WidgetBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="bg-gradient-live inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-zinc-950">
      {count > 99 ? "99+" : count}
    </span>
  );
}

type LoadedConversation = {
  conversation: ConversationRow;
  participants: ChatProfile[];
  messages: ChatMessage[];
  relationships: Record<string, BuddyRelationship["state"]>;
  event: UpcomingEvent | null;
};

function WidgetConversation({
  conversationId,
  userId,
  onBack,
  onOpenDirect,
}: {
  conversationId: string;
  userId: string;
  onBack: () => void;
  onOpenDirect: (user: ChatProfile) => void;
}) {
  const t = useTranslations("Chat");
  const locale = useLocale();
  const supabase = useMemo(() => createClient(), []);
  const [loaded, setLoaded] = useState<LoadedConversation | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const conversation = await getConversation(supabase, conversationId);
      if (!conversation) {
        if (!cancelled) setFailed(true);
        return;
      }
      const [participants, messages, event] = await Promise.all([
        getConversationParticipants(supabase, conversation),
        getMessages(supabase, conversation.id),
        conversation.kind === "event" && conversation.event_id
          ? supabase
              .from("events")
              .select("id, title, starts_at")
              .eq("id", conversation.event_id)
              .maybeSingle()
              .then(({ data }) => data as UpcomingEvent | null)
          : Promise.resolve(null),
      ]);
      const relationships = await getRelationshipsWith(
        supabase,
        userId,
        participants.map((p) => p.id)
      );
      if (!cancelled) setLoaded({ conversation, participants, messages, relationships, event });
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, conversationId, userId]);

  if (failed) {
    return (
      <div className="p-4">
        <button type="button" onClick={onBack} className="text-sm text-amber-400 hover:underline">
          ← {t("back")}
        </button>
        <p className="mt-4 text-sm text-red-400">{t("openError")}</p>
      </div>
    );
  }

  if (!loaded) {
    return (
      <div className="space-y-3 p-4" aria-busy>
        <div className="skeleton h-10 w-2/3 rounded-2xl" />
        <div className="skeleton ml-auto h-10 w-1/2 rounded-2xl" />
        <div className="skeleton h-10 w-3/5 rounded-2xl" />
      </div>
    );
  }

  const { conversation, participants, messages, relationships, event } = loaded;
  const other = conversation.kind === "direct" ? participants.find((p) => p.id !== userId) ?? null : null;
  const canSend = conversation.kind === "event" || (other !== null && relationships[other.id] === "buddies");
  const title =
    conversation.kind === "direct"
      ? other
        ? other.display_name || other.username
        : t("unknownUser")
      : event?.title ?? t("eventChat");

  return (
    <ChatRoom
      variant="widget"
      conversationId={conversation.id}
      userId={userId}
      kind={conversation.kind}
      title={title}
      subtitle={event ? formatEventDateTime(event.starts_at, locale) : null}
      titleHref={conversation.kind === "direct" ? (other ? `/u/${other.username}` : null) : event ? `/eventos/${event.id}` : null}
      onBack={onBack}
      onOpenDirect={onOpenDirect}
      participants={participants}
      relationships={relationships}
      initialMessages={messages}
      canSend={canSend}
    />
  );
}
