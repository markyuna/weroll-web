// Archivo: app/[locale]/actividades/page.tsx
// Server Component: privada, historial de actividades propias con filtro
// por tipo de patín. La más reciente se destaca (featured).
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { ACTIVITY_SKATE_TYPES, getUserActivities, type ActivitySkateType } from "@/lib/activities";
import { ActivityCard } from "@/components/activity-card";
import { PageHeader, AmberChunk } from "@/components/page-header";
import { FilterChip } from "@/components/filter-chip";
import { EmptyState } from "@/components/empty-state";
import { Reveal } from "@/components/reveal";
import { Link } from "@/i18n/navigation";

export default async function ActividadesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const locale = await getLocale();
  const t = await getTranslations("Actividades");
  const tSkateType = await getTranslations("SkateType");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect({ href: "/login", locale });
    return;
  }

  const sp = await searchParams;
  const skateTypeParam = typeof sp.skate_type === "string" ? sp.skate_type : undefined;
  const skateType = ACTIVITY_SKATE_TYPES.includes(skateTypeParam as ActivitySkateType)
    ? (skateTypeParam as ActivitySkateType)
    : undefined;

  const { data: activities, error } = await getUserActivities(supabase, user.id, { skateType });
  const items = activities ?? [];

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16">
      <div className="mx-auto max-w-3xl">
        <PageHeader
          title={t.rich("title", { amber: AmberChunk })}
          subtitle={t("subtitle")}
          action={
            <div className="flex items-center gap-4">
              <Link href="/actividades/feed" className="text-sm text-amber-400 hover:underline">
                {t("feedLink")}
              </Link>
              <Link
                href="/actividades/nueva"
                className="inline-block rounded-lg bg-gradient-brand text-zinc-950 font-semibold px-4 py-2 text-sm shadow-glow transition duration-300 hover:shadow-glow-strong hover:-translate-y-0.5 hover:brightness-110"
              >
                {t("createCta")}
              </Link>
            </div>
          }
        />

        <div className="-mt-4 mb-6 flex flex-wrap items-center gap-2 text-sm">
          <FilterChip href="/actividades" active={!skateType}>
            {t("filterAll")}
          </FilterChip>
          {ACTIVITY_SKATE_TYPES.map((type) => (
            <FilterChip key={type} href={`/actividades?skate_type=${type}`} active={skateType === type}>
              {tSkateType(type)}
            </FilterChip>
          ))}
        </div>

        {error && <p className="text-sm text-red-400">{t("loadError")}</p>}

        {!error && items.length === 0 && (
          <EmptyState
            emoji="📍"
            cta={
              <Link href="/actividades/nueva" className="text-sm text-amber-400 hover:underline">
                {t("createCta")}
              </Link>
            }
          >
            <p>{t("empty")}</p>
          </EmptyState>
        )}

        <ul className="space-y-4">
          {items.map((activity, i) => (
            <li key={activity.id}>
              <Reveal delay={Math.min(i * 50, 250)}>
                <ActivityCard activity={activity} featured={i === 0} />
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
