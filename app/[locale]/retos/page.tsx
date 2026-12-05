// Archivo: app/[locale]/retos/page.tsx
// Server Component público: retos semanales globales (lunes a domingo, UTC)
// con dos rankings, elegidos con ?ranking=:
//   - "rsvp" (por defecto): confirmaciones de asistencia de la semana,
//     calculado sobre xp_events ('confirmar_asistencia', que solo se otorga
//     una vez por evento y usuario).
//   - "km": kilómetros patinados con GPS, vía la función SECURITY DEFINER
//     weekly_km_ranking() (ver 20261205000300_weekly_km_ranking.sql), que
//     solo expone el total semanal de cada usuario.
// Ambos respetan profiles.hide_from_rankings.
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { Avatar } from "@/components/avatar";
import { Card } from "@/components/card";
import { PageHeader, AmberChunk } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { FilterChip } from "@/components/filter-chip";
import { Reveal } from "@/components/reveal";

// Medallas del podio; a partir del 4º puesto se muestra el número.
const MEDALS: readonly string[] = ["🥇", "🥈", "🥉"];

const TOP_N = 10;

// Lunes 00:00 UTC de la semana en curso.
function startOfWeekUtc(now: Date): Date {
  const daysSinceMonday = (now.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysSinceMonday));
}

const DATE_LOCALES: Record<string, string> = { es: "es-ES", en: "en-US", fr: "fr-FR" };

type RankingMode = "rsvp" | "km";

type RankingEntry = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  value: number;
  /** Puesto en el ranking (1 = primero). */
  position: number;
};

type RankingResult = {
  entries: RankingEntry[];
  myPosition: number | null;
  iAmHidden: boolean;
};

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

async function getRsvpRanking(
  supabase: SupabaseServerClient,
  weekStart: Date,
  userId: string | null
): Promise<RankingResult> {
  const { data: xpRows } = await supabase
    .from("xp_events")
    .select("user_id")
    .eq("action", "confirmar_asistencia")
    .gte("created_at", weekStart.toISOString())
    .overrideTypes<{ user_id: string }[], { merge: false }>();

  const countsByUser = new Map<string, number>();
  for (const row of xpRows ?? []) {
    countsByUser.set(row.user_id, (countsByUser.get(row.user_id) ?? 0) + 1);
  }

  let entries: RankingEntry[] = [];
  if (countsByUser.size > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, username, display_name, avatar_url, hide_from_rankings")
      .in("id", [...countsByUser.keys()])
      .overrideTypes<
        {
          id: string;
          username: string;
          display_name: string | null;
          avatar_url: string | null;
          hide_from_rankings: boolean;
        }[],
        { merge: false }
      >();

    entries = (profiles ?? [])
      .filter((p) => !p.hide_from_rankings)
      .map((p) => ({
        id: p.id,
        username: p.username,
        display_name: p.display_name,
        avatar_url: p.avatar_url,
        value: countsByUser.get(p.id) ?? 0,
      }))
      .sort((a, b) => b.value - a.value || a.username.localeCompare(b.username))
      .map((entry, index) => ({ ...entry, position: index + 1 }));
  }

  // Mi situación: posición en el ranking, u oculto por elección propia.
  let myPosition: number | null = null;
  let iAmHidden = false;
  if (userId) {
    const index = entries.findIndex((p) => p.id === userId);
    if (index >= 0) {
      myPosition = index + 1;
    } else if (countsByUser.has(userId)) {
      const { data: me } = await supabase
        .from("profiles")
        .select("hide_from_rankings")
        .eq("id", userId)
        .maybeSingle()
        .overrideTypes<{ hide_from_rankings: boolean } | null, { merge: false }>();
      iAmHidden = Boolean(me?.hide_from_rankings);
    }
  }

  return { entries: entries.slice(0, TOP_N), myPosition, iAmHidden };
}

async function getKmRanking(supabase: SupabaseServerClient, userId: string | null): Promise<RankingResult> {
  const { data, error } = await supabase.rpc("weekly_km_ranking", { p_limit: TOP_N });

  if (error) {
    console.error("weekly_km_ranking:", error.message);
    return { entries: [], myPosition: null, iAmHidden: false };
  }

  // numeric llega como string desde PostgREST.
  const rows = (data ?? []) as {
    rank: number | null;
    user_id: string;
    username: string;
    display_name: string | null;
    avatar_url: string | null;
    total_km: number | string;
    is_hidden: boolean;
  }[];
  const me = userId ? rows.find((r) => r.user_id === userId) : undefined;

  return {
    entries: rows
      .filter((r) => !r.is_hidden && r.rank !== null && r.rank <= TOP_N)
      .map((r) => ({
        id: r.user_id,
        username: r.username,
        display_name: r.display_name,
        avatar_url: r.avatar_url,
        value: Number(r.total_km),
        position: r.rank as number,
      })),
    myPosition: me && !me.is_hidden ? me.rank : null,
    iAmHidden: Boolean(me?.is_hidden),
  };
}

export default async function RetosPage({
  searchParams,
}: {
  searchParams: Promise<{ ranking?: string }>;
}) {
  const { ranking: rankingParam } = await searchParams;
  const mode: RankingMode = rankingParam === "km" ? "km" : "rsvp";

  const t = await getTranslations("Retos");
  const locale = await getLocale();
  const supabase = await createClient();

  const weekStart = startOfWeekUtc(new Date());
  const weekEnd = new Date(weekStart.getTime() + 6 * 86_400_000);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const userId = user?.id ?? null;

  const { entries, myPosition, iAmHidden } =
    mode === "km" ? await getKmRanking(supabase, userId) : await getRsvpRanking(supabase, weekStart, userId);

  const dateFormat = new Intl.DateTimeFormat(DATE_LOCALES[locale] ?? locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const kmFormat = new Intl.NumberFormat(DATE_LOCALES[locale] ?? locale, { maximumFractionDigits: 1 });

  function formatValue(value: number) {
    return mode === "km" ? t("kmValue", { km: kmFormat.format(value) }) : t("rsvpCount", { count: value });
  }

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16">
      <div className="mx-auto max-w-2xl">
        <PageHeader
          title={t.rich("title", { amber: AmberChunk })}
          subtitle={
            <>
              {mode === "km" ? t("subtitleKm") : t("subtitle")}
              <span className="block text-sm text-zinc-500 mt-1">
                {t("weekRange", { from: dateFormat.format(weekStart), to: dateFormat.format(weekEnd) })}
              </span>
            </>
          }
        />

        <nav className="-mt-4 mb-8 flex gap-2" aria-label={t("tabsLabel")}>
          <FilterChip active={mode === "rsvp"} href="/retos">
            🗓️ {t("tabRsvp")}
          </FilterChip>
          <FilterChip active={mode === "km"} href={{ pathname: "/retos", query: { ranking: "km" } }}>
            🛼 {t("tabKm")}
          </FilterChip>
        </nav>

        {entries.length === 0 ? (
          <EmptyState
            emoji={mode === "km" ? "🛼" : "🏆"}
            cta={
              <Link
                href={mode === "km" ? "/actividades/nueva" : "/eventos"}
                className="text-amber-400 hover:underline"
              >
                {mode === "km" ? t("emptyKmCta") : t("emptyCta")}
              </Link>
            }
          >
            <p>{mode === "km" ? t("emptyKm") : t("empty")}</p>
          </EmptyState>
        ) : (
          <ol className="space-y-3">
            {entries.map((entry, index) => {
              const medal = MEDALS[entry.position - 1];
              return (
                <li key={entry.id}>
                  <Reveal delay={Math.min(index * 50, 250)}>
                    <Card
                      className={`flex items-center gap-4 p-4 ${
                        index === 0 ? "border-amber-400/40 shadow-glow-soft" : ""
                      }`}
                    >
                      <span
                        className={`w-8 shrink-0 text-center font-bold ${
                          medal ? "text-2xl" : "text-lg text-zinc-500"
                        }`}
                        aria-label={String(entry.position)}
                      >
                        {medal ?? entry.position}
                      </span>
                      <Avatar
                        username={entry.username}
                        avatarUrl={entry.avatar_url}
                        size={index === 0 ? 48 : 40}
                        className={index === 0 ? "ring-2 ring-amber-400/50" : undefined}
                      />
                      <Link
                        href={`/u/${entry.username}`}
                        className="min-w-0 flex-1 truncate text-white font-medium hover:text-amber-400 transition"
                      >
                        {entry.display_name || entry.username}
                      </Link>
                      <span className="shrink-0 rounded-full bg-amber-400/10 text-amber-400 px-2.5 py-1 text-xs font-medium">
                        {formatValue(entry.value)}
                      </span>
                    </Card>
                  </Reveal>
                </li>
              );
            })}
          </ol>
        )}

        {mode === "km" && <p className="text-xs text-zinc-500 mt-4">{t("kmRulesNote")}</p>}

        {myPosition !== null && (
          <p className="text-sm text-zinc-400 mt-6">{t("yourPosition", { position: myPosition })}</p>
        )}
        {iAmHidden && (
          <p className="text-sm text-zinc-500 mt-6">
            {t("youAreHidden")}{" "}
            <Link href="/perfil" className="text-amber-400 hover:underline">
              {t("youAreHiddenLink")}
            </Link>
          </p>
        )}
      </div>
    </main>
  );
}
