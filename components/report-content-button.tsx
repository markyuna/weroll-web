// Archivo: components/report-content-button.tsx
// Client component: enlace discreto "Denunciar" que despliega un pequeño
// formulario (motivo + detalles opcionales) y crea una denuncia para el
// panel de moderación. No confundir con components/report-button.tsx,
// que es el aviso de estado de un spot (mojado, obras…).
"use client";

import { useId, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { reportContent, type ReportErrorCode } from "@/lib/moderation-actions";
import { REPORT_DETAILS_MAX, REPORT_REASONS, type ReportReason, type ReportTargetType } from "@/lib/moderation";

export function ReportContentButton({
  targetType,
  targetId,
  className = "",
}: {
  targetType: ReportTargetType;
  targetId: string;
  className?: string;
}) {
  const t = useTranslations("Report");
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [error, setError] = useState<ReportErrorCode | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  if (done) {
    return (
      <p role="status" className={`text-xs text-emerald-400 ${className}`}>
        {t("thanks")}
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`text-xs text-zinc-500 hover:text-red-400 transition ${className}`}
      >
        ⚑ {t(`button.${targetType}`)}
      </button>
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason) return;
    setError(null);
    startTransition(async () => {
      const result = await reportContent({ targetType, targetId, reason, details });
      if (result.error) {
        setError(result.error);
        return;
      }
      setDone(true);
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-labelledby={`${formId}-title`}
      className={`rounded-card border border-zinc-800 bg-zinc-900/80 p-4 text-sm ${className}`}
    >
      <p id={`${formId}-title`} className="font-medium text-white">
        {t(`title.${targetType}`)}
      </p>
      <p className="mt-1 text-xs text-zinc-500">{t("hint")}</p>

      <fieldset className="mt-3 space-y-1.5">
        <legend className="sr-only">{t("reasonLabel")}</legend>
        {REPORT_REASONS.map((r) => (
          <label key={r} className="flex cursor-pointer items-center gap-2 text-zinc-300">
            <input
              type="radio"
              name={`${formId}-reason`}
              value={r}
              checked={reason === r}
              onChange={() => setReason(r)}
              className="accent-amber-400"
            />
            {t(`reasons.${r}`)}
          </label>
        ))}
      </fieldset>

      <label className="mt-3 block">
        <span className="text-xs text-zinc-400">{t("detailsLabel")}</span>
        <textarea
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          maxLength={REPORT_DETAILS_MAX}
          rows={3}
          className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
          placeholder={t("detailsPlaceholder")}
        />
      </label>

      {error && (
        <p role="alert" className="mt-2 text-xs text-red-400">
          {t(`errors.${error}`)}
        </p>
      )}

      <div className="mt-3 flex items-center gap-3">
        <button
          type="submit"
          disabled={!reason || pending}
          className="rounded-lg bg-red-500/90 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-500 disabled:opacity-50"
        >
          {pending ? t("sending") : t("submit")}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
          className="text-xs text-zinc-400 hover:text-white transition"
        >
          {t("cancel")}
        </button>
      </div>
    </form>
  );
}
