// Archivo: lib/checkin.ts
// Check-in con QR en eventos. Las reglas viven en la base
// (supabase/migrations/20261206000000_event_qr_checkin.sql); estas
// constantes deben coincidir con ella y solo se usan para la UI.
export const CHECKIN_XP = 20;
export const CHECKIN_HABITUAL_COUNT = 5;
/** El check-in abre esta cantidad de minutos antes del inicio… */
export const CHECKIN_OPENS_BEFORE_MIN = 60;
/** …y cierra esta cantidad de horas después del inicio. */
export const CHECKIN_CLOSES_AFTER_HOURS = 6;

export type CheckinWindowState = "upcoming" | "open" | "closed";

export function getCheckinWindowState(startsAt: string, now = Date.now()): CheckinWindowState {
  const start = new Date(startsAt).getTime();
  if (now < start - CHECKIN_OPENS_BEFORE_MIN * 60_000) return "upcoming";
  if (now > start + CHECKIN_CLOSES_AFTER_HOURS * 3_600_000) return "closed";
  return "open";
}

/** El organizador puede corregir check-ins a mano hasta 7 días después (como organizer_set_checkin). */
export function canOrganizerEditCheckins(startsAt: string, now = Date.now()): boolean {
  return now < new Date(startsAt).getTime() + 7 * 86_400_000;
}

/** Ruta (sin locale) que codifica el QR; el proxy añade el idioma de quien escanea. */
export function checkinPath(eventId: string, code: string): string {
  return `/eventos/${eventId}/checkin?c=${encodeURIComponent(code)}`;
}

export type CheckinResult =
  | "ok"
  | "already"
  | "invalid_code"
  | "closed"
  | "organizer"
  | "not_found"
  | "not_authenticated"
  | "error";

const CHECKIN_RESULTS: readonly string[] = [
  "ok",
  "already",
  "invalid_code",
  "closed",
  "organizer",
  "not_found",
  "not_authenticated",
];

export function toCheckinResult(value: unknown): CheckinResult {
  return typeof value === "string" && CHECKIN_RESULTS.includes(value) ? (value as CheckinResult) : "error";
}
