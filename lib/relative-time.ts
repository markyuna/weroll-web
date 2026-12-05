const RTF_LOCALES: Record<string, string> = { es: "es-ES", en: "en-US", fr: "fr-FR" };

export function formatRelativeTime(iso: string, locale: string): string {
  const rtf = new Intl.RelativeTimeFormat(RTF_LOCALES[locale] ?? locale, { numeric: "auto" });
  const diffMs = new Date(iso).getTime() - Date.now();
  const diffMin = Math.round(diffMs / 60000);
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, "minute");
  const diffHour = Math.round(diffMin / 60);
  if (Math.abs(diffHour) < 24) return rtf.format(diffHour, "hour");
  // Sin esto, algo de hace 10 días salía como "hace 240 horas".
  const diffDay = Math.round(diffHour / 24);
  if (Math.abs(diffDay) < 30) return rtf.format(diffDay, "day");
  return rtf.format(Math.round(diffDay / 30), "month");
}
