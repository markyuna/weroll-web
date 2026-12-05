// Archivo: components/activity-visibility-toggle.tsx
// Client component: el dueño cambia una actividad entre privada y pública
// desde su detalle (antes solo se podía elegir al crearla). Al hacerla
// pública aparece en el feed de la comunidad y de sus buddies.
"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { setActivityVisibility } from "@/lib/activity-actions";
import type { ActivityVisibility } from "@/lib/activities";

export function ActivityVisibilityToggle({
  activityId,
  initialVisibility,
}: {
  activityId: string;
  initialVisibility: ActivityVisibility;
}) {
  const t = useTranslations("ActivityDetail");
  const router = useRouter();
  const [visibility, setVisibility] = useState(initialVisibility);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(false);

  const next: ActivityVisibility = visibility === "public" ? "private" : "public";

  function handleClick() {
    setError(false);
    startTransition(async () => {
      const result = await setActivityVisibility(activityId, next);
      if (result.error) {
        setError(true);
        return;
      }
      setVisibility(next);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <span className={visibility === "public" ? "text-emerald-400" : "text-zinc-400"}>
        {visibility === "public" ? t("visibilityPublicStatus") : t("visibilityPrivateStatus")}
      </span>
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        className="rounded-lg border border-zinc-700 px-3 py-1 text-xs font-medium text-zinc-300 hover:border-amber-400/60 hover:text-amber-300 transition disabled:opacity-60"
      >
        {next === "public" ? t("makePublic") : t("makePrivate")}
      </button>
      {error && <span className="text-xs text-red-400">{t("visibilityError")}</span>}
    </div>
  );
}
