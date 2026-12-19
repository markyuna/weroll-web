// Archivo: components/group-card.tsx
// Tarjeta de grupo: banner generado (color estable por grupo, a partir de su
// id), escudo con iniciales, insignia "Miembro", ubicación, descripción,
// pila de avatares de miembros y próximas randonnées. Toda la tarjeta enlaza
// al grupo (sin enlaces anidados).
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { GroupCardData, GroupCardExtras } from "@/lib/groups";
import { getEventDateParts } from "@/lib/events";
import { Avatar } from "./avatar";

/** Paletas del banner: degradado, halo y anillo del escudo. */
const THEMES = [
  { banner: "from-amber-500/50 via-orange-600/30 to-rose-700/30", ring: "from-amber-300 to-orange-500", glow: "bg-amber-400/30" },
  { banner: "from-rose-500/45 via-fuchsia-600/30 to-violet-700/30", ring: "from-rose-300 to-fuchsia-500", glow: "bg-rose-400/30" },
  { banner: "from-violet-500/45 via-indigo-600/30 to-sky-700/30", ring: "from-violet-300 to-indigo-500", glow: "bg-violet-400/30" },
  { banner: "from-emerald-500/40 via-teal-600/30 to-cyan-700/30", ring: "from-emerald-300 to-teal-500", glow: "bg-emerald-400/30" },
  { banner: "from-sky-500/45 via-cyan-600/30 to-blue-700/30", ring: "from-sky-300 to-blue-500", glow: "bg-sky-400/30" },
] as const;

function themeFor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return THEMES[hash % THEMES.length];
}

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

export async function GroupCard({ group, extras }: { group: GroupCardData; extras?: GroupCardExtras }) {
  const t = await getTranslations("Grupos");
  const locale = await getLocale();
  const memberCount = group.member_count?.[0]?.count ?? 0;
  const location = [group.city, group.country].filter(Boolean).join(", ");
  const theme = themeFor(group.id);
  const monogram = initials(group.name);
  const members = extras?.members ?? [];
  const upcomingCount = extras?.upcomingCount ?? 0;
  const next = extras?.nextStartsAt ? getEventDateParts(extras.nextStartsAt, locale) : null;

  return (
    <Link
      href={`/grupos/${group.id}`}
      className="group/group relative flex h-full flex-col overflow-hidden rounded-card border border-zinc-800 bg-zinc-900/60 outline-none transition duration-300 ease-out-expo hover:-translate-y-1 hover:border-amber-400/50 hover:bg-zinc-900 hover:shadow-glow-soft focus-visible:border-amber-400 focus-visible:ring-2 focus-visible:ring-amber-400/40"
    >
      {/* ===== Banner generado ===== */}
      <div className="relative h-24 shrink-0 overflow-hidden">
        <div aria-hidden className={`absolute inset-0 bg-gradient-to-br ${theme.banner}`} />
        <div aria-hidden className="hero-grid absolute inset-0 opacity-60" />
        <div
          aria-hidden
          className={`absolute -right-8 -top-10 h-36 w-36 rounded-full ${theme.glow} blur-2xl transition-transform duration-700 ease-out-expo group-hover/group:-translate-x-6 group-hover/group:translate-y-3`}
        />
        {/* Iniciales gigantes como marca de agua. */}
        <span
          aria-hidden
          className="font-display absolute -bottom-6 right-3 select-none text-8xl leading-none text-white/[0.07] transition-transform duration-700 ease-out-expo group-hover/group:-translate-y-1 group-hover/group:scale-105"
        >
          {monogram}
        </span>
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-zinc-900/90 via-transparent to-transparent" />

        {extras?.isMember && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-zinc-950/70 px-2.5 py-1 text-xs font-semibold text-emerald-300 shadow-lg shadow-black/30 backdrop-blur-md">
            <span aria-hidden>✓</span>
            {t("memberBadge")}
          </span>
        )}
      </div>

      {/* ===== Cuerpo ===== */}
      <div className="relative flex flex-1 flex-col px-5 pb-4">
        {/* Escudo con iniciales, montado sobre el banner. */}
        <div
          aria-hidden
          className={`-mt-8 h-16 w-16 rounded-2xl bg-gradient-to-br ${theme.ring} p-[2px] shadow-xl shadow-black/40 transition-transform duration-500 ease-out-expo group-hover/group:-rotate-3 group-hover/group:scale-105`}
        >
          <div className="flex h-full w-full items-center justify-center rounded-[14px] bg-zinc-950">
            <span className="font-display text-2xl tracking-wide text-white">{monogram}</span>
          </div>
        </div>

        <h3 className="mt-3 text-xl font-bold leading-tight text-white transition-colors duration-300 group-hover/group:text-amber-200">
          {group.name}
        </h3>
        {location && (
          <p className="mt-1 inline-flex items-center gap-1 text-sm text-zinc-400">
            <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 text-amber-400" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M8 14.25s4.75-4.1 4.75-7.6a4.75 4.75 0 1 0-9.5 0c0 3.5 4.75 7.6 4.75 7.6Z" strokeLinejoin="round" />
              <circle cx="8" cy="6.5" r="1.6" />
            </svg>
            <span className="truncate">{location}</span>
          </p>
        )}
        {group.description && (
          <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-zinc-400">{group.description}</p>
        )}

        {/* Estadísticas */}
        <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
          <div className="flex min-w-0 items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2">
            {members.length > 0 ? (
              <span className="flex shrink-0 -space-x-2">
                {members.slice(0, 3).map((m) => (
                  <Avatar key={m.username} username={m.username} avatarUrl={m.avatar_url} size={22} className="ring-2 ring-zinc-900" />
                ))}
              </span>
            ) : (
              <span aria-hidden className="text-base">👥</span>
            )}
            <span className="truncate text-sm font-semibold text-zinc-200">
              {t("memberCount", { count: memberCount })}
            </span>
          </div>

          <div
            className={`flex min-w-0 flex-col justify-center rounded-xl border px-3 py-2 ${
              upcomingCount > 0 ? "border-amber-400/25 bg-amber-400/[0.07]" : "border-zinc-800 bg-zinc-950/40"
            }`}
          >
            <span
              className={`flex items-center gap-1.5 truncate text-sm font-semibold ${
                upcomingCount > 0 ? "text-amber-300" : "text-zinc-500"
              }`}
            >
              {upcomingCount > 0 && (
                <span className="relative flex h-1.5 w-1.5 shrink-0" aria-hidden>
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-70" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-amber-400" />
                </span>
              )}
              {upcomingCount > 0 ? t("upcomingCount", { count: upcomingCount }) : t("noUpcoming")}
            </span>
            {next && (
              <span className="truncate text-[11px] text-zinc-400">
                {t("nextEvent", { date: `${next.weekday} ${next.day} ${next.month}` })}
              </span>
            )}
          </div>
        </div>

        {/* Pie con llamada a la acción */}
        <div className="mt-4 flex items-center justify-between border-t border-zinc-800/80 pt-3 text-sm font-semibold text-zinc-300 transition-colors duration-300 group-hover/group:text-amber-300">
          {t("viewGroup")}
          <span
            aria-hidden
            className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-700 transition duration-300 ease-out-expo group-hover/group:translate-x-1 group-hover/group:border-amber-400/60 group-hover/group:bg-amber-400/10"
          >
            →
          </span>
        </div>
      </div>
    </Link>
  );
}
