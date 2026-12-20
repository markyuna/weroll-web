// Archivo: components/badges-grid.tsx
// Server Component: grid de insignias. Las obtenidas llevan borde degradado,
// halo y el icono "vivo"; las bloqueadas, borde discontinuo, icono apagado
// y un candado. La descripción se ve siempre (antes solo en el title).
import { getTranslations } from "next-intl/server";
import { BADGE_ICONS } from "@/lib/gamification";

export async function BadgesGrid({
  allBadges,
  earnedBadgeIds,
}: {
  allBadges: { id: string; sort_order: number }[];
  earnedBadgeIds: Set<string>;
}) {
  const t = await getTranslations("Badges");
  const tGamification = await getTranslations("Gamification");

  if (allBadges.length === 0) return null;

  // Primero las obtenidas, manteniendo el orden del catálogo.
  const sorted = [...allBadges].sort(
    (a, b) => Number(earnedBadgeIds.has(b.id)) - Number(earnedBadgeIds.has(a.id)) || a.sort_order - b.sort_order
  );

  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {sorted.map((badge) => {
        const earned = earnedBadgeIds.has(badge.id);
        const icon = BADGE_ICONS[badge.id] ?? "🏅";
        return earned ? (
          <li
            key={badge.id}
            className="group/badge rounded-xl bg-gradient-to-br from-amber-300/70 via-orange-500/40 to-amber-400/10 p-px transition duration-300 ease-out-expo hover:-translate-y-0.5 hover:shadow-glow-soft"
          >
            <div className="relative flex h-full flex-col items-center overflow-hidden rounded-[11px] bg-zinc-900 px-3 py-4 text-center">
              <div aria-hidden className="pointer-events-none absolute -top-8 left-1/2 h-20 w-20 -translate-x-1/2 rounded-full bg-amber-400/20 blur-2xl" />
              <span className="relative grid h-12 w-12 place-items-center rounded-full bg-gradient-to-br from-amber-400/25 to-orange-500/10 text-2xl ring-1 ring-amber-400/30 transition-transform duration-500 ease-out-expo group-hover/badge:-rotate-6 group-hover/badge:scale-110">
                {icon}
              </span>
              <p className="relative mt-2 text-sm font-semibold text-white">{t(`${badge.id}.name`)}</p>
              <p className="relative mt-0.5 text-[11px] leading-snug text-zinc-400">{t(`${badge.id}.description`)}</p>
            </div>
          </li>
        ) : (
          <li
            key={badge.id}
            className="relative flex flex-col items-center rounded-xl border border-dashed border-zinc-700/80 bg-zinc-900/40 px-3 py-4 text-center"
          >
            <span className="sr-only">{tGamification("lockedBadge")}</span>
            <span aria-hidden className="absolute right-2 top-2 text-zinc-600">
              <LockIcon />
            </span>
            <span aria-hidden className="grid h-12 w-12 place-items-center rounded-full bg-zinc-800/70 text-2xl opacity-40 grayscale">
              {icon}
            </span>
            <p className="mt-2 text-sm font-medium text-zinc-500">{t(`${badge.id}.name`)}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-zinc-600">{t(`${badge.id}.description`)}</p>
          </li>
        );
      })}
    </ul>
  );
}

function LockIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5">
      <path
        fillRule="evenodd"
        d="M10 1a4.5 4.5 0 0 0-4.5 4.5V9H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-.5V5.5A4.5 4.5 0 0 0 10 1Zm3 8V5.5a3 3 0 1 0-6 0V9h6Z"
        clipRule="evenodd"
      />
    </svg>
  );
}
