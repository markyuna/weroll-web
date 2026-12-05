// Archivo: app/api/geocode/route.ts
// Proxy server-side a Nominatim para geocoding inverso (ciudad/país al
// colocar un spot nuevo en components/spots-map.tsx).
//
// Nominatim exige identificar la aplicación vía el header User-Agent, pero
// los navegadores prohíben a JavaScript establecer ese header en fetch/XHR
// (es un "forbidden header name" del estándar Fetch). Por eso esta llamada
// se hace desde el servidor, donde sí podemos fijarlo, y el cliente solo
// pega a esta ruta same-origin.
//
// La política de uso de Nominatim (máx. 1 petición/s, cachear resultados,
// identificarse) obliga a no exponer esto como proxy abierto:
//   - Solo usuarios autenticados (crear spots ya lo exige).
//   - Coordenadas validadas y redondeadas (~110 m) + caché de 30 días.
//   - Límite por usuario y timeout para no colgar la función.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createRateLimiter, parseCoordinates } from "@/lib/geocode";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;
const NOMINATIM_USER_AGENT = `WeRoll/1.0 (proyecto de patinaje comunitario${SITE_URL ? `; +${SITE_URL}` : ""})`;
const CACHE_SECONDS = 60 * 60 * 24 * 30;
const UPSTREAM_TIMEOUT_MS = 5000;

const isAllowed = createRateLimiter(10, 60_000);

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  if (!isAllowed(user.id)) {
    return NextResponse.json({ error: "Demasiadas peticiones" }, { status: 429, headers: { "Retry-After": "60" } });
  }

  const { searchParams } = new URL(request.url);
  const coords = parseCoordinates(searchParams.get("lat"), searchParams.get("lon"));

  if (!coords) {
    return NextResponse.json({ error: "lat y lon deben ser coordenadas válidas" }, { status: 400 });
  }

  const nominatimUrl = new URL("https://nominatim.openstreetmap.org/reverse");
  nominatimUrl.searchParams.set("format", "jsonv2");
  nominatimUrl.searchParams.set("lat", String(coords.lat));
  nominatimUrl.searchParams.set("lon", String(coords.lon));

  let data: { address?: Record<string, string> };
  try {
    const response = await fetch(nominatimUrl, {
      headers: {
        "User-Agent": NOMINATIM_USER_AGENT,
        "Accept-Language": "es",
      },
      cache: "force-cache",
      next: { revalidate: CACHE_SECONDS },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    if (!response.ok) {
      return NextResponse.json({ error: "No se pudo geocodificar" }, { status: 502 });
    }
    data = await response.json();
  } catch (err) {
    console.error("Error llamando a Nominatim:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "No se pudo geocodificar" }, { status: 502 });
  }

  const address = data.address ?? {};

  return NextResponse.json(
    {
      city: address.city ?? address.town ?? address.village ?? address.municipality ?? null,
      country: address.country ?? null,
    },
    { headers: { "Cache-Control": `private, max-age=${60 * 60 * 24}` } }
  );
}
