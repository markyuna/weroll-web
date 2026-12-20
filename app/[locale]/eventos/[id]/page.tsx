// Archivo: app/[locale]/eventos/[id]/page.tsx
// Server Component: detalle de un evento, asistentes confirmados y RSVP.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatEventDateTime, getEventDateParts } from "@/lib/events";
import {
  RECURRENCE_SUMMARY_KEYS,
  formatRuleTime,
  formatRuleWeekday,
  nextOccurrences,
  parseRule,
} from "@/lib/recurrence";
import { RouteDisplayMapLoader } from "@/components/route-display-map-loader";
import { EventLocationMapLoader } from "@/components/event-location-map-loader";
import { InviteBuddiesPanel } from "@/components/invite-buddies-panel";
import { getMyBuddies, getBuddyOrganizerIds } from "@/lib/buddy-requests";
import { getInvitationExclusionSet } from "@/lib/invitations";
import { getActiveEventStories, getSeenStoryIds } from "@/lib/event-stories";
import { StoryTray } from "@/components/story-tray";
import { StoryComposer } from "@/components/story-composer";
import { Avatar } from "@/components/avatar";
import { MapPreview } from "@/components/map-preview";
import { ClockIcon, DIFFICULTY_THEME, NEUTRAL_THEME, PinIcon, RouteIcon } from "@/components/event-card";
import { ReportContentButton } from "@/components/report-content-button";
import { canOrganizerEditCheckins, getCheckinWindowState } from "@/lib/checkin";
import { RsvpButtons } from "./rsvp-buttons";
import { EmptyState } from "@/components/empty-state";

// OG con el contador de RSVP en el título ("Friday Night Skate — 12 ruedan"):
// es el número el que hace que el enlace convierta al compartirlo.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: "EventoDetalle" });
  const supabase = await createClient();

  const { data: event } = await supabase
    .from("events")
    .select(
      "title, starts_at, spots!spot_id ( name, city, photo_url ), attendee_count:event_attendees(count)"
    )
    .eq("id", id)
    .eq("event_attendees.status", "asistire")
    .maybeSingle()
    .overrideTypes<
      {
        title: string;
        starts_at: string;
        spots: { name: string; city: string | null; photo_url: string | null } | null;
        attendee_count: { count: number }[];
      } | null,
      { merge: false }
    >();

  if (!event) return {};

  const count = event.attendee_count?.[0]?.count ?? 0;
  const title = `${event.title} — ${count} ${t("ogAttendeeSuffix")}`;
  const place = event.spots?.name
    ? [event.spots.name, event.spots.city].filter(Boolean).join(", ")
    : null;
  const date = formatEventDateTime(event.starts_at, locale);
  const description = place ? `${place} · ${date}` : date;
  const image = event.spots?.photo_url || "/img/og-default.jpg";

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [{ url: image, width: 1200, height: 630 }],
      type: "website",
    },
    twitter: { card: "summary_large_image" },
  };
}

export default async function EventoDetallePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const t = await getTranslations("EventoDetalle");
  const tDifficulty = await getTranslations("Difficulty");
  const tEdit = await getTranslations("EventoEditar");
  const tRecurrence = await getTranslations("Recurrence");
  const tCheckin = await getTranslations("Checkin");
  const tChat = await getTranslations("Chat");
  const tEventos = await getTranslations("Eventos");
  const tSpots = await getTranslations("Spots");
  const locale = await getLocale();
  const supabase = await createClient();

  const { data: event } = await supabase
    .from("events")
    .select(
      "id, title, description, organizer_id, starts_at, difficulty, distance_km, route_polyline, recurrence_rule, parent_event_id, latitude, longitude, spots!spot_id ( name, city, country, description, latitude, longitude ), groups ( id, name ), pause_spot:spots!pause_spot_id ( name, latitude, longitude ), organizer:profiles!organizer_id ( username, display_name, avatar_url )"
    )
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<
      {
        id: string;
        title: string;
        description: string | null;
        organizer_id: string;
        starts_at: string;
        difficulty: string | null;
        distance_km: number | null;
        route_polyline: [number, number][] | null;
        recurrence_rule: string | null;
        parent_event_id: string | null;
        latitude: number | null;
        longitude: number | null;
        spots: {
          name: string;
          city: string | null;
          country: string | null;
          description: string | null;
          latitude: number | null;
          longitude: number | null;
        } | null;
        groups: { id: string; name: string } | null;
        pause_spot: { name: string; latitude: number; longitude: number } | null;
        organizer: { username: string; display_name: string | null; avatar_url: string | null } | null;
      } | null,
      { merge: false }
    >();

  if (!event) {
    notFound();
  }

  // Serie recurrente: ?occurrence=<ISO> muestra una instancia virtual (una
  // fecha futura calculada de la regla que aún no existe en la base). Si esa
  // fecha ya se materializó, redirigimos al evento hijo real.
  const rule =
    event.recurrence_rule && !event.parent_event_id ? parseRule(event.recurrence_rule) : null;
  let virtualStartsAt: string | null = null;

  if (rule && typeof sp.occurrence === "string") {
    const requested = new Date(sp.occurrence);
    if (!Number.isNaN(requested.getTime())) {
      const { data: children } = await supabase
        .from("events")
        .select("id, starts_at")
        .eq("parent_event_id", event.id)
        .overrideTypes<{ id: string; starts_at: string }[], { merge: false }>();

      const existing = children?.find(
        (child) => new Date(child.starts_at).getTime() === requested.getTime()
      );
      if (existing) {
        redirect({ href: `/eventos/${existing.id}`, locale });
      }

      const baseStartsAt = new Date(event.starts_at);
      const excludeTimes = new Set(
        (children ?? []).map((child) => new Date(child.starts_at).getTime())
      );
      excludeTimes.add(baseStartsAt.getTime());
      const upcoming = nextOccurrences(rule, baseStartsAt, {
        after: new Date(),
        count: 4,
        excludeTimes,
      });
      if (upcoming.some((occurrence) => occurrence.getTime() === requested.getTime())) {
        virtualStartsAt = requested.toISOString();
      }
    }
  }

  const isVirtual = virtualStartsAt !== null;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  type AttendeeRow = {
    checked_in: boolean;
    profiles: { username: string; display_name: string | null; avatar_url: string | null } | null;
  };

  const isOrganizer = user?.id === event.organizer_id;

  // Una instancia virtual todavía no tiene fila propia, así que tampoco
  // tiene asistentes ni RSVP previo del usuario.
  const [{ data: attendees }, { data: myAttendance }, myBuddies, organizerBuddyIds] = await Promise.all([
    isVirtual
      ? Promise.resolve({ data: [] as AttendeeRow[] })
      : supabase
          .from("event_attendees")
          .select("checked_in, profiles ( username, display_name, avatar_url )")
          .eq("event_id", id)
          .eq("status", "asistire")
          .order("responded_at", { ascending: true })
          .overrideTypes<AttendeeRow[], { merge: false }>(),
    user && !isVirtual
      ? supabase
          .from("event_attendees")
          .select("status, checked_in")
          .eq("event_id", id)
          .eq("profile_id", user.id)
          .maybeSingle()
          .overrideTypes<{ status: string; checked_in: boolean } | null, { merge: false }>()
      : Promise.resolve({ data: null as { status: string; checked_in: boolean } | null }),
    isOrganizer && user ? getMyBuddies(supabase, user.id) : Promise.resolve([]),
    user && !isOrganizer ? getBuddyOrganizerIds(supabase, user.id, [event.organizer_id]) : Promise.resolve(new Set<string>()),
  ]);
  const isOrganizerBuddy = organizerBuddyIds.has(event.organizer_id);

  // No mostrar en el picker a quien ya asiste o ya tiene una invitación
  // pendiente a este evento.
  let buddiesToInvite = myBuddies;
  if (isOrganizer && myBuddies.length > 0) {
    const excluded = await getInvitationExclusionSet(supabase, {
      type: "event",
      targetId: event.id,
      buddyIds: myBuddies.map((b) => b.id),
    });
    buddiesToInvite = myBuddies.filter((b) => !excluded.has(b.id));
  }

  const checkinWindow = isVirtual ? null : getCheckinWindowState(event.starts_at);
  const presentCount = (attendees ?? []).filter((a) => a.checked_in).length;
  const showOrganizerCheckin = isOrganizer && !isVirtual && canOrganizerEditCheckins(event.starts_at);

  const canPublishStory = isOrganizer || myAttendance?.status === "asistire";
  const canChat =
    Boolean(user) && !isVirtual && (isOrganizer || myAttendance?.status === "asistire" || myAttendance?.status === "tal_vez");
  const activeStories = isVirtual ? [] : await getActiveEventStories(supabase, event.id);
  const seenStoryIds = user
    ? [...(await getSeenStoryIds(supabase, user.id, activeStories.map((s) => s.id)))]
    : [];
  const autoOpenStories = sp.stories === "1";

  const recurrenceSummary = rule
    ? tRecurrence(RECURRENCE_SUMMARY_KEYS[rule.freq], {
        day: formatRuleWeekday(rule.day, locale),
        time: formatRuleTime(rule, locale),
        nth: String(rule.nth ?? 1),
      })
    : null;

  const theme = (event.difficulty && DIFFICULTY_THEME[event.difficulty]) || NEUTRAL_THEME;
  const difficultyLabel = event.difficulty
    ? (tDifficulty.has(event.difficulty) ? tDifficulty(event.difficulty) : event.difficulty)
    : null;
  const date = getEventDateParts(virtualStartsAt ?? event.starts_at, locale);
  const soon = date.dayOffset === 0 ? tEventos("today") : date.dayOffset === 1 ? tEventos("tomorrow") : null;
  const attendeeList = attendees ?? [];
  const spotCoords =
    event.spots && Number.isFinite(event.spots.latitude) && Number.isFinite(event.spots.longitude)
      ? { lat: event.spots.latitude as number, lng: event.spots.longitude as number }
      : null;
  const meetingCoords =
    spotCoords ?? (event.latitude != null && event.longitude != null ? { lat: event.latitude, lng: event.longitude } : null);
  const directionsUrl = meetingCoords
    ? `https://www.google.com/maps/dir/?api=1&destination=${meetingCoords.lat},${meetingCoords.lng}`
    : null;
  const place = event.spots
    ? [event.spots.name, event.spots.city].filter(Boolean).join(" · ")
    : null;

  return (
    <main className="relative min-h-screen bg-zinc-950 px-4 py-16 overflow-x-clip">
      {/* Fondo: rejilla del hero y halo del color de la dificultad. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 opacity-30" aria-hidden>
        <div className="hero-grid absolute inset-0" />
      </div>
      <div
        aria-hidden
        className={`pointer-events-none absolute -top-24 left-1/2 h-80 w-[36rem] max-w-full -translate-x-1/2 rounded-full bg-radial ${theme.glow} to-transparent to-70% blur-3xl`}
      />

      <div className="relative mx-auto max-w-2xl">
        <Link
          href="/eventos"
          transitionTypes={["nav-back"]}
          className="btn-ghost inline-flex items-center rounded-full border border-zinc-700 px-3 py-1.5 text-sm font-medium text-zinc-300 hover:border-amber-400 hover:text-amber-300"
        >
          {t("back")}
        </Link>

        {/* ===== Cabecera tipo ticket ===== */}
        <section className="animate-fade-up relative mt-5 overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/70 shadow-2xl shadow-black/40">
          <div className="flex flex-col sm:flex-row">
            {/* Talón de fecha */}
            <div className="relative flex shrink-0 items-center justify-between gap-4 border-b border-dashed border-zinc-700/80 bg-gradient-to-br from-amber-400/[0.14] via-orange-500/[0.06] to-transparent px-5 py-4 sm:w-36 sm:flex-col sm:justify-center sm:gap-1 sm:border-b-0 sm:border-r sm:px-3 sm:py-6 sm:text-center">
              <div className="flex items-baseline gap-3 sm:flex-col sm:items-center sm:gap-1">
                <span className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-300/90">{date.weekday}</span>
                <span className="font-display text-6xl leading-none text-white sm:text-7xl">{date.day}</span>
                <span className="text-sm font-semibold uppercase tracking-wider text-zinc-400">{date.month}</span>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-zinc-950/60 px-3 py-1 text-sm font-semibold tabular-nums text-amber-200 sm:mt-3">
                <ClockIcon />
                {date.time}
              </span>
              {/* Muescas del ticket */}
              <span aria-hidden className="absolute -bottom-3 -left-3 h-6 w-6 rounded-full border border-zinc-800 bg-zinc-950 sm:-right-3 sm:-top-3 sm:bottom-auto sm:left-auto" />
              <span aria-hidden className="absolute -bottom-3 -right-3 h-6 w-6 rounded-full border border-zinc-800 bg-zinc-950" />
            </div>

            {/* Detalle */}
            <div className="min-w-0 flex-1 p-5 sm:p-6">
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
                {difficultyLabel && (
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold ${theme.chip}`}>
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
                {recurrenceSummary && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/25 bg-amber-400/5 px-2.5 py-0.5 text-amber-300">
                    <span aria-hidden>↻</span> {recurrenceSummary}
                  </span>
                )}
              </div>

              <h1 className="mt-3 font-display text-4xl uppercase leading-[0.95] tracking-tight text-white sm:text-5xl">
                {event.title}
              </h1>
              {isVirtual && <p className="mt-2 text-sm text-zinc-500">{tRecurrence("virtualHint")}</p>}

              <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                {place && (
                  <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-zinc-700/80 bg-zinc-950/40 px-3 py-1 text-zinc-200">
                    <PinIcon />
                    <span className="truncate">{place}</span>
                  </span>
                )}
                {event.distance_km != null && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700/80 bg-zinc-950/40 px-3 py-1 text-zinc-200">
                    <RouteIcon />
                    <span className="font-semibold tabular-nums">{event.distance_km}</span> km
                  </span>
                )}
                {event.groups && (
                  <Link
                    href={`/grupos/${event.groups.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/5 px-3 py-1 font-medium text-amber-300 transition hover:border-amber-400/60 hover:bg-amber-400/10"
                  >
                    <span aria-hidden>👥</span> {event.groups.name}
                  </Link>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 pt-4">
                {event.organizer && (
                  <Link href={`/u/${event.organizer.username}`} className="group/organizer inline-flex items-center gap-2.5">
                    <span className={`rounded-full p-[2px] ${isOrganizerBuddy ? "bg-gradient-brand" : "bg-zinc-700"}`}>
                      <Avatar
                        username={event.organizer.username}
                        avatarUrl={event.organizer.avatar_url}
                        size={36}
                        className="ring-2 ring-zinc-900"
                      />
                    </span>
                    <span className="text-sm leading-tight">
                      <span className="block text-xs text-zinc-500">{t("organizerLabel")}</span>
                      <span className="font-semibold text-zinc-100 transition group-hover/organizer:text-amber-300">
                        {event.organizer.display_name || event.organizer.username}
                      </span>
                      {isOrganizerBuddy && <span className="ml-1.5 text-xs text-amber-400">✓ {t("organizerBuddy")}</span>}
                    </span>
                  </Link>
                )}
                {isOrganizer && (
                  <Link
                    href={`/eventos/${event.id}/editar`}
                    className="btn-ghost inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-sm font-medium text-zinc-200 hover:border-amber-400 hover:text-amber-300"
                  >
                    <span aria-hidden>✎</span> {tEdit("editLink")}
                  </Link>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ===== ¿Vienes? ===== */}
        <section className="relative mt-6 overflow-hidden rounded-card border border-amber-400/25 bg-gradient-to-br from-amber-400/[0.08] via-zinc-900/70 to-zinc-900/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl uppercase tracking-tight text-white">{t("rsvpTitle")}</h2>
            <span className="inline-flex items-center gap-2 text-sm">
              {attendeeList.length > 0 && (
                <span className="flex -space-x-2">
                  {attendeeList.slice(0, 5).map((a, i) =>
                    a.profiles ? (
                      <Avatar
                        key={`${a.profiles.username}-${i}`}
                        username={a.profiles.username}
                        avatarUrl={a.profiles.avatar_url}
                        size={26}
                        className="ring-2 ring-zinc-900"
                      />
                    ) : null
                  )}
                </span>
              )}
              <span className="font-semibold text-amber-300">
                {tEventos("attendeeCount", { count: attendeeList.length })}
              </span>
              {presentCount > 0 && (
                <span className="text-emerald-400">· {tCheckin("presentCount", { count: presentCount })}</span>
              )}
            </span>
          </div>
          <div className="mt-4">
            <RsvpButtons
              eventId={event.id}
              userId={user?.id ?? null}
              initialStatus={
                (myAttendance?.status as "asistire" | "tal_vez" | "no_asistire" | undefined) ?? null
              }
              materializeOccurrence={virtualStartsAt}
            />
          </div>
          {!isOrganizer && myAttendance?.checked_in && (
            <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-sm text-emerald-300">
              ✓ {tCheckin("youCheckedIn")}
            </p>
          )}
          {!isOrganizer && myAttendance?.status === "asistire" && !myAttendance.checked_in && checkinWindow === "open" && (
            <p className="mt-4 text-sm text-amber-300">📲 {tCheckin("scanHint")}</p>
          )}
        </section>

        {/* ===== Accesos: check-in QR (organizador) y chat ===== */}
        {(showOrganizerCheckin || canChat) && (
          <div className={`mt-4 grid gap-3 ${showOrganizerCheckin && canChat ? "sm:grid-cols-2" : ""}`}>
            {showOrganizerCheckin && (
              <ActionTile
                href={`/eventos/${event.id}/qr`}
                icon="📲"
                title={tCheckin("organizerCardTitle")}
                hint={tCheckin("organizerCardHint")}
                tone="amber"
              />
            )}
            {canChat && (
              <ActionTile
                href={`/chat/evento/${event.id}`}
                icon="💬"
                title={tChat("eventChatCardTitle")}
                hint={tChat("eventChatCardHint")}
                tone="emerald"
              />
            )}
          </div>
        )}

        {(activeStories.length > 0 || canPublishStory) && !isVirtual && (
          <div className="mt-6 flex flex-wrap items-center gap-4">
            {activeStories.length > 0 && user && (
              <StoryTray
                stories={activeStories}
                viewerId={user.id}
                seenStoryIds={seenStoryIds}
                autoOpen={autoOpenStories}
              />
            )}
            {canPublishStory && user && <StoryComposer eventId={event.id} userId={user.id} />}
          </div>
        )}

        {event.description && (
          <section className="mt-10">
            <SectionTitle icon="📝">{t("aboutTitle")}</SectionTitle>
            <p className="whitespace-pre-line leading-relaxed text-zinc-200">{event.description}</p>
          </section>
        )}

        {/* ===== Punto de encuentro ===== */}
        <section className="mt-10">
          <SectionTitle icon="📍">{t("meetingPoint")}</SectionTitle>
          <div className="group/map overflow-hidden rounded-card border border-zinc-800 bg-zinc-900/60">
            {event.spots && spotCoords ? (
              <div className="relative h-44">
                <MapPreview id={event.id} latitude={spotCoords.lat} longitude={spotCoords.lng} />
              </div>
            ) : !event.spots && meetingCoords ? (
              <div className="p-3 pb-0">
                <EventLocationMapLoader position={[meetingCoords.lat, meetingCoords.lng]} />
              </div>
            ) : null}
            <div className="flex flex-wrap items-end justify-between gap-3 p-5">
              {event.spots ? (
                <div className="min-w-0">
                  <p className="text-lg font-bold text-white">{event.spots.name}</p>
                  {(event.spots.city || event.spots.country) && (
                    <p className="text-sm text-zinc-400">
                      {[event.spots.city, event.spots.country].filter(Boolean).join(", ")}
                    </p>
                  )}
                  {event.spots.description && (
                    <p className="mt-2 text-sm leading-relaxed text-zinc-400">{event.spots.description}</p>
                  )}
                </div>
              ) : !meetingCoords ? (
                <p className="text-sm text-zinc-400">{t("meetingPointTbd")}</p>
              ) : (
                <span />
              )}
              {directionsUrl && (
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-ghost inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-sm font-medium text-zinc-200 hover:border-emerald-400 hover:text-emerald-400"
                >
                  <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="m2.5 7.5 11-5-5 11-1.5-4.5-4.5-1.5Z" strokeLinejoin="round" />
                  </svg>
                  {tSpots("directions")}
                </a>
              )}
            </div>
          </div>
        </section>

        {event.route_polyline && event.route_polyline.length > 1 && (
          <section className="mt-10">
            <SectionTitle icon="🗺️">{t("routeTitle")}</SectionTitle>
            <div className="overflow-hidden rounded-card border border-zinc-800">
              <RouteDisplayMapLoader
                points={event.route_polyline}
                pauseSpot={
                  event.pause_spot
                    ? { name: event.pause_spot.name, position: [event.pause_spot.latitude, event.pause_spot.longitude] }
                    : null
                }
                attendees={attendeeList.flatMap((a) =>
                  a.profiles
                    ? [
                        {
                          username: a.profiles.username,
                          displayName: a.profiles.display_name,
                          avatarUrl: a.profiles.avatar_url,
                        },
                      ]
                    : []
                )}
              />
            </div>
          </section>
        )}

        {isOrganizer && !isVirtual && (
          <section className="mt-10">
            <SectionTitle icon="✉️">{t("inviteBuddiesTitle")}</SectionTitle>
            <InviteBuddiesPanel eventId={event.id} buddies={buddiesToInvite} hasAnyBuddies={myBuddies.length > 0} />
          </section>
        )}

        {/* ===== Asistentes ===== */}
        <section className="mt-10">
          <SectionTitle icon="🛼">
            {t("attendeesTitle", { count: attendeeList.length })}
            {presentCount > 0 && (
              <span className="ml-2 normal-case tracking-normal text-emerald-400">
                · {tCheckin("presentCount", { count: presentCount })}
              </span>
            )}
          </SectionTitle>
          {attendeeList.length > 0 ? (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {attendeeList.map((a, i) =>
                a.profiles?.username ? (
                  <li key={i}>
                    <Link
                      href={`/u/${a.profiles.username}`}
                      className={`group/att flex items-center gap-2.5 rounded-xl border bg-zinc-900/60 p-2 pr-3 text-sm text-zinc-200 transition hover:-translate-y-0.5 hover:border-amber-400/60 hover:text-amber-300 ${
                        a.checked_in ? "border-emerald-500/40" : "border-zinc-800"
                      }`}
                    >
                      <span className="relative shrink-0">
                        <Avatar username={a.profiles.username} avatarUrl={a.profiles.avatar_url} size={32} />
                        {a.checked_in && (
                          <span
                            className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-zinc-950 ring-2 ring-zinc-900"
                            title={tCheckin("present")}
                          >
                            ✓<span className="sr-only"> {tCheckin("present")}</span>
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 truncate font-medium">
                        {a.profiles.display_name || a.profiles.username}
                      </span>
                    </Link>
                  </li>
                ) : (
                  <li
                    key={i}
                    className="flex items-center rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-400"
                  >
                    {t("unknownUser")}
                  </li>
                )
              )}
            </ul>
          ) : (
            <EmptyState emoji="🛼" compact>
              {t("noAttendees")}
            </EmptyState>
          )}
        </section>

        {user && !isOrganizer && (
          <div className="mt-10">
            <ReportContentButton targetType="event" targetId={event.id} />
          </div>
        )}
      </div>
    </main>
  );
}

/** Encabezado de sección del detalle: icono + título en versalitas + filete. */
function SectionTitle({ icon, children }: { icon: string; children: React.ReactNode }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-amber-400">
      <span aria-hidden className="text-base">
        {icon}
      </span>
      <span>{children}</span>
      <span aria-hidden className="ml-1 h-px flex-1 bg-gradient-to-r from-amber-400/30 to-transparent" />
    </h2>
  );
}

/** Acceso destacado (check-in QR, chat del evento) con flecha que se desliza. */
function ActionTile({
  href,
  icon,
  title,
  hint,
  tone,
}: {
  href: string;
  icon: string;
  title: string;
  hint: string;
  tone: "amber" | "emerald";
}) {
  const styles =
    tone === "amber"
      ? { box: "border-amber-400/30 bg-amber-400/5 hover:border-amber-400/60 hover:bg-amber-400/10", icon: "bg-amber-400/15", title: "text-amber-300" }
      : { box: "border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500/60 hover:bg-emerald-500/10", icon: "bg-emerald-500/15", title: "text-emerald-300" };
  return (
    <Link
      href={href}
      className={`group/tile flex items-center gap-3 rounded-card border p-4 transition duration-300 hover:-translate-y-0.5 ${styles.box}`}
    >
      <span aria-hidden className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl ${styles.icon}`}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block font-semibold ${styles.title}`}>{title}</span>
        <span className="block text-xs text-zinc-400">{hint}</span>
      </span>
      <span aria-hidden className={`transition-transform duration-300 group-hover/tile:translate-x-1 ${styles.title}`}>
        →
      </span>
    </Link>
  );
}
