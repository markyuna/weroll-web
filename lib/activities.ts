// Archivo: lib/activities.ts
// Tipos, consultas y cálculo de métricas del tracking de distancia/velocidad
// ("actividades"). A diferencia de Roll with me (live_sessions), una
// actividad no transmite posición en tiempo real: se trackea enteramente en
// el cliente (ver components/activity-tracker.tsx) y se guarda de una sola
// vez al terminar.
import type { SupabaseClient } from "@supabase/supabase-js";
import { haversineDistanceKm, type LatLng } from "@/lib/geo";
import { roundCoordinate } from "@/lib/live-sessions";

export const ACTIVITY_SKATE_TYPES = ["inline", "quad"] as const;
export type ActivitySkateType = (typeof ACTIVITY_SKATE_TYPES)[number];

export type ActivityVisibility = "private" | "public";

export type TrackPoint = { lat: number; lng: number; timestamp: number };

export type ActivityListItem = {
  id: string;
  skate_type: ActivitySkateType;
  started_at: string;
  duration_seconds: number | null;
  distance_km: number | null;
  avg_pace_min_km: number | null;
  visibility: ActivityVisibility;
};

export type ActivityDetail = ActivityListItem & {
  user_id: string;
  ended_at: string | null;
  max_speed_kmh: number | null;
  route_path: LatLng[] | null;
  spot: { id: string; name: string; city: string | null } | null;
};

// ── Cálculo de métricas ─────────────────────────────────────────────────

// Por encima de esto, un salto entre dos puntos consecutivos es ruido de
// GPS (rebote de satélite, salto al recuperar señal en un túnel/edificio),
// no desplazamiento real: ni el patinaje inline más rápido alcanza un pico
// instantáneo así.
export const MAX_PLAUSIBLE_SPEED_KMH = 50;

export type ComputedMetrics = {
  distanceKm: number;
  durationSeconds: number;
  avgPaceMinKm: number | null;
  maxSpeedKmh: number;
  /** Serie ya limpia de saltos GPS, lista para guardar en route_path. */
  cleanPath: LatLng[];
};

/**
 * Limpia la serie de puntos GPS (descarta saltos imposibles) y calcula
 * distancia total, ritmo medio y velocidad máxima. Se ejecuta en el server
 * action de guardado (no en el cliente) para no confiar en métricas
 * calculadas por el propio navegador del usuario.
 */
export function computeActivityMetrics(points: TrackPoint[]): ComputedMetrics {
  const sorted = [...points].sort((a, b) => a.timestamp - b.timestamp);

  const cleanPoints: TrackPoint[] = [];
  let distanceKm = 0;
  let maxSpeedKmh = 0;

  for (let i = 0; i < sorted.length; i++) {
    const point = sorted[i];
    const prevRaw = sorted[i - 1];
    if (!prevRaw) {
      cleanPoints.push(point);
      continue;
    }

    // Comparar siempre contra el punto crudo anterior (no contra el último
    // "válido" acumulado): si comparáramos contra el último punto limpio, un
    // solo salto de GPS lo deja varado lejos de la posición real y CADA
    // punto posterior también parece un salto contra esa referencia stale,
    // descartando el resto entero del recorrido (visto en producción: una
    // actividad real terminaba con distanceKm=0 y se rechazaba entera). Con
    // el punto crudo anterior, un salto puntual solo invalida su propio
    // segmento y el tracking se recupera en la siguiente muestra real.
    const segmentKm = haversineDistanceKm([prevRaw.lat, prevRaw.lng], [point.lat, point.lng]);
    const hours = (point.timestamp - prevRaw.timestamp) / 3_600_000;
    const speedKmh = hours > 0 ? segmentKm / hours : Infinity;

    if (speedKmh > MAX_PLAUSIBLE_SPEED_KMH) {
      continue;
    }

    distanceKm += segmentKm;
    maxSpeedKmh = Math.max(maxSpeedKmh, speedKmh);
    cleanPoints.push(point);
  }

  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const durationSeconds = first && last ? Math.round((last.timestamp - first.timestamp) / 1000) : 0;
  const avgPaceMinKm = distanceKm > 0 ? durationSeconds / 60 / distanceKm : null;

  return {
    distanceKm,
    durationSeconds,
    avgPaceMinKm,
    maxSpeedKmh,
    cleanPath: cleanPoints.map((p): LatLng => [p.lat, p.lng]),
  };
}

// ── Privacidad del trazado público ──────────────────────────────────────

const PRIVACY_CROP_KM = 0.15; // ~150 m

/**
 * Recorta ~150 m del principio y del final del trazado y redondea los
 * nuevos extremos a la misma grilla de privacidad que Roll with me
 * (roundCoordinate, ~300 m) para que tampoco delaten el origen/destino
 * real por extrapolación. Se aplica SOLO al renderizar el mapa de una
 * actividad pública para alguien que no es su dueño — los datos guardados
 * en base nunca se tocan.
 */
export function privatizeRoutePath(path: LatLng[]): LatLng[] {
  if (path.length < 2) return [];

  function cropFromStart(points: LatLng[]): LatLng[] {
    let acc = 0;
    for (let i = 1; i < points.length; i++) {
      acc += haversineDistanceKm(points[i - 1], points[i]);
      if (acc >= PRIVACY_CROP_KM) return points.slice(i);
    }
    return [];
  }

  const trimmedStart = cropFromStart(path);
  if (trimmedStart.length === 0) return [];
  const trimmedEnd = cropFromStart([...trimmedStart].reverse()).reverse();
  if (trimmedEnd.length === 0) return [];

  const blurred = [...trimmedEnd];
  blurred[0] = [roundCoordinate(blurred[0][0]), roundCoordinate(blurred[0][1])];
  blurred[blurred.length - 1] = [
    roundCoordinate(blurred[blurred.length - 1][0]),
    roundCoordinate(blurred[blurred.length - 1][1]),
  ];
  return blurred;
}

// ── Formato ──────────────────────────────────────────────────────────────

export function formatDistance(km: number | null): string {
  return km != null ? `${km.toFixed(2)} km` : "—";
}

/** Kilómetros sin unidad para cifras grandes: 1 decimal por debajo de 100. */
export function formatKm(km: number): string {
  return km >= 100 ? Math.round(km).toString() : km.toFixed(1);
}

export function formatPace(minPerKm: number | null): string {
  if (minPerKm == null || !Number.isFinite(minPerKm)) return "—";
  const minutes = Math.floor(minPerKm);
  const seconds = Math.round((minPerKm - minutes) * 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")} /km`;
}

export function formatDuration(totalSeconds: number | null): string {
  if (totalSeconds == null) return "—";
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = Math.floor(totalSeconds % 60);
  return h > 0
    ? `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
    : `${m}:${s.toString().padStart(2, "0")}`;
}

// ── Consultas ────────────────────────────────────────────────────────────

export async function getUserActivities(
  supabase: SupabaseClient,
  userId: string,
  options: { skateType?: ActivitySkateType } = {}
) {
  let query = supabase
    .from("activities")
    .select("id, skate_type, started_at, duration_seconds, distance_km, avg_pace_min_km, visibility")
    .eq("user_id", userId)
    .not("ended_at", "is", null)
    .order("started_at", { ascending: false });

  if (options.skateType) {
    query = query.eq("skate_type", options.skateType);
  }

  return query.overrideTypes<ActivityListItem[], { merge: false }>();
}

export async function getActivityById(supabase: SupabaseClient, id: string) {
  return supabase
    .from("activities")
    .select(
      "id, user_id, skate_type, started_at, ended_at, duration_seconds, distance_km, avg_pace_min_km, max_speed_kmh, route_path, visibility, spot:spots ( id, name, city )"
    )
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<ActivityDetail | null, { merge: false }>();
}

export type ActivityRecords = {
  bestPaceMinKm: number | null;
  maxDistanceKm: number | null;
  thisMonthKm: number;
  lastMonthKm: number;
};

/** Récords personales del dueño: mejor ritmo, mayor distancia y comparación mes actual vs. anterior. */
export async function getActivityRecords(
  supabase: SupabaseClient,
  userId: string
): Promise<ActivityRecords> {
  const { data } = await supabase
    .from("activities")
    .select("distance_km, avg_pace_min_km, started_at")
    .eq("user_id", userId)
    .not("distance_km", "is", null)
    .overrideTypes<
      { distance_km: number; avg_pace_min_km: number | null; started_at: string }[],
      { merge: false }
    >();

  const now = new Date();
  const thisMonthKey = `${now.getUTCFullYear()}-${now.getUTCMonth()}`;
  const prevMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const lastMonthKey = `${prevMonthDate.getUTCFullYear()}-${prevMonthDate.getUTCMonth()}`;

  let bestPaceMinKm: number | null = null;
  let maxDistanceKm: number | null = null;
  let thisMonthKm = 0;
  let lastMonthKm = 0;

  for (const row of data ?? []) {
    if (row.avg_pace_min_km != null && (bestPaceMinKm === null || row.avg_pace_min_km < bestPaceMinKm)) {
      bestPaceMinKm = row.avg_pace_min_km;
    }
    if (maxDistanceKm === null || row.distance_km > maxDistanceKm) {
      maxDistanceKm = row.distance_km;
    }
    const started = new Date(row.started_at);
    const key = `${started.getUTCFullYear()}-${started.getUTCMonth()}`;
    if (key === thisMonthKey) thisMonthKm += row.distance_km;
    else if (key === lastMonthKey) lastMonthKm += row.distance_km;
  }

  return { bestPaceMinKm, maxDistanceKm, thisMonthKm, lastMonthKm };
}

export type ProfileActivityStats = {
  totalDistanceKm: number;
  /** Actividades con distancia registrada. */
  activityCount: number;
  avgPaceMinKm: number | null;
};

/**
 * Stats agregadas para el perfil público. Se consulta con el cliente del
 * visitante: RLS ya limita las filas a las propias del dueño (si es él
 * quien mira) o solo a las públicas (si es cualquier otro), así que no hace
 * falta filtrar visibility a mano aquí.
 */
export async function getProfileActivityStats(
  supabase: SupabaseClient,
  userId: string
): Promise<ProfileActivityStats> {
  const { data } = await supabase
    .from("activities")
    .select("distance_km, avg_pace_min_km")
    .eq("user_id", userId)
    .not("distance_km", "is", null)
    .overrideTypes<{ distance_km: number; avg_pace_min_km: number | null }[], { merge: false }>();

  const rows = data ?? [];
  const totalDistanceKm = rows.reduce((sum, r) => sum + r.distance_km, 0);
  const paceRows = rows.filter((r): r is { distance_km: number; avg_pace_min_km: number } => r.avg_pace_min_km != null);
  const avgPaceMinKm =
    paceRows.length > 0 ? paceRows.reduce((sum, r) => sum + r.avg_pace_min_km, 0) / paceRows.length : null;

  return { totalDistanceKm, activityCount: rows.length, avgPaceMinKm };
}
