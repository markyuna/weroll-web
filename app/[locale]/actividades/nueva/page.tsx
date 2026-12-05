// Archivo: app/[locale]/actividades/nueva/page.tsx
// Server Component: privada, requiere sesión. Trackea distancia/velocidad
// con el GPS del navegador (components/activity-tracker.tsx) y guarda al
// terminar vía server action (./actions.ts).
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { ActivityTracker } from "@/components/activity-tracker";
import { PageHeader, AmberChunk } from "@/components/page-header";
import { KM_XP_DAILY_CAP, KM_XP_PER_KM } from "@/lib/gamification";

export default async function ActividadNuevaPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const locale = await getLocale();
  const t = await getTranslations("ActivityTracker");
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

  const { data: spots } = await supabase
    .from("spots")
    .select("id, name, city")
    .order("name", { ascending: true })
    .overrideTypes<{ id: string; name: string; city: string | null }[], { merge: false }>();

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16">
      <div className="mx-auto max-w-2xl">
        <PageHeader
          title={t.rich("title", { amber: AmberChunk })}
          subtitle={t("subtitle")}
        />

        <p className="-mt-5 mb-8 text-sm text-amber-400/90">
          {t("xpHint", { xpPerKm: KM_XP_PER_KM, dailyCap: KM_XP_DAILY_CAP })}
        </p>

        {error && <p className="text-sm text-red-400 mb-4">{error}</p>}

        <ActivityTracker spots={spots ?? []} />
      </div>
    </main>
  );
}
