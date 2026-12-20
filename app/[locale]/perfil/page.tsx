// Archivo: app/[locale]/perfil/page.tsx
// Server Component: privada, requiere sesión. Edita el perfil vía server action
// y lista las próximas randonnées donde el usuario tiene RSVP.
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { RSVP_STYLES } from "@/lib/events";
import { formatKm, formatPace, getProfileActivityStats } from "@/lib/activities";
import { SKATE_TYPES, SKATE_STYLES } from "@/lib/profiles";
import { getGamificationData } from "@/lib/gamification";
import { XpLevelCard } from "@/components/xp-level-card";
import { BadgesGrid } from "@/components/badges-grid";
import { AvatarUploader } from "@/components/avatar-uploader";
import { ProfileHero, ProfileRideRow, ProfileSectionTitle, ProfileStats } from "@/components/profile-hero";
import { updateProfile } from "./actions";
import { EmptyState } from "@/components/empty-state";

const SKILL_LEVELS = ["principiante", "intermedio", "avanzado"] as const;

export default async function PerfilPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const locale = await getLocale();
  const t = await getTranslations("Perfil");
  const tSkateType = await getTranslations("SkateType");
  const tSkateStyle = await getTranslations("SkateStyle");
  const tDifficulty = await getTranslations("Difficulty");
  const tRsvp = await getTranslations("Rsvp");
  const tGamification = await getTranslations("Gamification");
  const tStats = await getTranslations("ProfileStats");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect({ href: "/login", locale });
    return;
  }

  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : null;
  const success = sp.success === "1";
  const field = (name: string) => (typeof sp[name] === "string" ? (sp[name] as string) : undefined);

  const [{ data: profile }, { data: myRsvps }, gamification, activityStats] = await Promise.all([
    supabase
      .from("profiles")
      .select("username, display_name, avatar_url, city, country, skate_type, skate_style, skill_level, bio, instagram_handle, hide_from_rankings")
      .eq("id", user.id)
      .single()
      .overrideTypes<
        {
          username: string;
          display_name: string | null;
          avatar_url: string | null;
          city: string | null;
          country: string | null;
          skate_type: string | null;
          skate_style: string | null;
          skill_level: string | null;
          bio: string | null;
          instagram_handle: string | null;
          hide_from_rankings: boolean;
        },
        { merge: false }
      >(),
    supabase
      .from("event_attendees")
      .select("status, events!inner ( id, title, starts_at )")
      .eq("profile_id", user.id)
      .in("status", ["asistire", "tal_vez"])
      .gt("events.starts_at", new Date().toISOString())
      .order("starts_at", { referencedTable: "events", ascending: true })
      .overrideTypes<
        { status: string; events: { id: string; title: string; starts_at: string } }[],
        { merge: false }
      >(),
    getGamificationData(supabase, user.id),
    getProfileActivityStats(supabase, user.id),
  ]);

  const defaults = {
    display_name: field("display_name") ?? profile?.display_name ?? "",
    city: field("city") ?? profile?.city ?? "",
    country: field("country") ?? profile?.country ?? "",
    skate_type: field("skate_type") ?? profile?.skate_type ?? "",
    skate_style: field("skate_style") ?? profile?.skate_style ?? "",
    skill_level: field("skill_level") ?? profile?.skill_level ?? "",
    bio: field("bio") ?? profile?.bio ?? "",
    instagram_handle: field("instagram_handle") ?? profile?.instagram_handle ?? "",
    hide_from_rankings: field("hide_from_rankings") ?? (profile?.hide_from_rankings ? "on" : ""),
  };

  const username = profile?.username ?? "?";
  const label = (tr: { has: (k: string) => boolean; (k: string): string }, key: string | null | undefined) =>
    key ? (tr.has(key) ? tr(key) : key) : null;
  const tags = [
    label(tSkateType, profile?.skate_type),
    label(tSkateStyle, profile?.skate_style),
    label(tDifficulty, profile?.skill_level),
  ].filter((v): v is string => Boolean(v));
  const location = [profile?.city, profile?.country].filter(Boolean).join(", ");
  const earnedCount = gamification.allBadges.filter((b) => gamification.earnedBadgeIds.has(b.id)).length;

  return (
    <main className="relative min-h-screen bg-zinc-950 px-4 py-12 overflow-x-clip">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 overflow-hidden" aria-hidden>
        <div className="absolute -top-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-amber-400/10 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-2xl space-y-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">
          {t.rich("title", {
            amber: (chunks) => <span className="text-amber-400">{chunks}</span>,
          })}
        </p>

        <ProfileHero
          username={username}
          displayName={profile?.display_name ?? null}
          avatarUrl={profile?.avatar_url ?? null}
          levelLabel={tGamification("levelShort", { level: gamification.level })}
          location={location || null}
          tags={tags}
          instagramHandle={profile?.instagram_handle ?? null}
          bio={profile?.bio}
        >
          <a href="#editar" className="btn-premium inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm">
            <span aria-hidden>✎</span> {t("editTitle")}
          </a>
          {profile?.username && (
            <Link
              href={`/u/${profile.username}`}
              className="btn-ghost inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-200 hover:border-amber-400 hover:text-amber-300"
            >
              {t("viewPublic")} <span aria-hidden>↗</span>
            </Link>
          )}
        </ProfileHero>

        <ProfileStats
          items={[
            { label: tStats("distance"), value: formatKm(activityStats.totalDistanceKm), hint: "km" },
            { label: tStats("activities"), value: String(activityStats.activityCount) },
            { label: tStats("pace"), value: activityStats.avgPaceMinKm != null ? formatPace(activityStats.avgPaceMinKm).replace(" /km", "") : "—", hint: activityStats.avgPaceMinKm != null ? "/km" : undefined },
            { label: tStats("badges"), value: `${earnedCount}/${gamification.allBadges.length}` },
          ]}
        />

        <section>
          <ProfileSectionTitle>{tGamification("progressTitle")}</ProfileSectionTitle>
          <XpLevelCard data={gamification} />
        </section>

        <section>
          <ProfileSectionTitle
            aside={
              <span className="text-xs font-medium text-zinc-500">
                {earnedCount}/{gamification.allBadges.length}
              </span>
            }
          >
            {tGamification("badgesTitle")}
          </ProfileSectionTitle>
          <BadgesGrid allBadges={gamification.allBadges} earnedBadgeIds={gamification.earnedBadgeIds} />
        </section>

        <section id="mis-randonnees" className="scroll-mt-24">
          <ProfileSectionTitle>{t("myRidesTitle")}</ProfileSectionTitle>
          {myRsvps && myRsvps.length > 0 ? (
            <ul className="space-y-3">
              {myRsvps.map((rsvp) => (
                <li key={rsvp.events.id}>
                  <ProfileRideRow
                    id={rsvp.events.id}
                    title={rsvp.events.title}
                    startsAt={rsvp.events.starts_at}
                    badge={{
                      label: tRsvp.has(rsvp.status) ? tRsvp(rsvp.status) : rsvp.status,
                      className: RSVP_STYLES[rsvp.status] ?? "bg-zinc-800 text-zinc-300",
                    }}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              emoji="🗓️"
              compact
              cta={
                <Link href="/eventos" className="btn-premium inline-block rounded-lg px-4 py-2 text-sm">
                  {t("noRidesCta")}
                </Link>
              }
            >
              {t("noRides")}
            </EmptyState>
          )}
        </section>

        <section
          id="editar"
          className="scroll-mt-24 rounded-card border border-zinc-800 bg-zinc-900/50 p-5 sm:p-6"
        >
          <ProfileSectionTitle>{t("editTitle")}</ProfileSectionTitle>
          <p className="-mt-1 mb-6 text-sm text-zinc-500">{t("editSubtitle", { email: user.email ?? "" })}</p>

          <div className="mb-6 rounded-xl border border-zinc-800 bg-zinc-950/40 p-4">
            <p className="field-label">{t("avatarTitle")}</p>
            <AvatarUploader
              userId={user.id}
              username={username}
              avatarUrl={profile?.avatar_url ?? null}
            />
          </div>

          {error && <p className="form-alert mb-4">{error}</p>}
          {success && <p className="form-alert form-alert-success mb-4">{t("updated")}</p>}

          <form action={updateProfile} className="space-y-4">
            <div>
              <label htmlFor="display_name" className="field-label">
                {t("fieldDisplayName")}
              </label>
              <input
                id="display_name"
                name="display_name"
                type="text"
                defaultValue={defaults.display_name}
                className="field w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="city" className="field-label">
                  {t("fieldCity")}
                </label>
                <input
                  id="city"
                  name="city"
                  type="text"
                  defaultValue={defaults.city}
                  className="field w-full"
                />
              </div>
              <div>
                <label htmlFor="country" className="field-label">
                  {t("fieldCountry")}
                </label>
                <input
                  id="country"
                  name="country"
                  type="text"
                  defaultValue={defaults.country}
                  className="field w-full"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="skate_type" className="field-label">
                  {t("fieldSkateType")}
                </label>
                <select
                  id="skate_type"
                  name="skate_type"
                  defaultValue={defaults.skate_type}
                  className="field w-full"
                >
                  <option value="">{t("unspecified")}</option>
                  {SKATE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {tSkateType(type)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="skill_level" className="field-label">
                  {t("fieldSkillLevel")}
                </label>
                <select
                  id="skill_level"
                  name="skill_level"
                  defaultValue={defaults.skill_level}
                  className="field w-full"
                >
                  <option value="">{t("unspecified")}</option>
                  {SKILL_LEVELS.map((level) => (
                    <option key={level} value={level}>
                      {tDifficulty(level)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="skate_style" className="field-label">
                {t("fieldSkateStyle")}
              </label>
              <select
                id="skate_style"
                name="skate_style"
                defaultValue={defaults.skate_style}
                className="field w-full"
              >
                <option value="">{t("unspecified")}</option>
                {SKATE_STYLES.map((style) => (
                  <option key={style} value={style}>
                    {tSkateStyle(style)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="bio" className="field-label">
                {t("fieldBio")}
              </label>
              <textarea
                id="bio"
                name="bio"
                rows={4}
                defaultValue={defaults.bio}
                className="field w-full"
              />
            </div>

            <div>
              <label htmlFor="instagram_handle" className="field-label">
                {t("fieldInstagram")}
              </label>
              <div className="relative">
                <span aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500">
                  @
                </span>
                <input
                  id="instagram_handle"
                  name="instagram_handle"
                  type="text"
                  inputMode="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={30}
                  defaultValue={defaults.instagram_handle}
                  placeholder={t("instagramPlaceholder")}
                  className="field w-full pl-8"
                />
              </div>
              <p className="field-hint">{t("instagramHelp")}</p>
            </div>

            <label
              htmlFor="hide_from_rankings"
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-4 py-3 text-sm text-zinc-300 transition hover:border-zinc-700"
            >
              <input
                id="hide_from_rankings"
                name="hide_from_rankings"
                type="checkbox"
                defaultChecked={defaults.hide_from_rankings === "on"}
                className="field-check"
              />
              {t("fieldHideFromRankings")}
            </label>

            <button
              type="submit"
              className="btn-premium w-full rounded-lg py-2.5 disabled:opacity-50"
            >
              {t("save")}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
