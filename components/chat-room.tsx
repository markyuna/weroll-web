// Archivo: components/chat-room.tsx
// Client component: una conversación (chat directo entre buddies o chat de
// una randonnée). Mensajes en tiempo real con Supabase Realtime (INSERT en
// messages filtrado por conversation_id; la RLS decide quién los recibe),
// envío optimista, "cargar anteriores", marcado como leído y, en los chats
// de randonnée, la lista de participantes con su estado en línea y el
// botón para pedirles ser buddies.
"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatRelativeTime } from "@/lib/relative-time";
import { getMessages, MESSAGE_MAX_LENGTH, MESSAGES_PAGE_SIZE, type ChatMessage, type ChatProfile } from "@/lib/chat";
import type { BuddyRelationship } from "@/lib/buddy-requests";
import { acceptBuddyRequest, sendBuddyRequest } from "@/app/[locale]/buddies/actions";
import { Avatar } from "./avatar";
import { WithOnlineDot } from "./online-dot";
import { usePresence } from "./use-presence";

type Relationship = BuddyRelationship["state"];

// Marcar como leído periódicamente con el chat abierto evita, además, que
// el servidor genere avisos/push de mensajes que ya estás viendo (el
// trigger no avisa a quien leyó hace menos de 1 minuto).
const READ_HEARTBEAT_MS = 40_000;

type PendingMessage = ChatMessage & { pending?: boolean; failed?: boolean };

// Ids locales de los mensajes optimistas (crypto.randomUUID solo existe en
// contextos seguros, y en local se prueba a menudo por http desde el móvil).
let tempSeq = 0;
function nextTempId(): string {
  tempSeq += 1;
  return `temp-${tempSeq}`;
}

function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function ChatRoom({
  conversationId,
  userId,
  kind,
  title,
  subtitle,
  titleHref,
  backHref,
  onBack,
  onOpenDirect,
  variant = "page",
  participants,
  relationships,
  initialMessages,
  canSend,
}: {
  conversationId: string;
  userId: string;
  kind: "direct" | "event";
  title: string;
  subtitle?: string | null;
  titleHref?: string | null;
  /** Página: enlace de vuelta. Widget: callback onBack. */
  backHref?: string;
  onBack?: () => void;
  /** En el widget, abre el chat directo con un buddy sin salir del panel. */
  onOpenDirect?: (user: ChatProfile) => void;
  variant?: "page" | "widget";
  participants: ChatProfile[];
  relationships: Record<string, Relationship>;
  initialMessages: ChatMessage[];
  canSend: boolean;
}) {
  const t = useTranslations("Chat");
  const tSocial = useTranslations("Social");
  const locale = useLocale();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [messages, setMessages] = useState<PendingMessage[]>(initialMessages);
  const [hasMore, setHasMore] = useState(initialMessages.length >= MESSAGES_PAGE_SIZE);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState("");
  const [showParticipants, setShowParticipants] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const restoreScroll = useRef<number | null>(null);

  const profileById = useMemo(() => new Map(participants.map((p) => [p.id, p])), [participants]);
  const others = useMemo(() => participants.filter((p) => p.id !== userId), [participants, userId]);
  const presence = usePresence(others.map((p) => p.id));
  const directOther = kind === "direct" ? others[0] ?? null : null;
  const onlineCount = others.filter((p) => presence.get(p.id)?.isOnline).length;

  const markRead = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    supabase.rpc("mark_conversation_read", { p_conversation_id: conversationId }).then(() => undefined);
  }, [supabase, conversationId]);

  // Al abrir: marcar como leído y refrescar el header (globos de chat y
  // notificaciones, que se calcularon en el servidor antes de leer).
  const openedFor = useRef<string | null>(null);
  useEffect(() => {
    if (openedFor.current === conversationId) return;
    openedFor.current = conversationId;
    supabase
      .rpc("mark_conversation_read", { p_conversation_id: conversationId })
      .then(({ error }) => {
        if (!error) router.refresh();
      });
  }, [supabase, conversationId, router]);

  // Realtime + leído
  useEffect(() => {
    const timer = setInterval(markRead, READ_HEARTBEAT_MS);
    document.addEventListener("visibilitychange", markRead);

    const channel = supabase
      .channel(`chat:${conversationId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` },
        (payload) => {
          const row = payload.new as ChatMessage;
          setMessages((prev) => {
            if (prev.some((m) => m.id === row.id)) return prev;
            return [...prev, row];
          });
          if (row.sender_id !== userId) markRead();
        }
      )
      .subscribe();

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", markRead);
      supabase.removeChannel(channel);
    };
  }, [supabase, conversationId, userId, markRead]);

  // Scroll: abajo del todo al llegar mensajes (si ya estabas abajo), y
  // mantener la posición al cargar anteriores.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (restoreScroll.current !== null) {
      el.scrollTop = el.scrollHeight - restoreScroll.current;
      restoreScroll.current = null;
      return;
    }
    if (stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  async function loadOlder() {
    const oldest = messages.find((m) => !m.pending);
    if (!oldest || loadingOlder) return;
    setLoadingOlder(true);
    const older = await getMessages(supabase, conversationId, oldest.created_at);
    const el = scrollRef.current;
    if (el) restoreScroll.current = el.scrollHeight - el.scrollTop;
    setMessages((prev) => [...older.filter((o) => !prev.some((m) => m.id === o.id)), ...prev]);
    setHasMore(older.length >= MESSAGES_PAGE_SIZE);
    setLoadingOlder(false);
  }

  async function send(body: string, retryId?: string) {
    const text = body.trim();
    if (!text || !canSend) return;
    const tempId = retryId ?? nextTempId();
    stickToBottom.current = true;
    setMessages((prev) => {
      const optimistic: PendingMessage = {
        id: tempId,
        conversation_id: conversationId,
        sender_id: userId,
        body: text,
        created_at: new Date().toISOString(),
        pending: true,
      };
      return retryId ? prev.map((m) => (m.id === retryId ? optimistic : m)) : [...prev, optimistic];
    });

    const { data, error } = await supabase
      .from("messages")
      .insert({ conversation_id: conversationId, sender_id: userId, body: text })
      .select("id, conversation_id, sender_id, body, created_at")
      .single()
      .overrideTypes<ChatMessage, { merge: false }>();

    setMessages((prev) => {
      if (error || !data) return prev.map((m) => (m.id === tempId ? { ...m, pending: false, failed: true } : m));
      // Realtime puede haber llegado antes que la respuesta del insert.
      const withoutTemp = prev.filter((m) => m.id !== tempId);
      return withoutTemp.some((m) => m.id === data.id) ? withoutTemp : [...withoutTemp, data];
    });
  }

  function submitDraft() {
    const text = draft;
    setDraft("");
    send(text);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    submitDraft();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submitDraft();
    }
  }

  const timeFormat = useMemo(
    () => new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }),
    [locale]
  );
  const dayFormat = useMemo(
    () => new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }),
    [locale]
  );

  const directStatus = directOther
    ? presence.get(directOther.id)?.isOnline
      ? tSocial("online")
      : presence.get(directOther.id)?.lastSeenAt
        ? tSocial("lastSeen", { time: formatRelativeTime(presence.get(directOther.id)!.lastSeenAt!, locale) })
        : tSocial("offline")
    : null;

  return (
    <div
      className={
        variant === "page" ? "mx-auto flex h-[calc(100dvh-5rem)] max-w-3xl flex-col px-4" : "flex h-full min-h-0 flex-col px-3"
      }
    >
      {/* Cabecera */}
      <div className="flex items-center gap-3 border-b border-white/10 py-3">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label={t("back")}
            className="rounded-lg px-2 py-1 text-xl text-amber-400 hover:bg-white/10"
          >
            ←
          </button>
        ) : (
          <Link href={backHref ?? "/chat"} aria-label={t("back")} className="rounded-lg px-2 py-1 text-xl text-amber-400 hover:bg-white/10">
            ←
          </Link>
        )}
        {directOther ? (
          <WithOnlineDot
            online={presence.get(directOther.id)?.isOnline ?? false}
            label={directStatus ?? ""}
          >
            <Avatar username={directOther.username} avatarUrl={directOther.avatar_url} size={40} />
          </WithOnlineDot>
        ) : (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-400/10 text-xl" aria-hidden>
            🛼
          </span>
        )}
        <div className="min-w-0 flex-1">
          {titleHref ? (
            <Link href={titleHref} className="block truncate font-semibold text-white hover:text-amber-400">
              {title}
            </Link>
          ) : (
            <p className="truncate font-semibold text-white">{title}</p>
          )}
          <p className="truncate text-xs text-zinc-400">
            {kind === "direct"
              ? directStatus
              : [subtitle, t("participantsOnline", { count: others.length + 1, online: onlineCount })]
                  .filter(Boolean)
                  .join(" · ")}
          </p>
        </div>
        {kind === "event" && (
          <button
            type="button"
            onClick={() => setShowParticipants((v) => !v)}
            aria-expanded={showParticipants}
            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-amber-400 hover:text-amber-400"
          >
            👥 {others.length + 1}
          </button>
        )}
      </div>

      {kind === "event" && showParticipants && (
        <ParticipantsPanel
          userId={userId}
          participants={participants}
          relationships={relationships}
          presence={presence}
          onOpenDirect={onOpenDirect}
        />
      )}

      {/* Mensajes */}
      <div ref={scrollRef} onScroll={handleScroll} className="min-h-0 flex-1 overflow-y-auto py-4" aria-live="polite">
        {hasMore && (
          <div className="mb-4 text-center">
            <button
              type="button"
              onClick={loadOlder}
              disabled={loadingOlder}
              className="rounded-full border border-white/15 px-3 py-1 text-xs text-zinc-300 transition hover:border-amber-400 hover:text-amber-400 disabled:opacity-50"
            >
              {loadingOlder ? t("loading") : t("loadOlder")}
            </button>
          </div>
        )}

        {messages.length === 0 && (
          <p className="mt-16 text-center text-sm text-zinc-500">
            {kind === "direct" ? t("emptyDirect") : t("emptyEvent")}
          </p>
        )}

        <ul className="space-y-1">
          {messages.map((message, i) => {
            const prev = messages[i - 1];
            const mine = message.sender_id === userId;
            const newDay = !prev || dayKey(prev.created_at) !== dayKey(message.created_at);
            const firstOfGroup =
              newDay ||
              prev.sender_id !== message.sender_id ||
              new Date(message.created_at).getTime() - new Date(prev.created_at).getTime() > 5 * 60_000;
            const sender = profileById.get(message.sender_id);
            const showSender = kind === "event" && !mine && firstOfGroup;

            return (
              <li key={message.id}>
                {newDay && (
                  <p className="mx-auto my-4 w-fit rounded-full bg-white/[0.06] px-3 py-1 text-center text-xs font-medium text-zinc-400 first-letter:uppercase">
                    {dayFormat.format(new Date(message.created_at))}
                  </p>
                )}
                <div className={`flex items-end gap-2 ${mine ? "justify-end" : "justify-start"} ${firstOfGroup ? "mt-3" : ""}`}>
                  {kind === "event" && !mine && (
                    <span className="w-7 shrink-0">
                      {firstOfGroup && sender && (
                        <Link href={`/u/${sender.username}`}>
                          <Avatar username={sender.username} avatarUrl={sender.avatar_url} size={28} />
                        </Link>
                      )}
                    </span>
                  )}
                  <div className={`max-w-[80%] ${mine ? "items-end" : "items-start"} flex flex-col`}>
                    {showSender && (
                      <span className="mb-0.5 ml-1 text-xs font-medium text-amber-400">
                        {sender ? sender.display_name || sender.username : t("formerParticipant")}
                      </span>
                    )}
                    <div
                      className={`whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                        mine
                          ? "rounded-br-md bg-[linear-gradient(135deg,#fbbf24,#f97316_65%,#ec4899)] text-zinc-950 shadow-[0_6px_18px_-8px_rgb(249_115_22/0.8)]"
                          : "rounded-bl-md border border-white/10 bg-white/[0.07] text-zinc-100"
                      } ${message.pending ? "opacity-60" : ""} ${message.failed ? "ring-1 ring-red-400" : ""}`}
                    >
                      {message.body}
                    </div>
                    <span className="mt-0.5 px-1 text-[11px] text-zinc-500">
                      {message.failed ? (
                        <button type="button" onClick={() => send(message.body, message.id)} className="text-red-400 hover:underline">
                          {t("sendFailed")}
                        </button>
                      ) : message.pending ? (
                        t("sending")
                      ) : (
                        timeFormat.format(new Date(message.created_at))
                      )}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Escribir */}
      {canSend ? (
        <form onSubmit={handleSubmit} className="flex items-end gap-2 border-t border-white/10 py-3">
          <label htmlFor="chat-input" className="sr-only">
            {t("inputLabel")}
          </label>
          <textarea
            id="chat-input"
            rows={1}
            value={draft}
            maxLength={MESSAGE_MAX_LENGTH}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t("inputPlaceholder")}
            className="max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-3xl border border-white/15 bg-white/[0.06] px-4 py-2.5 text-base text-white placeholder:text-zinc-500 transition focus:border-amber-400/60 focus:bg-white/[0.09] focus:outline-none focus:ring-2 focus:ring-amber-400/30 sm:text-sm"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label={t("send")}
            title={t("send")}
            className="bg-gradient-live flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-950 shadow-[0_6px_20px_-6px_rgb(249_115_22/0.8)] transition hover:scale-105 active:scale-95 disabled:scale-100 disabled:opacity-35 disabled:shadow-none"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 translate-x-px" aria-hidden>
              <path d="M3.478 2.404a.75.75 0 0 0-.926.941l2.432 7.905H13.5a.75.75 0 0 1 0 1.5H4.984l-2.432 7.905a.75.75 0 0 0 .926.94 60.519 60.519 0 0 0 18.445-8.986.75.75 0 0 0 0-1.218A60.517 60.517 0 0 0 3.478 2.404Z" />
            </svg>
          </button>
        </form>
      ) : (
        <p className="border-t border-white/10 py-4 text-center text-sm text-zinc-500">{t("cannotSend")}</p>
      )}
    </div>
  );
}

function ParticipantsPanel({
  userId,
  participants,
  relationships,
  presence,
  onOpenDirect,
}: {
  onOpenDirect?: (user: ChatProfile) => void;
  userId: string;
  participants: ChatProfile[];
  relationships: Record<string, Relationship>;
  presence: Map<string, { isOnline: boolean; lastSeenAt: string | null }>;
}) {
  const tSocial = useTranslations("Social");
  // En línea primero, luego por nombre.
  const sorted = [...participants].sort((a, b) => {
    const ao = a.id === userId || presence.get(a.id)?.isOnline ? 1 : 0;
    const bo = b.id === userId || presence.get(b.id)?.isOnline ? 1 : 0;
    return bo - ao || a.username.localeCompare(b.username);
  });

  return (
    <ul className="max-h-64 space-y-1 overflow-y-auto border-b border-white/10 py-2">
      {sorted.map((p) => {
        const me = p.id === userId;
        const online = me || (presence.get(p.id)?.isOnline ?? false);
        return (
          <li key={p.id} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-white/10">
            <Link href={`/u/${p.username}`} className="flex min-w-0 flex-1 items-center gap-3">
              <WithOnlineDot online={online} label={online ? tSocial("online") : tSocial("offline")} dotSize={10}>
                <Avatar username={p.username} avatarUrl={p.avatar_url} size={32} />
              </WithOnlineDot>
              <span className="min-w-0">
                <span className="block truncate text-sm text-zinc-100">
                  {p.display_name || p.username}
                  {me && <span className="text-zinc-500"> ({tSocial("you")})</span>}
                </span>
                <span className="block truncate text-xs text-zinc-500">@{p.username}</span>
              </span>
            </Link>
            {!me && (
              <ParticipantBuddyAction otherUser={p} initial={relationships[p.id] ?? "none"} onOpenDirect={onOpenDirect} />
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ParticipantBuddyAction({
  otherUser,
  initial,
  onOpenDirect,
}: {
  otherUser: ChatProfile;
  initial: Relationship;
  onOpenDirect?: (user: ChatProfile) => void;
}) {
  const t = useTranslations("BuddyButton");
  const tSocial = useTranslations("Social");
  const [state, setState] = useState<Relationship>(initial);
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function run(action: () => Promise<{ error?: string }>, next: Relationship) {
    setFailed(false);
    startTransition(async () => {
      const result = await action();
      if (result.error) setFailed(true);
      else setState(next);
    });
  }

  const small = "shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition disabled:opacity-50";

  if (state === "buddies") {
    if (onOpenDirect) {
      return (
        <button
          type="button"
          onClick={() => onOpenDirect(otherUser)}
          className={`${small} border border-white/15 text-zinc-200 hover:border-emerald-400 hover:text-emerald-400`}
        >
          💬 {tSocial("message")}
        </button>
      );
    }
    return (
      <Link href={`/chat/directo/${otherUser.username}`} className={`${small} border border-white/15 text-zinc-200 hover:border-emerald-400 hover:text-emerald-400`}>
        💬 {tSocial("message")}
      </Link>
    );
  }
  if (state === "sent") {
    return <span className={`${small} border border-white/10 text-zinc-500`}>{t("sent")}</span>;
  }
  if (state === "received") {
    return (
      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => acceptBuddyRequest(otherUser.id), "buddies")}
        className={`${small} bg-gradient-brand text-zinc-950`}
      >
        {failed ? tSocial("retry") : t("accept")}
      </button>
    );
  }
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => run(() => sendBuddyRequest(otherUser.id), "sent")}
      className={`${small} bg-gradient-brand text-zinc-950`}
    >
      {failed ? tSocial("retry") : `+ ${t("add")}`}
    </button>
  );
}
