// Archivo: app/[locale]/grupos/nuevo/page.tsx
// Server Component: solo para usuarios autenticados; redirige a /login si no hay sesión.
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { BuddyInvitePicker } from "@/components/buddy-invite-picker";
import { getMyBuddies } from "@/lib/buddy-requests";
import { createGroup } from "./actions";

export default async function NuevoGrupoPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const locale = await getLocale();
  const t = await getTranslations("GrupoNuevo");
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
  const myBuddies = await getMyBuddies(supabase, user.id);

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16">
      <div className="mx-auto max-w-lg">
        <Link transitionTypes={["nav-back"]} href="/grupos" className="text-sm text-amber-400 hover:underline">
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

        <form action={createGroup} className="space-y-4">
          <div>
            <label htmlFor="name" className="field-label">
              {t("fieldName")}
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              defaultValue={field("name")}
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
              rows={3}
              defaultValue={field("description")}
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
                required
                defaultValue={field("city")}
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
                required
                defaultValue={field("country")}
                className="field w-full"
              />
            </div>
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
