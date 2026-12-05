// Archivo: app/[locale]/actividades/feed/page.tsx
// Server Component: feed social de actividades públicas, con kudos.
//   - ?scope=buddies (por defecto): solo mis buddies aceptados.
//   - ?scope=all: toda la comunidad.
// Requiere sesión (los kudos y la pestaña de buddies dependen del usuario).
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { getMyBuddies } from "@/lib/buddy-requests";
import { getFeedActivities, getKudosSummaries } from "@/lib/activity-feed";
import { FeedActivityCard } from "@/components/feed-activity-card";
import { PageHeader, AmberChunk } from "@/components/page-header";
import { FilterChip } from "@/components/filter-chip";
import { EmptyState } from "@/components/empty-state";
import { Reveal } from "@/components/reveal";

export default async function ActivityFeedPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const locale = await getLocale();
  const t = await getTranslations("ActivityFeed");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect({ href: "/login", locale });
    return;
  }

  const { scope: scopeParam } = await searchParams;
  const scope: "buddies" | "all" = scopeParam === "all" ? "all" : "buddies";

  let hasBuddies = true;
  let userIds: string[] | undefined;
  if (scope === "buddies") {
    const buddies = await getMyBuddies(supabase, user.id);
    hasBuddies = buddies.length > 0;
    userIds = buddies.map((b) => b.id);
  }

  const activities = await getFeedActivities(supabase, { userIds });
  const kudos = await getKudosSummaries(
    supabase,
    activities.map((a) => a.id),
    user.id
  );

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16">
      <div className="mx-auto max-w-2xl">
        <PageHeader
          title={t.rich("title", { amber: AmberChunk })}
          subtitle={t("subtitle")}
          action={
            <Link href="/actividades" className="text-sm text-amber-400 hover:underline">
              {t("myActivitiesLink")}
            </Link>
          }
        />

        <nav className="-mt-4 mb-6 flex gap-2" aria-label={t("tabsLabel")}>
          <FilterChip active={scope === "buddies"} href="/actividades/feed">
            🤝 {t("tabBuddies")}
          </FilterChip>
          <FilterChip active={scope === "all"} href={{ pathname: "/actividades/feed", query: { scope: "all" } }}>
            🌍 {t("tabAll")}
          </FilterChip>
        </nav>

        {activities.length === 0 ? (
          <EmptyState
            emoji={scope === "buddies" && !hasBuddies ? "🤝" : "🛼"}
            cta={
              scope === "buddies" && !hasBuddies ? (
                <Link href="/buddies" className="text-sm text-amber-400 hover:underline">
                  {t("findBuddiesCta")}
                </Link>
              ) : (
                <Link href="/actividades/nueva" className="text-sm text-amber-400 hover:underline">
                  {t("createCta")}
                </Link>
              )
            }
          >
            <p>
              {scope === "buddies" && !hasBuddies
                ? t("emptyNoBuddies")
                : scope === "buddies"
                  ? t("emptyBuddies")
                  : t("emptyAll")}
            </p>
          </EmptyState>
        ) : (
          <ul className="space-y-4">
            {activities.map((activity, i) => (
              <li key={activity.id}>
                <Reveal delay={Math.min(i * 50, 250)}>
                  <FeedActivityCard
                    activity={activity}
                    kudos={kudos.get(activity.id) ?? { count: 0, given: false }}
                    viewerId={user.id}
                  />
                </Reveal>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-8 text-xs text-zinc-500">{t("privacyNote")}</p>
      </div>
    </main>
  );
}
