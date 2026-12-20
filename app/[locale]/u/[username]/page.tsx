// Archivo: app/[locale]/u/[username]/page.tsx
// Server Component público: perfil de cualquier usuario por username.
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { getGamificationData } from "@/lib/gamification";
import { formatKm, formatPace, getProfileActivityStats } from "@/lib/activities";
import { XpLevelCard } from "@/components/xp-level-card";
import { BadgesGrid } from "@/components/badges-grid";
import { ProfileHero, ProfileRideRow, ProfileSectionTitle, ProfileStats } from "@/components/profile-hero";
import { BuddyButton } from "@/components/buddy-button";
import { getBuddyRelationship } from "@/lib/buddy-requests";
import { ReportContentButton } from "@/components/report-content-button";
import { EmptyState } from "@/components/empty-state";

export default async function PerfilPublicoPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const t = await getTranslations("PerfilPublico");
  const tSkateType = await getTranslations("SkateType");
  const tSkateStyle = await getTranslations("SkateStyle");
  const tDifficulty = await getTranslations("Difficulty");
  const tGamification = await getTranslations("Gamification");
  const tStats = await getTranslations("ProfileStats");
  const tPerfil = await getTranslations("Perfil");
  const supabase = await createClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "id, username, display_name, avatar_url, city, country, skate_type, skate_style, skill_level, bio, instagram_handle"
    )
    .eq("username", username)
    .maybeSingle()
    .overrideTypes<
      {
        id: string;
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
      } | null,
      { merge: false }
    >();

  if (!profile) {
    notFound();
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const relationship =
    user && user.id !== profile.id ? await getBuddyRelationship(supabase, user.id, profile.id) : null;

  const [{ data: upcoming }, gamification, activityStats] = await Promise.all([
    supabase
      .from("event_attendees")
      .select("events!inner ( id, title, starts_at )")
      .eq("profile_id", profile.id)
      .eq("status", "asistire")
      .gt("events.starts_at", new Date().toISOString())
      .order("starts_at", { referencedTable: "events", ascending: true })
      .overrideTypes<{ events: { id: string; title: string; starts_at: string } }[], { merge: false }>(),
    getGamificationData(supabase, profile.id),
    getProfileActivityStats(supabase, profile.id),
  ]);

  const location = [profile.city, profile.country].filter(Boolean).join(", ");
  const label = (tr: { has: (k: string) => boolean; (k: string): string }, key: string | null) =>
    key ? (tr.has(key) ? tr(key) : key) : null;
  const tags = [
    label(tSkateType, profile.skate_type),
    label(tSkateStyle, profile.skate_style),
    label(tDifficulty, profile.skill_level),
  ].filter((v): v is string => Boolean(v));
  const earnedCount = gamification.allBadges.filter((b) => gamification.earnedBadgeIds.has(b.id)).length;
  const isOther = Boolean(user && user.id !== profile.id);

  return (
    <main className="relative min-h-screen bg-zinc-950 px-4 py-12 overflow-x-clip">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 overflow-hidden" aria-hidden>
        <div className="absolute -top-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-amber-400/10 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-2xl space-y-8">
        <Link transitionTypes={["nav-back"]} href="/eventos" className="inline-block text-sm text-amber-400 hover:underline">
          {t("back")}
        </Link>

        <ProfileHero
          username={profile.username}
          displayName={profile.display_name}
          avatarUrl={profile.avatar_url}
          levelLabel={tGamification("levelShort", { level: gamification.level })}
          location={location || null}
          tags={tags}
          instagramHandle={profile.instagram_handle}
          bio={profile.bio}
        >
          {user?.id === profile.id && (
            <Link href="/perfil#editar" className="btn-premium inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm">
              <span aria-hidden>✎</span> {tPerfil("editTitle")}
            </Link>
          )}
          {relationship && (
            <>
              <BuddyButton otherUserId={profile.id} initialRelationship={relationship} />
              {relationship.state === "buddies" && (
                <Link
                  href={`/chat/directo/${profile.username}`}
                  className="btn-ghost inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm font-medium text-emerald-300 hover:border-emerald-400 hover:text-emerald-200"
                >
                  <span aria-hidden>💬</span> {t("sendMessage")}
                </Link>
              )}
            </>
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

        <section>
          <ProfileSectionTitle>{t("upcomingTitle")}</ProfileSectionTitle>
          {upcoming && upcoming.length > 0 ? (
            <ul className="space-y-3">
              {upcoming.map((rsvp) => (
                <li key={rsvp.events.id}>
                  <ProfileRideRow id={rsvp.events.id} title={rsvp.events.title} startsAt={rsvp.events.starts_at} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState emoji="🗓️" compact>
              {t("noUpcoming")}
            </EmptyState>
          )}
        </section>

        {isOther && (
          <div className="pt-2">
            <ReportContentButton targetType="profile" targetId={profile.id} />
          </div>
        )}
      </div>
    </main>
  );
}
