// Archivo: app/[locale]/eventos/[id]/qr/page.tsx
// Server Component: pantalla de check-in del organizador. Muestra el QR que
// rota (CheckinQrPanel) y la lista de quien confirmó asistencia, con check-in
// manual para quien no pueda escanear. Para cualquier otro usuario, 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatEventDateTime } from "@/lib/events";
import { CHECKIN_CLOSES_AFTER_HOURS, CHECKIN_OPENS_BEFORE_MIN, getCheckinWindowState } from "@/lib/checkin";
import { CheckinQrPanel } from "@/components/checkin-qr-panel";
import { AttendeeCheckinToggle } from "@/components/checkin-button";
import { Avatar } from "@/components/avatar";

export const metadata: Metadata = { robots: { index: false, follow: false } };

type AttendeeRow = {
  profile_id: string;
  checked_in: boolean;
  profiles: { username: string; display_name: string | null; avatar_url: string | null } | null;
};

export default async function EventQrPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = await getLocale();
  const t = await getTranslations("Checkin");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect({ href: `/login?next=${encodeURIComponent(`/eventos/${id}/qr`)}`, locale });
    return;
  }

  const { data: event } = await supabase
    .from("events")
    .select("id, title, starts_at, organizer_id")
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<{ id: string; title: string; starts_at: string; organizer_id: string } | null, { merge: false }>();

  if (!event || event.organizer_id !== user.id) {
    notFound();
  }

  const { data: attendees } = await supabase
    .from("event_attendees")
    .select("profile_id, checked_in, profiles ( username, display_name, avatar_url )")
    .eq("event_id", event.id)
    .or("status.eq.asistire,checked_in.eq.true")
    .order("responded_at", { ascending: true })
    .overrideTypes<AttendeeRow[], { merge: false }>();

  const windowState = getCheckinWindowState(event.starts_at);
  const list = attendees ?? [];
  // Primero quien falta por llegar: es a quien hay que buscar.
  const sorted = [...list.filter((a) => !a.checked_in), ...list.filter((a) => a.checked_in)];

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-12">
      <div className="mx-auto max-w-md">
        <Link transitionTypes={["nav-back"]} href={`/eventos/${event.id}`} className="text-sm text-amber-400 hover:underline">
          {t("backToEvent")}
        </Link>
        <h1 className="mt-4 font-display text-3xl sm:text-4xl uppercase leading-[0.95] text-white tracking-tight">
          {event.title}
        </h1>
        <p className="mt-1 text-zinc-400">{formatEventDateTime(event.starts_at, locale)}</p>

        <div className="mt-8">
          {windowState === "open" ? (
            <>
              <CheckinQrPanel eventId={event.id} />
              <p className="mt-4 text-center text-sm text-zinc-400">{t("qrInstructions")}</p>
            </>
          ) : (
            <p className="rounded-card border border-zinc-800 bg-zinc-900/60 p-5 text-center text-sm text-zinc-300">
              {windowState === "upcoming"
                ? t("windowUpcoming", { minutes: CHECKIN_OPENS_BEFORE_MIN })
                : t("windowClosed", { hours: CHECKIN_CLOSES_AFTER_HOURS })}
            </p>
          )}
        </div>

        <h2 className="mt-10 mb-3 text-sm font-semibold text-amber-400 uppercase tracking-wide">
          {t("attendeesTitle", { present: list.filter((a) => a.checked_in).length, total: list.length })}
        </h2>
        {sorted.length === 0 ? (
          <p className="text-sm text-zinc-400">{t("noAttendees")}</p>
        ) : (
          <ul className="divide-y divide-zinc-800 rounded-card border border-zinc-800 bg-zinc-900/60">
            {sorted.map((a) => {
              const username = a.profiles?.username ?? "?";
              return (
                <li key={a.profile_id} className="flex items-center gap-3 px-4 py-3">
                  <Avatar username={username} avatarUrl={a.profiles?.avatar_url ?? null} size={32} />
                  <span className="min-w-0 flex-1 truncate text-sm text-zinc-200">
                    {a.profiles?.display_name || username}
                    <span className="ml-1 text-zinc-500">@{username}</span>
                  </span>
                  {windowState !== "upcoming" && (
                    <AttendeeCheckinToggle eventId={event.id} profileId={a.profile_id} checkedIn={a.checked_in} />
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-xs text-zinc-500">{t("manualHint")}</p>
      </div>
    </main>
  );
}
