// Archivo: app/[locale]/eventos/nuevo/page.tsx
// Server Component: solo para usuarios autenticados; redirige a /login si no hay sesión.
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { RouteBuilderLoader } from "@/components/route-builder-loader";
import { EventLocationPickerLoader } from "@/components/event-location-picker-loader";
import { RecurrenceFields } from "@/components/recurrence-fields";
import { BuddyInvitePicker } from "@/components/buddy-invite-picker";
import { getMyBuddies } from "@/lib/buddy-requests";
import { createEvent } from "./actions";

export default async function NuevoEventoPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const locale = await getLocale();
  const t = await getTranslations("EventoNuevo");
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
  const field = (name: string) => (typeof sp[name] === "string" ? (sp[name] as string) : "");

  const [{ data: spots }, { data: myGroups }, myBuddies] = await Promise.all([
    supabase
      .from("spots")
      .select("id, name, city, latitude, longitude")
      .order("name", { ascending: true })
      .overrideTypes<
        { id: string; name: string; city: string | null; latitude: number; longitude: number }[],
        { merge: false }
      >(),
    supabase
      .from("group_members")
      .select("groups ( id, name )")
      .eq("profile_id", user.id)
      .overrideTypes<{ groups: { id: string; name: string } | null }[], { merge: false }>(),
    getMyBuddies(supabase, user.id),
  ]);

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16">
      <div className="mx-auto max-w-lg">
        <Link transitionTypes={["nav-back"]} href="/eventos" className="text-sm text-amber-400 hover:underline">
          {t("back")}
        </Link>

        <h1 className="text-3xl font-bold text-white mt-4 mb-1">
          {t.rich("title", {
            amber: (chunks) => <span className="text-gradient-brand">{chunks}</span>,
          })}
        </h1>
        <p className="text-zinc-400 mb-8">{t("subtitle")}</p>

        {error && (
          <p className="form-alert mb-4">
            {error}
          </p>
        )}

        <form action={createEvent} className="space-y-4">
          <div>
            <label htmlFor="title" className="field-label">
              {t("fieldTitle")}
            </label>
            <input
              id="title"
              name="title"
              type="text"
              required
              defaultValue={field("title")}
              className="field w-full"
            />
          </div>

          <div>
            <label htmlFor="description" className="field-label">
              {t("fieldDescription")}
            </label>
            <textarea
              id="description"
              name="description"
              required
              rows={4}
              defaultValue={field("description")}
              className="field w-full"
            />
          </div>

          {(!spots || spots.length === 0) && (
            <div className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-3">
              <p className="text-sm text-amber-200">{t("noSpots")}</p>
              <Link
                href={{ pathname: "/spots", query: { returnTo: "/eventos/nuevo" } }}
                className="btn-premium mt-2 inline-block rounded-lg px-3 py-1.5 text-sm"
              >
                {t("noSpotsCta")}
              </Link>
            </div>
          )}

          <div>
            <label htmlFor="spot_id" className="field-label">
              {t("fieldSpot")}
            </label>
            <select
              id="spot_id"
              name="spot_id"
              defaultValue={field("spot_id")}
              className="field w-full"
            >
              <option value="">{t("fieldSpotPlaceholder")}</option>
              {spots?.map((spot) => (
                <option key={spot.id} value={spot.id}>
                  {spot.name}
                  {spot.city ? ` — ${spot.city}` : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <p className="text-sm text-zinc-500 mb-2">{t("orPickOnMap")}</p>
            <EventLocationPickerLoader />
          </div>

          <RouteBuilderLoader spots={spots ?? []} />

          {myGroups && myGroups.length > 0 && (
            <div>
              <label htmlFor="group_id" className="field-label">
                {t("fieldGroup")}
              </label>
              <select
                id="group_id"
                name="group_id"
                defaultValue={field("group_id")}
                className="field w-full"
              >
                <option value="">{t("fieldGroupNone")}</option>
                {myGroups.map(
                  (m) =>
                    m.groups && (
                      <option key={m.groups.id} value={m.groups.id}>
                        {m.groups.name}
                      </option>
                    )
                )}
              </select>
            </div>
          )}

          <RecurrenceFields
            defaultRecurrence={field("recurrence")}
            defaultDay={field("recurrence_day")}
            defaultTime={field("recurrence_time")}
            defaultStartsAt={field("starts_at")}
          />

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="distance_km" className="field-label">
                {t("fieldDistance")}
              </label>
              <input
                id="distance_km"
                name="distance_km"
                type="number"
                min="0"
                step="0.01"
                placeholder={t("fieldDistancePlaceholder")}
                defaultValue={field("distance_km")}
                className="field w-full"
              />
            </div>

            <div>
              <label htmlFor="max_participants" className="field-label">
                {t("fieldMaxParticipants")}
              </label>
              <input
                id="max_participants"
                name="max_participants"
                type="number"
                min="1"
                step="1"
                placeholder={t("fieldMaxParticipantsPlaceholder")}
                defaultValue={field("max_participants")}
                className="field w-full"
              />
            </div>
          </div>

          <div>
            <label htmlFor="difficulty" className="field-label">
              {t("fieldDifficulty")}
            </label>
            <select
              id="difficulty"
              name="difficulty"
              required
              defaultValue={field("difficulty")}
              className="field w-full"
            >
              <option value="" disabled>
                {t("fieldDifficultyPlaceholder")}
              </option>
              <option value="principiante">{t("difficultyPrincipiante")}</option>
              <option value="intermedio">{t("difficultyIntermedio")}</option>
              <option value="avanzado">{t("difficultyAvanzado")}</option>
            </select>
          </div>

          <BuddyInvitePicker buddies={myBuddies} />

          <button
            type="submit"
            className="btn-premium w-full rounded-lg py-2 disabled:opacity-50"
          >
            {t("submit")}
          </button>
        </form>
      </div>
    </main>
  );
}
