// Archivo: components/event-card.tsx
// Tarjeta de evento compartida entre /eventos, la landing y la página de grupo.
// Diseño "ticket": talón con la fecha a la izquierda (separado por una línea
// perforada y muescas) y el detalle a la derecha.
// Toda la tarjeta es clicable: el título es un enlace "estirado" (su ::after
// cubre la tarjeta) y los enlaces secundarios (grupo, organizador, historias)
// quedan por encima con `relative z-10`, así nunca se anidan dos <a>.
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getEventDateParts, type AttendeeAvatar, type EventCardData } from "@/lib/events";
import { Avatar } from "./avatar";

/** Color de acento por dificultad: halo, chip y barras de nivel. */
export const DIFFICULTY_THEME: Record<string, { level: number; chip: string; bar: string; glow: string }> = {
  principiante: {
    level: 1,
    chip: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
    bar: "bg-emerald-400",
    glow: "from-emerald-400/20",
  },
  intermedio: {
    level: 2,
    chip: "border-amber-400/25 bg-amber-400/10 text-amber-300",
    bar: "bg-amber-400",
    glow: "from-amber-400/20",
  },
  avanzado: {
    level: 3,
    chip: "border-rose-400/25 bg-rose-400/10 text-rose-300",
    bar: "bg-rose-400",
    glow: "from-rose-400/20",
  },
};
export const NEUTRAL_THEME = { level: 0, chip: "border-zinc-700 bg-zinc-800/60 text-zinc-300", bar: "bg-zinc-500", glow: "from-amber-400/10" };

/** Muesca del ticket: círculo del color del fondo de página que "corta" el borde. */
function Notch({ position }: { position: "top" | "bottom" }) {
  return (
    <span
      aria-hidden
      className={`absolute -right-2.5 z-10 h-5 w-5 rounded-full border border-zinc-800 bg-zinc-950 transition-colors duration-300 group-hover/event:border-amber-400/50 ${
        position === "top" ? "-top-2.5" : "-bottom-2.5"
      }`}
    />
  );
}

export async function EventCard({
  event,
  href,
  recurring = false,
  attendeeAvatars,
  isBuddyOrganizer = false,
  storyStatus = "none",
}: {
  event: EventCardData;
  /** Enlace alternativo, p. ej. una instancia virtual de un evento recurrente. */
  href?: string;
  recurring?: boolean;
  /** Hasta 4 avatares de asistentes confirmados, apilados junto al contador. */
  attendeeAvatars?: AttendeeAvatar[];
  /** El organizador es buddy aceptado del usuario que ve la tarjeta. */
  isBuddyOrganizer?: boolean;
  /** Historias activas del evento, vistas por el usuario que mira la tarjeta. */
  storyStatus?: "unseen" | "seen" | "none";
}) {
  const locale = await getLocale();
  const t = await getTranslations("Eventos");
  const tDifficulty = await getTranslations("Difficulty");

  const attendeeCount = event.attendee_count?.[0]?.count ?? 0;
  const city = event.spots?.city;
  const date = getEventDateParts(event.starts_at, locale);
  const theme = (event.difficulty && DIFFICULTY_THEME[event.difficulty]) || NEUTRAL_THEME;
  const difficultyLabel = event.difficulty
    ? (tDifficulty.has(event.difficulty) ? tDifficulty(event.difficulty) : event.difficulty)
    : null;
  const soon = date.dayOffset === 0 ? t("today") : date.dayOffset === 1 ? t("tomorrow") : null;
  const organizerName = event.organizer ? event.organizer.display_name || event.organizer.username : null;

  return (
    <article
      data-press-root
      className="group/event relative overflow-hidden rounded-card border border-zinc-800 bg-zinc-900/60 transition duration-300 ease-out-expo hover:-translate-y-1 hover:border-amber-400/50 hover:bg-zinc-900 hover:shadow-glow-soft focus-within:border-amber-400/50"
    >
      {/* Halo del color de la dificultad, que se intensifica al pasar. */}
      <div
        aria-hidden
        className={`pointer-events-none absolute -left-16 -top-24 h-56 w-56 rounded-full bg-radial ${theme.glow} to-transparent to-70% opacity-60 blur-2xl transition-opacity duration-500 group-hover/event:opacity-100`}
      />
      {/* Filo de luz superior al hover. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/70 to-transparent opacity-0 transition-opacity duration-500 group-hover/event:opacity-100"
      />

      <div className="relative flex">
        {/* ===== Talón con la fecha ===== */}
        <div className="relative flex w-[4.5rem] shrink-0 flex-col items-center justify-center gap-1 border-r border-dashed border-zinc-700/80 bg-gradient-to-b from-amber-400/[0.12] via-orange-500/[0.05] to-transparent px-2 py-5 text-center sm:w-24">
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-300/90 sm:text-[11px]">
            {date.weekday}
          </span>
          <span className="font-display text-4xl leading-none text-white transition-transform duration-500 ease-out-expo group-hover/event:scale-110 sm:text-5xl">
            {date.day}
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 sm:text-xs">
            {date.month}
          </span>
          <Notch position="top" />
          <Notch position="bottom" />
        </div>

        {/* ===== Detalle ===== */}
        <div className="min-w-0 flex-1 p-4 pl-5 sm:p-5 sm:pl-6">
          {/* Meta: hoy/mañana, hora, ciudad, recurrencia · dificultad */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {soon && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-brand px-2.5 py-0.5 font-bold uppercase tracking-wide text-zinc-950 shadow-glow">
                  <span className="relative flex h-1.5 w-1.5" aria-hidden>
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-zinc-950/60" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-zinc-950" />
                  </span>
                  {soon}
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700/80 bg-zinc-950/40 px-2.5 py-0.5 font-medium tabular-nums text-zinc-200">
                <ClockIcon />
                {date.time}
              </span>
              {city && (
                <span className="inline-flex min-w-0 items-center gap-1 rounded-full border border-zinc-700/80 bg-zinc-950/40 px-2.5 py-0.5 text-zinc-300">
                  <PinIcon />
                  <span className="truncate">{city}</span>
                </span>
              )}
              {recurring && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/25 bg-amber-400/5 px-2.5 py-0.5 text-amber-300">
                  <span aria-hidden>↻</span>
                  {t("recurring")}
                </span>
              )}
            </div>
            {difficultyLabel && (
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${theme.chip}`}
              >
                {theme.level > 0 && (
                  <span className="flex items-end gap-0.5" aria-hidden>
                    {[1, 2, 3].map((n) => (
                      <span
                        key={n}
                        className={`w-[3px] rounded-full ${n <= theme.level ? theme.bar : "bg-zinc-600/70"}`}
                        style={{ height: `${4 + n * 2}px` }}
                      />
                    ))}
                  </span>
                )}
                {difficultyLabel}
              </span>
            )}
          </div>

          {/* Título: enlace estirado que hace clicable toda la tarjeta. */}
          <h3 className="mt-3 text-lg font-bold leading-snug text-white sm:text-xl">
            <Link
              href={href ?? `/eventos/${event.id}`}
              data-press-stretched
              className="outline-none transition-colors duration-300 after:absolute after:inset-0 after:rounded-card after:content-[''] group-hover/event:text-amber-200 focus-visible:after:ring-2 focus-visible:after:ring-amber-400/70"
            >
              {event.title}
            </Link>
            {/* Flecha que entra al pasar el ratón. */}
            <span
              aria-hidden
              className="ml-2 inline-block -translate-x-2 text-amber-300 opacity-0 transition duration-300 ease-out-expo group-hover/event:translate-x-0 group-hover/event:opacity-100"
            >
              →
            </span>
          </h3>
          {event.groups && (
            <Link
              href={`/grupos/${event.groups.id}`}
              className="relative z-10 mt-1 inline-flex items-center gap-1 text-xs font-medium text-amber-400/90 transition hover:text-amber-300"
            >
              <span aria-hidden>👥</span>
              <span className="underline-offset-2 hover:underline">{event.groups.name}</span>
            </Link>
          )}

          {/* Pie: asistentes, distancia, historias · organizador */}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-zinc-800/80 pt-3.5 text-sm">
            <span className="inline-flex items-center gap-2">
              {attendeeAvatars && attendeeAvatars.length > 0 && (
                <span className="flex -space-x-2">
                  {attendeeAvatars.map((a) => (
                    <Avatar
                      key={a.username}
                      username={a.username}
                      avatarUrl={a.avatar_url}
                      size={24}
                      className="ring-2 ring-zinc-900 transition-transform duration-300 group-hover/event:translate-x-0.5"
                    />
                  ))}
                </span>
              )}
              <span className="font-semibold text-amber-400">{t("attendeeCount", { count: attendeeCount })}</span>
            </span>

            {event.distance_km != null && (
              <span className="inline-flex items-center gap-1 text-zinc-400">
                <RouteIcon />
                <span className="font-medium tabular-nums text-zinc-300">{event.distance_km}</span> km
              </span>
            )}

            {storyStatus !== "none" && (
              <Link
                href={`/eventos/${event.id}?stories=1`}
                className={`relative z-10 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
                  storyStatus === "unseen"
                    ? "border-amber-400/50 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20"
                    : "border-zinc-700 text-zinc-500 hover:border-zinc-500"
                }`}
              >
                <span aria-hidden>📸</span> {t("storiesLabel")}
              </Link>
            )}

            {event.organizer && (
              <Link
                href={`/u/${event.organizer.username}`}
                className="group/organizer relative z-10 ml-auto flex items-center gap-2"
              >
                <span className="text-right text-xs leading-tight">
                  <span className="block text-zinc-500">{t("organizerLabel")}</span>
                  <span className="text-zinc-200 transition group-hover/organizer:text-amber-400">{organizerName}</span>
                  {isBuddyOrganizer && <span className="ml-1 text-amber-400">✓ {t("organizerBuddy")}</span>}
                </span>
                <Avatar
                  username={event.organizer.username}
                  avatarUrl={event.organizer.avatar_url}
                  size={30}
                  className={`transition duration-300 group-hover/organizer:scale-105 ${
                    isBuddyOrganizer ? "ring-2 ring-amber-400/70" : "ring-2 ring-zinc-800"
                  }`}
                />
              </Link>
            )}
          </div>
        </div>
      </div>

    </article>
  );
}

export function ClockIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-3 w-3 text-amber-400" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 4.75V8l2.25 1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PinIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-3 w-3 shrink-0 text-amber-400" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M8 14.25s4.75-4.1 4.75-7.6a4.75 4.75 0 1 0-9.5 0c0 3.5 4.75 7.6 4.75 7.6Z" strokeLinejoin="round" />
      <circle cx="8" cy="6.5" r="1.6" />
    </svg>
  );
}

export function RouteIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5 text-amber-400" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="3.5" cy="12.5" r="1.75" />
      <circle cx="12.5" cy="3.5" r="1.75" />
      <path d="M5.25 12.5h4.5a2.25 2.25 0 0 0 0-4.5h-3.5a2.25 2.25 0 0 1 0-4.5h4.5" strokeLinecap="round" />
    </svg>
  );
}
