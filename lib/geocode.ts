// Archivo: lib/geocode.ts
// Helpers puros para app/api/geocode/route.ts (sin dependencias de Next),
// separados para poder probarlos aislados.

// 3 decimales ≈ 110 m: de sobra para sacar ciudad/país, no expone la
// posición exacta a Nominatim y hace que clics cercanos compartan caché.
const COORD_DECIMALS = 3;

export function parseCoordinates(
  latRaw: string | null,
  lonRaw: string | null
): { lat: number; lon: number } | null {
  if (latRaw === null || lonRaw === null || latRaw.trim() === "" || lonRaw.trim() === "") return null;
  const lat = Number(latRaw);
  const lon = Number(lonRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  const factor = 10 ** COORD_DECIMALS;
  return {
    lat: Math.round(lat * factor) / factor,
    lon: Math.round(lon * factor) / factor,
  };
}

// Límite simple en memoria por usuario (ventana fija). En serverless cada
// instancia tiene su propio contador, así que es aproximado: su objetivo es
// cortar abusos evidentes, no contar con exactitud.
export function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, { count: number; windowStart: number }>();

  return function isAllowed(key: string, now = Date.now()): boolean {
    const entry = hits.get(key);
    if (!entry || now - entry.windowStart >= windowMs) {
      hits.set(key, { count: 1, windowStart: now });
      // Limpieza oportunista para que el Map no crezca sin fin.
      if (hits.size > 10_000) {
        for (const [k, v] of hits) if (now - v.windowStart >= windowMs) hits.delete(k);
      }
      return true;
    }
    entry.count += 1;
    return entry.count <= maxRequests;
  };
}
