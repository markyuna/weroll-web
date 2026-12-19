// Archivo: components/buddies-presence-list.tsx
// Client component: mis buddies con su estado en línea (en línea primero),
// cada uno con acceso directo a su chat. El estado se refresca solo.
"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatRelativeTime } from "@/lib/relative-time";
import type { BuddyProfile } from "@/lib/buddy-requests";
import { Avatar } from "./avatar";
import { WithOnlineDot } from "./online-dot";
import { usePresence } from "./use-presence";

export function BuddiesPresenceList({
  buddies,
  layout = "row",
  onSelect,
}: {
  buddies: BuddyProfile[];
  /** row: tira horizontal de avatares; list: filas con estado y botón. */
  layout?: "row" | "list";
  /** Solo en "row": en vez de navegar al chat, avisa (widget flotante). */
  onSelect?: (buddy: BuddyProfile) => void;
}) {
  const t = useTranslations("Social");
  const locale = useLocale();
  const presence = usePresence(buddies.map((b) => b.id));

  const sorted = [...buddies].sort((a, b) => {
    const ao = presence.get(a.id)?.isOnline ? 1 : 0;
    const bo = presence.get(b.id)?.isOnline ? 1 : 0;
    return bo - ao || a.username.localeCompare(b.username);
  });
  const onlineCount = buddies.filter((b) => presence.get(b.id)?.isOnline).length;

  function statusText(id: string): string {
    const info = presence.get(id);
    if (info?.isOnline) return t("online");
    if (info?.lastSeenAt) return t("lastSeen", { time: formatRelativeTime(info.lastSeenAt, locale) });
    return t("offline");
  }

  if (layout === "row") {
    return (
      <div>
        <p className="mb-3 text-xs text-zinc-400">
          <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-emerald-400" aria-hidden />
          {t("onlineCount", { count: onlineCount, total: buddies.length })}
        </p>
        <ul className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
          {sorted.map((buddy) => {
            const online = presence.get(buddy.id)?.isOnline ?? false;
            const content = (
              <>
                  <WithOnlineDot online={online} label={statusText(buddy.id)} dotSize={14}>
                    <Avatar
                      username={buddy.username}
                      avatarUrl={buddy.avatar_url}
                      size={52}
                      className={`transition group-hover:ring-2 group-hover:ring-amber-400 ${online ? "" : "opacity-60"}`}
                    />
                  </WithOnlineDot>
                  <span className="w-full truncate text-xs text-zinc-300 group-hover:text-amber-400">
                    {buddy.display_name || buddy.username}
                  </span>
              </>
            );
            const itemClass = "group flex w-16 flex-col items-center gap-1.5 text-center";
            return (
              <li key={buddy.id} className="shrink-0">
                {onSelect ? (
                  <button type="button" onClick={() => onSelect(buddy)} className={itemClass} title={statusText(buddy.id)}>
                    {content}
                  </button>
                ) : (
                  <Link href={`/chat/directo/${buddy.username}`} className={itemClass} title={statusText(buddy.id)}>
                    {content}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {sorted.map((buddy) => {
        const online = presence.get(buddy.id)?.isOnline ?? false;
        return (
          <li
            key={buddy.id}
            className="flex items-center gap-3 rounded-card border border-zinc-800 bg-zinc-900/60 p-4 transition hover:border-amber-400/50"
          >
            <Link href={`/u/${buddy.username}`} className="flex min-w-0 flex-1 items-center gap-3">
              <WithOnlineDot online={online} label={statusText(buddy.id)} dotSize={14}>
                <Avatar username={buddy.username} avatarUrl={buddy.avatar_url} size={48} />
              </WithOnlineDot>
              <div className="min-w-0">
                <p className="truncate font-semibold text-white">{buddy.display_name || buddy.username}</p>
                <p className={`truncate text-sm ${online ? "text-emerald-400" : "text-zinc-400"}`}>
                  {statusText(buddy.id)}
                </p>
              </div>
            </Link>
            <Link
              href={`/chat/directo/${buddy.username}`}
              aria-label={t("messageTo", { name: buddy.display_name || buddy.username })}
              className="shrink-0 rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-200 transition hover:border-emerald-400 hover:text-emerald-400"
            >
              💬
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
