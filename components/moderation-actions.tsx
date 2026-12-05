// Archivo: components/moderation-actions.tsx
// Client components del panel /moderacion:
//   - ModerationTargetActions: cerrar las denuncias abiertas de un objetivo
//     (descartar / resolver / retirar contenido) con nota opcional. Retirar
//     pide confirmación porque borra el contenido (o limpia el perfil).
//   - ContactHandledToggle: marcar un mensaje de contacto como atendido.
"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { moderateTarget, setContactHandled, type ModerationAction } from "@/lib/moderation-actions";
import { RESOLUTION_NOTE_MAX, type ReportTargetType } from "@/lib/moderation";

export function ModerationTargetActions({
  targetType,
  targetId,
  targetExists,
}: {
  targetType: ReportTargetType;
  targetId: string;
  targetExists: boolean;
}) {
  const t = useTranslations("Moderation");
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: ModerationAction) {
    if (action === "remove" && !window.confirm(t(`confirmRemove.${targetType}`))) return;
    setError(null);
    startTransition(async () => {
      const result = await moderateTarget({ targetType, targetId, action, note });
      if (result.error) {
        setError(t(`errors.${result.error}`));
        return;
      }
      router.refresh();
    });
  }

  const buttonBase =
    "rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed";

  return (
    <div className="mt-4 border-t border-zinc-800 pt-4">
      <label className="block">
        <span className="sr-only">{t("noteLabel")}</span>
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={RESOLUTION_NOTE_MAX}
          placeholder={t("notePlaceholder")}
          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
        />
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {targetExists && (
          <button
            type="button"
            disabled={pending}
            onClick={() => run("remove")}
            className={`${buttonBase} bg-red-500/90 text-white hover:bg-red-500`}
          >
            {t(`remove.${targetType}`)}
          </button>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() => run("resolve")}
          className={`${buttonBase} border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10`}
        >
          {t("resolve")}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => run("dismiss")}
          className={`${buttonBase} border border-zinc-700 text-zinc-300 hover:border-zinc-500 hover:text-white`}
        >
          {t("dismiss")}
        </button>
        {error && (
          <span role="alert" className="text-xs text-red-400">
            {error}
          </span>
        )}
      </div>
    </div>
  );
}

export function ContactHandledToggle({ messageId, handled }: { messageId: string; handled: boolean }) {
  const t = useTranslations("Moderation");
  const router = useRouter();
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  function handleClick() {
    setError(false);
    startTransition(async () => {
      const result = await setContactHandled(messageId, !handled);
      if (result.error) {
        setError(true);
        return;
      }
      router.refresh();
    });
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        className="rounded-lg border border-zinc-700 px-3 py-1 text-xs font-medium text-zinc-300 transition hover:border-amber-400/60 hover:text-amber-300 disabled:opacity-60"
      >
        {handled ? t("contactMarkPending") : t("contactMarkHandled")}
      </button>
      {error && <span className="text-xs text-red-400">{t("errors.submit")}</span>}
    </span>
  );
}
