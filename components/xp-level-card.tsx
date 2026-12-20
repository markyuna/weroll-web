// Archivo: components/xp-level-card.tsx
// Server Component: medallón del nivel con un anillo de progreso (conic
// gradient), XP total y barra con brillo hacia el siguiente nivel.
import { getTranslations } from "next-intl/server";
import type { GamificationData } from "@/lib/gamification";

export async function XpLevelCard({ data }: { data: GamificationData }) {
  const t = await getTranslations("Gamification");
  const { totalXp, level, currentLevelXp, nextLevelXp, progress } = data;
  const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));
  const remaining = Math.max(0, nextLevelXp - totalXp);

  return (
    <div className="animate-fade-up relative overflow-hidden rounded-card border border-zinc-800 bg-gradient-to-br from-zinc-900 via-zinc-900 to-amber-950/40 p-5">
      <div aria-hidden className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-amber-400/10 blur-3xl" />

      <div className="relative flex items-center gap-5">
        {/* Medallón: anillo de progreso alrededor del número de nivel. */}
        <div
          className="relative grid h-20 w-20 shrink-0 place-items-center rounded-full p-[5px] shadow-[0_8px_30px_-8px_rgb(249_115_22/0.5)]"
          style={{
            background: `conic-gradient(from -90deg, #fcd34d 0%, #f97316 ${pct}%, rgb(39 39 42) ${pct}%)`,
          }}
          role="img"
          aria-label={t("level", { level })}
        >
          <div className="grid h-full w-full place-items-center rounded-full bg-zinc-900">
            <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-zinc-500">{t("levelWord")}</span>
            <span className="font-display -mt-1 text-3xl leading-none text-gradient-brand">{level}</span>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-display text-2xl uppercase leading-none text-white">{t("level", { level })}</p>
            <p className="shrink-0 text-sm font-semibold text-amber-300">{t("xpTotal", { xp: totalXp })}</p>
          </div>

          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-zinc-800/90 shadow-inner shadow-black/40">
            <div
              className="xp-bar relative h-full rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500"
              style={{ width: `${pct}%` }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 text-xs">
            <span className="text-zinc-500">
              {t("progressToNext", { current: totalXp - currentLevelXp, needed: nextLevelXp - currentLevelXp })}
            </span>
            <span className="shrink-0 font-medium text-zinc-400">{t("toNextLevel", { xp: remaining, next: level + 1 })}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
