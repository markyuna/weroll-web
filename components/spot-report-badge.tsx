// Archivo: components/spot-report-badge.tsx
// Client component (aunque se use desde Server Components): muestra el
// último reporte de estado de un spot si tiene menos de 24h.
// variant "inline" (popup del mapa): línea de texto. variant "pill" (tarjeta
// de spot): píldora de cristal teñida según el tipo de reporte.
"use client";

import { useLocale, useTranslations } from "next-intl";
import { REPORT_ICONS, type SpotReport } from "@/lib/spot-reports";
import { formatRelativeTime } from "@/lib/relative-time";

const PILL_TONES: Record<string, string> = {
  todo_ok: "border-emerald-400/40 text-emerald-200",
  superficie_mojada: "border-sky-400/40 text-sky-200",
  obras: "border-amber-400/40 text-amber-200",
  vidrios: "border-rose-400/40 text-rose-200",
  evento_multitudinario: "border-violet-400/40 text-violet-200",
};

export function SpotReportBadge({
  report,
  variant = "inline",
}: {
  report: SpotReport | null;
  variant?: "inline" | "pill";
}) {
  const t = useTranslations("SpotReport");
  const locale = useLocale();

  if (!report) return null;

  const icon = REPORT_ICONS[report.report_type] ?? "";
  const label = t(`types.${report.report_type}`);
  const when = formatRelativeTime(report.created_at, locale);

  if (variant === "pill") {
    return (
      <span
        title={report.comment ?? undefined}
        className={`inline-flex max-w-full items-center gap-1.5 rounded-full border bg-zinc-950/70 px-2.5 py-1 text-xs font-medium shadow-lg shadow-black/30 backdrop-blur-md ${
          PILL_TONES[report.report_type] ?? "border-zinc-600 text-zinc-200"
        }`}
      >
        <span aria-hidden>{icon}</span>
        <span className="truncate">{label}</span>
        <span className="shrink-0 text-zinc-400">· {when}</span>
      </span>
    );
  }

  return (
    <p className="text-xs text-zinc-400 mt-2">
      {icon} {label} · {when}
    </p>
  );
}
