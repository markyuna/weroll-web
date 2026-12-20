// Archivo: app/[locale]/buddies/mapa/page.tsx
// Server Component: mapa en directo con la ubicación exacta de mis buddies
// que la comparten, y el botón para compartir / ocultar la mía.
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { getMyBuddies } from "@/lib/buddy-requests";
import { getFriendLocations, getSocialSettings } from "@/lib/social";
import { PageHeader, AmberChunk } from "@/components/page-header";
import { LocationShareToggle } from "@/components/location-share-toggle";
import { FriendsMapLoader } from "@/components/friends-map-loader";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Social" });
  return { title: `${t("mapMetaTitle")} · WeRoll` };
}

export default async function FriendsMapPage() {
  const locale = await getLocale();
  const t = await getTranslations("Social");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect({ href: "/login", locale });
    return;
  }

  const [buddies, settings, locations, { data: me }] = await Promise.all([
    getMyBuddies(supabase, user.id),
    getSocialSettings(supabase, user.id),
    getFriendLocations(supabase),
    supabase
      .from("profiles")
      .select("username, avatar_url")
      .eq("id", user.id)
      .maybeSingle()
      .overrideTypes<{ username: string; avatar_url: string | null } | null, { merge: false }>(),
  ]);

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16">
      <div className="mx-auto max-w-3xl">
        <Link transitionTypes={["nav-back"]} href="/buddies?tab=mis-buddies" className="text-sm text-amber-400 hover:underline">
          {t("backToBuddies")}
        </Link>
        <PageHeader className="mt-4" title={t.rich("mapTitle", { amber: AmberChunk })} subtitle={t("mapSubtitle")} />

        <div className="mb-6">
          <LocationShareToggle
            userId={user.id}
            initialSharing={settings.share_location}
            initialShowOnline={settings.show_online}
          />
        </div>

        {buddies.length === 0 ? (
          <p className="text-sm text-zinc-400">
            {t("noBuddies")}{" "}
            <Link href="/buddies" className="text-amber-400 hover:underline">
              {t("findBuddies")}
            </Link>
          </p>
        ) : (
          <FriendsMapLoader
            userId={user.id}
            me={{ username: me?.username ?? "?", avatar_url: me?.avatar_url ?? null }}
            buddies={buddies}
            initialLocations={locations}
          />
        )}

        <p className="mt-6 text-xs text-zinc-500">{t("privacyNote")}</p>
      </div>
    </main>
  );
}
