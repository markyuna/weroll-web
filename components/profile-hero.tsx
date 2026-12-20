// Archivo: components/profile-hero.tsx
// Piezas compartidas de /perfil y /u/[username]: cabecera con banner
// generado (color estable por username), avatar con anillo y nivel, chips
// de ubicación/estilo/Instagram y hueco para acciones; franja de
// estadísticas; título de sección; y fila de randonnée con talón de fecha.
import { getLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { bannerThemeFor } from "@/lib/banner-theme";
import { getEventDateParts } from "@/lib/events";
import { instagramUrl } from "@/lib/instagram";
import { Avatar } from "./avatar";

export function ProfileHero({
  username,
  displayName,
  avatarUrl,
  levelLabel,
  location,
  tags,
  instagramHandle,
  bio,
  children,
}: {
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  /** Texto corto del nivel para la insignia del avatar ("Nv. 4"). */
  levelLabel: string;
  location: string | null;
  tags: string[];
  instagramHandle: string | null;
  bio?: string | null;
  /** Acciones (buddy, mensaje, editar…). */
  children?: React.ReactNode;
}) {
  const theme = bannerThemeFor(username);
  const name = displayName || username;

  return (
    <section className="animate-fade-up relative overflow-hidden rounded-card border border-zinc-800 bg-zinc-900/60 shadow-2xl shadow-black/40">
      {/* ===== Banner generado ===== */}
      <div className="relative h-32 overflow-hidden sm:h-40">
        <div aria-hidden className={`absolute inset-0 bg-gradient-to-br ${theme.banner}`} />
        <div aria-hidden className="hero-grid absolute inset-0 opacity-60" />
        <div aria-hidden className={`absolute -right-10 -top-12 h-44 w-44 rounded-full ${theme.glow} blur-3xl`} />
        <div aria-hidden className={`absolute -left-12 bottom-0 h-32 w-32 rounded-full ${theme.glow} opacity-60 blur-3xl`} />
        <span
          aria-hidden
          className="font-display absolute -bottom-8 right-4 select-none text-[8rem] uppercase leading-none text-white/[0.06]"
        >
          {username.slice(0, 2)}
        </span>
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-zinc-900/95 via-zinc-900/10 to-transparent" />
      </div>

      {/* ===== Cuerpo ===== */}
      <div className="relative px-5 pb-6 sm:px-6">
        <div className="-mt-14 flex items-end justify-between gap-3">
          <div className="relative shrink-0">
            <div className={`rounded-full bg-gradient-to-br ${theme.ring} p-[3px] shadow-xl shadow-black/50`}>
              <Avatar username={username} avatarUrl={avatarUrl} size={100} className="ring-4 ring-zinc-900" />
            </div>
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-zinc-900 bg-gradient-to-r from-amber-300 to-orange-500 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-zinc-950 shadow-lg shadow-orange-500/30">
              {levelLabel}
            </span>
          </div>
        </div>

        <h1 className="font-display mt-4 text-4xl uppercase leading-[0.95] tracking-tight text-white sm:text-5xl">
          {name}
        </h1>
        <p className="mt-1 text-zinc-400">@{username}</p>

        {(location || tags.length > 0 || instagramHandle) && (
          <ul className="mt-4 flex flex-wrap gap-2">
            {location && (
              <li className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700/80 bg-zinc-950/50 px-3 py-1 text-sm text-zinc-300">
                <PinIcon />
                {location}
              </li>
            )}
            {tags.map((tag) => (
              <li
                key={tag}
                className="inline-flex items-center rounded-full border border-amber-400/25 bg-amber-400/[0.07] px-3 py-1 text-sm text-amber-200"
              >
                {tag}
              </li>
            ))}
            {instagramHandle && (
              <li>
                <a
                  href={instagramUrl(instagramHandle)}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="inline-flex items-center gap-1.5 rounded-full border border-pink-400/30 bg-gradient-to-r from-pink-500/10 via-fuchsia-500/10 to-amber-400/10 px-3 py-1 text-sm text-pink-200 transition hover:border-pink-300/60 hover:text-white"
                >
                  <InstagramIcon />@{instagramHandle}
                </a>
              </li>
            )}
          </ul>
        )}

        {bio && (
          <p className="mt-5 border-l-2 border-amber-400/50 pl-4 leading-relaxed text-zinc-200 whitespace-pre-line">
            {bio}
          </p>
        )}

        {children && <div className="mt-5 flex flex-wrap items-center gap-2">{children}</div>}
      </div>
    </section>
  );
}

export function ProfileStats({ items }: { items: { label: string; value: string; hint?: string }[] }) {
  return (
    <dl className="animate-fade-up grid grid-cols-2 gap-px overflow-hidden rounded-card border border-zinc-800 bg-zinc-800 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="relative bg-zinc-900/95 px-4 py-4">
          <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">{item.label}</dt>
          <dd className="font-display mt-1 text-2xl uppercase leading-none text-white sm:text-3xl">
            {item.value}
            {item.hint && <span className="ml-1 font-sans text-xs normal-case text-zinc-500">{item.hint}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function ProfileSectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-amber-400">{children}</h2>
      <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-amber-400/30 to-transparent" />
      {aside}
    </div>
  );
}

/** Fila de randonnée: talón de fecha tipo ticket, título, hora y estado. */
export async function ProfileRideRow({
  id,
  title,
  startsAt,
  badge,
}: {
  id: string;
  title: string;
  startsAt: string;
  badge?: { label: string; className: string };
}) {
  const locale = await getLocale();
  const d = getEventDateParts(startsAt, locale);

  return (
    <Link
      href={`/eventos/${id}`}
      className="group/ride flex items-stretch overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/70 transition duration-300 ease-out-expo hover:-translate-y-0.5 hover:border-amber-400/50 hover:shadow-glow-soft"
    >
      <div className="flex w-16 shrink-0 flex-col items-center justify-center border-r border-dashed border-zinc-700 bg-gradient-to-b from-amber-400/15 to-orange-500/5 py-3">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">{d.weekday}</span>
        <span className="font-display text-2xl leading-none text-white">{d.day}</span>
        <span className="text-[10px] uppercase tracking-wider text-zinc-400">{d.month}</span>
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate font-medium text-white transition group-hover/ride:text-amber-200">{title}</p>
          <p className="text-sm text-zinc-400">{d.time}</p>
        </div>
        {badge ? (
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${badge.className}`}>
            {badge.label}
          </span>
        ) : (
          <span
            aria-hidden
            className="shrink-0 text-zinc-600 transition duration-300 group-hover/ride:translate-x-1 group-hover/ride:text-amber-300"
          >
            →
          </span>
        )}
      </div>
    </Link>
  );
}

function PinIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5 text-amber-400" aria-hidden>
      <path
        fillRule="evenodd"
        d="m9.69 18.933.003.001C9.89 19.02 10 19 10 19s.11.02.308-.066l.002-.001.006-.003.018-.008a5.741 5.741 0 0 0 .281-.14c.186-.096.446-.24.757-.433.62-.384 1.445-.966 2.274-1.765C15.302 14.988 17 12.493 17 9A7 7 0 1 0 3 9c0 3.492 1.698 5.988 3.355 7.584a13.731 13.731 0 0 0 2.273 1.765 11.842 11.842 0 0 0 .976.544l.062.029.018.008.006.003ZM10 11.25a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-4 w-4" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.2" cy="6.8" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}
