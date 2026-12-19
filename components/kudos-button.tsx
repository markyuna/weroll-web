// Archivo: components/kudos-button.tsx
// Client component: botón de kudos de una actividad pública, con
// actualización optimista. Si el visitante no puede dar kudos (es el dueño
// o no inició sesión) se muestra solo el contador.
"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toggleKudos } from "@/lib/activity-actions";

export function KudosButton({
  activityId,
  initialCount,
  initialGiven,
  canGive,
}: {
  activityId: string;
  initialCount: number;
  initialGiven: boolean;
  canGive: boolean;
}) {
  const t = useTranslations("Kudos");
  const [count, setCount] = useState(initialCount);
  const [given, setGiven] = useState(initialGiven);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(false);

  if (!canGive) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm text-zinc-400" aria-label={t("countLabel", { count })}>
        <span aria-hidden="true">👏</span>
        {count}
      </span>
    );
  }

  function handleClick() {
    const previous = { count, given };
    setError(false);
    setGiven(!given);
    setCount(count + (given ? -1 : 1));
    startTransition(async () => {
      const result = await toggleKudos(activityId);
      if (result.error || result.given === undefined || result.count === undefined) {
        setGiven(previous.given);
        setCount(previous.count);
        setError(true);
        return;
      }
      setGiven(result.given);
      setCount(result.count);
    });
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        aria-pressed={given}
        title={given ? t("remove") : t("give")}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold transition duration-300 disabled:opacity-60 ${
          given
            ? "border-amber-300/60 bg-gradient-brand text-zinc-950 shadow-glow"
            : "border-zinc-700 bg-zinc-800/60 text-zinc-300 hover:border-amber-400/50 hover:bg-amber-400/10 hover:text-amber-300"
        }`}
      >
        {/* key: se vuelve a montar en cada cambio y repite el "pop". */}
        <span key={`${given}-${count}`} aria-hidden="true" className={given ? "animate-kudos-pop inline-block" : "inline-block"}>
          👏
        </span>
        <span>{given ? t("given") : t("give")}</span>
        <span className="tabular-nums">{count}</span>
      </button>
      {error && <span className="text-xs text-red-400">{t("error")}</span>}
    </span>
  );
}
