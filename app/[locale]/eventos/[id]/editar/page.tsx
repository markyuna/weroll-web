// Archivo: app/[locale]/eventos/[id]/editar/page.tsx
// Server Component: formulario de edición, solo para el organizador.
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { DeleteEventButton } from "@/components/delete-event-button";
import { EventLocationPickerLoader } from "@/components/event-location-picker-loader";
import { updateEvent, deleteEvent } from "./actions";

function toLocalInputValue(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default async function EditarEventoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { id } = await params;
  const locale = await getLocale();
  const t = await getTranslations("EventoNuevo");
  const tEdit = await getTranslations("EventoEditar");
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect({ href: "/login", locale });
    return;
  }

  const { data: event } = await supabase
    .from("events")
    .select(
      "id, title, description, organizer_id, spot_id, starts_at, distance_km, max_participants, difficulty, latitude, longitude"
    )
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<
      {
        id: string;
        title: string;
        description: string | null;
        organizer_id: string;
        spot_id: string | null;
        starts_at: string;
        distance_km: number | null;
        max_participants: number | null;
        difficulty: string | null;
        latitude: number | null;
        longitude: number | null;
      } | null,
      { merge: false }
    >();

  if (!event) notFound();
  if (event.organizer_id !== user.id) {
    redirect({ href: `/eventos/${id}`, locale });
    return;
  }

  const { data: spots } = await supabase
    .from("spots")
    .select("id, name, city")
    .order("name", { ascending: true })
    .overrideTypes<{ id: string; name: string; city: string | null }[], { merge: false }>();

  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : null;
  const field = (name: string, fallback: string) =>
    typeof sp[name] === "string" ? (sp[name] as string) : fallback;

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16">
      <div className="mx-auto max-w-lg">
        <Link transitionTypes={["nav-back"]} href={`/eventos/${id}`} className="text-sm text-amber-400 hover:underline">
          {tEdit("back")}
        </Link>

        <h1 className="text-3xl font-bold text-white mt-4 mb-1">
          {tEdit.rich("title", {
            amber: (chunks) => <span className="text-gradient-brand">{chunks}</span>,
          })}
        </h1>
        <p className="text-zinc-400 mb-8">{tEdit("subtitle")}</p>

        {error && (
          <p className="form-alert mb-4">
            {error}
          </p>
        )}

        <form action={updateEvent.bind(null, id)} className="space-y-4">
          <div>
            <label htmlFor="title" className="field-label">
              {t("fieldTitle")}
            </label>
            <input
              id="title"
              name="title"
              type="text"
              required
              defaultValue={field("title", event.title)}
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
              defaultValue={field("description", event.description ?? "")}
              className="field w-full"
            />
          </div>

          <div>
            <label htmlFor="spot_id" className="field-label">
              {t("fieldSpot")}
            </label>
            <select
              id="spot_id"
              name="spot_id"
              defaultValue={field("spot_id", event.spot_id ?? "")}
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
            <EventLocationPickerLoader
              initialPoint={
                !event.spot_id && event.latitude != null && event.longitude != null
                  ? [event.latitude, event.longitude]
                  : null
              }
            />
          </div>

          <div>
            <label htmlFor="starts_at" className="field-label">
              {t("fieldStartsAt")}
            </label>
            <input
              id="starts_at"
              name="starts_at"
              type="datetime-local"
              required
              defaultValue={field("starts_at", toLocalInputValue(event.starts_at))}
              className="field w-full"
            />
          </div>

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
                defaultValue={field("distance_km", event.distance_km != null ? String(event.distance_km) : "")}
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
                defaultValue={field(
                  "max_participants",
                  event.max_participants != null ? String(event.max_participants) : ""
                )}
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
              defaultValue={field("difficulty", event.difficulty ?? "")}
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

          <button
            type="submit"
            className="btn-premium w-full rounded-lg py-2 disabled:opacity-50"
          >
            {tEdit("submit")}
          </button>
        </form>

        <div className="mt-6 border-t border-zinc-800 pt-6">
          <DeleteEventButton onDelete={deleteEvent.bind(null, id)} />
        </div>
      </div>
    </main>
  );
}
