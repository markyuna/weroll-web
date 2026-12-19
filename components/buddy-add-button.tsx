// Archivo: components/buddy-add-button.tsx
// Client component: botón compacto para agregar a alguien como buddy desde
// una lista (Descubrir, "Nuevos en WeRoll"). Mismos estados y Server Actions
// que BuddyButton (perfil público), pero sin refrescar la página: el cambio
// solo afecta a este botón.
"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { acceptBuddyRequest, sendBuddyRequest } from "@/app/[locale]/buddies/actions";
import type { BuddyRelationship } from "@/lib/buddy-requests";

type State = BuddyRelationship["state"];

export function BuddyAddButton({
  otherUserId,
  initial,
  className = "",
}: {
  otherUserId: string;
  initial: State;
  className?: string;
}) {
  const t = useTranslations("BuddyButton");
  const [state, setState] = useState<State>(initial);
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function run(action: (id: string) => Promise<{ error?: string }>, next: State) {
    setFailed(false);
    startTransition(async () => {
      const result = await action(otherUserId);
      if (result.error) setFailed(true);
      else setState(next);
    });
  }

  const base = `inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition disabled:opacity-50 ${className}`;

  if (state === "buddies") {
    return (
      <span className={`${base} border border-amber-400/30 bg-amber-400/10 text-amber-300`}>{t("buddies")}</span>
    );
  }
  if (state === "sent") {
    return (
      <span className={`${base} border border-zinc-700 font-medium text-zinc-400`} role="status">
        ✓ {t("sent")}
      </span>
    );
  }

  const received = state === "received";
  return (
    <span className={`inline-flex flex-col ${className}`}>
      <button
        type="button"
        disabled={pending}
        aria-busy={pending}
        onClick={() => (received ? run(acceptBuddyRequest, "buddies") : run(sendBuddyRequest, "sent"))}
        className={`${base} w-full bg-gradient-brand text-zinc-950 hover:brightness-110`}
      >
        {received ? t("accept") : `+ ${t("add")}`}
      </button>
      {failed && (
        <span className="mt-1 text-xs text-red-400" role="alert">
          {t("error")}
        </span>
      )}
    </span>
  );
}
