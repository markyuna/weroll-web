// Archivo: app/[locale]/eventos/[id]/checkin/page.tsx
// Server Component: a donde lleva el QR del organizador
// (/eventos/[id]/checkin?c=CÓDIGO). Pide iniciar sesión si hace falta
// (volviendo aquí después) y muestra el botón de check-in. El código lo
// valida check_in_to_event en la base.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatEventDateTime } from "@/lib/events";
import { CHECKIN_CLOSES_AFTER_HOURS, CHECKIN_OPENS_BEFORE_MIN, checkinPath, getCheckinWindowState } from "@/lib/checkin";
import { CheckinButton } from "@/components/checkin-button";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function EventCheckinPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ c?: string }>;
}) {
  const [{ id }, { c }] = await Promise.all([params, searchParams]);
  const code = typeof c === "string" ? c.slice(0, 32) : "";
  const locale = await getLocale();
  const t = await getTranslations("Checkin");
  const supabase = await createClient();

  const [{ data: event }, { data: { user } }] = await Promise.all([
    supabase
      .from("events")
      .select("id, title, starts_at, organizer_id")
      .eq("id", id)
      .maybeSingle()
      .overrideTypes<{ id: string; title: string; starts_at: string; organizer_id: string } | null, { merge: false }>(),
    supabase.auth.getUser(),
  ]);

  if (!event) {
    notFound();
  }

  const { data: myAttendance } = user
    ? await supabase
        .from("event_attendees")
        .select("checked_in")
        .eq("event_id", event.id)
        .eq("profile_id", user.id)
        .maybeSingle()
        .overrideTypes<{ checked_in: boolean } | null, { merge: false }>()
    : { data: null };

  const windowState = getCheckinWindowState(event.starts_at);

  let body: React.ReactNode;
  if (!user) {
    body = (
      <div className="text-center">
        <p className="text-zinc-300">{t("loginNeeded")}</p>
        <Link
          href={`/login?next=${encodeURIComponent(checkinPath(event.id, code))}`}
          className="mt-4 inline-block rounded-xl bg-gradient-brand px-6 py-3 font-semibold text-zinc-950 shadow-glow transition hover:brightness-110"
        >
          {t("loginCta")}
        </Link>
      </div>
    );
  } else if (user.id === event.organizer_id) {
    body = (
      <p className="text-center text-zinc-300">
        {t("errors.organizer")}{" "}
        <Link href={`/eventos/${event.id}/qr`} className="text-amber-400 hover:underline">
          {t("openQr")}
        </Link>
      </p>
    );
  } else if (myAttendance?.checked_in) {
    body = (
      <div role="status" className="text-center">
        <p className="text-5xl" aria-hidden>
          ✅
        </p>
        <p className="mt-3 text-xl font-display text-white">{t("alreadyTitle")}</p>
      </div>
    );
  } else if (windowState !== "open") {
    body = (
      <p className="text-center text-zinc-300">
        {windowState === "upcoming"
          ? t("windowUpcoming", { minutes: CHECKIN_OPENS_BEFORE_MIN })
          : t("windowClosed", { hours: CHECKIN_CLOSES_AFTER_HOURS })}
      </p>
    );
  } else if (!code) {
    body = <p className="text-center text-zinc-300">{t("noCode")}</p>;
  } else {
    body = <CheckinButton eventId={event.id} code={code} />;
  }

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16">
      <div className="mx-auto max-w-sm">
        <p className="text-center text-xs uppercase tracking-wide text-amber-400">{t("pageKicker")}</p>
        <h1 className="mt-2 text-center font-display text-3xl uppercase leading-[0.95] text-white tracking-tight">
          {event.title}
        </h1>
        <p className="mt-1 text-center text-sm text-zinc-400">{formatEventDateTime(event.starts_at, locale)}</p>
        <div className="mt-10 rounded-card border border-zinc-800 bg-zinc-900/60 p-6">{body}</div>
        {!myAttendance?.checked_in && (
          <p className="mt-6 text-center">
            <Link href={`/eventos/${event.id}`} className="text-sm text-zinc-400 hover:text-amber-400 transition">
              {t("backToEvent")}
            </Link>
          </p>
        )}
      </div>
    </main>
  );
}
