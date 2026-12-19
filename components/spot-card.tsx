// Archivo: components/spot-card.tsx
// Tarjeta de spot: banner con miniatura del mapa (teselas OSM en tema
// oscuro) y pin animado, calidad del pavimento, último reporte de estado,
// próximas randonnées, accesos (ver randonnées, cómo llegar) y reporte.
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { SpotReportBadge } from "./spot-report-badge";
import { ReportButton } from "./report-button";
import { getTileGrid, TILE_SIZE } from "@/lib/map-tiles";
import type { SpotData } from "@/lib/spots";
import type { SpotReport } from "@/lib/spot-reports";

/** Miniatura del mapa centrada en el spot, sin Leaflet: 6 teselas posicionadas. */
function SpotMapPreview({ id, latitude, longitude }: { id: string; latitude: number; longitude: number }) {
  const gradientId = `spot-pin-${id}`;
  const grid = getTileGrid(latitude, longitude);
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden bg-zinc-900">
      <div
        className="spot-map-tiles absolute transition-transform duration-700 ease-out-expo group-hover/spot:scale-110"
        style={{
          width: grid.cols * TILE_SIZE,
          height: grid.rows * TILE_SIZE,
          left: `calc(50% - ${grid.pointX}px)`,
          top: `calc(50% - ${grid.pointY}px)`,
          transformOrigin: `${grid.pointX}px ${grid.pointY}px`,
        }}
      >
        {grid.tiles.map((tile) => (
          // eslint-disable-next-line @next/next/no-img-element -- teselas OSM externas, decorativas y de tamaño fijo
          <img
            key={tile.url}
            src={tile.url}
            alt=""
            width={TILE_SIZE}
            height={TILE_SIZE}
            loading="lazy"
            decoding="async"
            draggable={false}
            className="absolute max-w-none select-none"
            style={{ left: tile.col * TILE_SIZE, top: tile.row * TILE_SIZE }}
          />
        ))}
      </div>
      {/* Tinte de marca y fundido hacia el cuerpo de la tarjeta. */}
      <div className="absolute inset-0 bg-gradient-to-br from-amber-500/15 via-transparent to-orange-600/20 mix-blend-color" />
      <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-zinc-900/30 to-transparent" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_30%,rgb(9_9_11/0.55)_100%)]" />

      {/* Pin del spot con halo que late. */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full">
        <span className="absolute bottom-0 left-1/2 h-3 w-6 -translate-x-1/2 translate-y-1/2 rounded-full bg-amber-400/40 blur-[2px]" />
        <span className="absolute bottom-0 left-1/2 h-8 w-8 -translate-x-1/2 translate-y-1/2 animate-ping rounded-full border border-amber-400/60" />
        <svg
          viewBox="0 0 24 32"
          className="relative h-9 w-7 drop-shadow-[0_6px_10px_rgb(249_115_22/0.55)] transition-transform duration-500 ease-out-expo group-hover/spot:-translate-y-1.5"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="45%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#f97316" />
            </linearGradient>
          </defs>
          <path
            d="M12 31s10-9.6 10-18.2A10 10 0 0 0 2 12.8C2 21.4 12 31 12 31Z"
            fill={`url(#${gradientId})`}
            stroke="rgb(124 45 18 / 0.5)"
            strokeWidth="1"
          />
          <circle cx="12" cy="12.5" r="4" fill="#09090b" />
        </svg>
      </div>
    </div>
  );
}

/** Calidad del pavimento como barra de 5 segmentos. */
function SurfaceMeter({ quality, label, ariaLabel }: { quality: number | null; label: string; ariaLabel: string }) {
  const value = quality ?? 0;
  return (
    <div className="flex items-center gap-3" aria-label={ariaLabel} role="img">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{label}</span>
      <span className="flex flex-1 gap-1" aria-hidden>
        {[1, 2, 3, 4, 5].map((n) => (
          <span
            key={n}
            className={`h-1.5 flex-1 rounded-full transition-all duration-500 ${
              n <= value ? "bg-gradient-brand shadow-[0_0_8px_rgb(251_191_36/0.45)]" : "bg-zinc-800"
            }`}
            style={{ transitionDelay: `${n * 40}ms` }}
          />
        ))}
      </span>
      <span className="text-xs font-semibold tabular-nums text-zinc-300" aria-hidden>
        {value}/5
      </span>
    </div>
  );
}

export async function SpotCard({
  spot,
  userId,
  report,
}: {
  spot: SpotData;
  userId: string | null;
  report: SpotReport | null;
}) {
  const t = await getTranslations("Spots");
  const upcomingCount = spot.upcoming_count?.[0]?.count ?? 0;
  const location = [spot.city, spot.country].filter(Boolean).join(", ");
  const hasCoords = Number.isFinite(spot.latitude) && Number.isFinite(spot.longitude);
  const directionsUrl = hasCoords
    ? `https://www.google.com/maps/dir/?api=1&destination=${spot.latitude},${spot.longitude}`
    : null;

  return (
    <article className="group/spot relative flex h-full flex-col overflow-hidden rounded-card border border-zinc-800 bg-zinc-900/60 transition duration-300 ease-out-expo hover:-translate-y-1 hover:border-amber-400/50 hover:bg-zinc-900 hover:shadow-glow-soft">
      {/* ===== Banner con mapa ===== */}
      <div className="relative h-36 shrink-0">
        {hasCoords ? (
          <SpotMapPreview id={spot.id} latitude={spot.latitude} longitude={spot.longitude} />
        ) : (
          <div aria-hidden className="hero-grid absolute inset-0 bg-gradient-to-br from-amber-400/10 to-zinc-900" />
        )}

        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <span className="min-w-0">
            <SpotReportBadge report={report} variant="pill" />
          </span>
          {spot.surface_quality != null && (
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/40 bg-zinc-950/70 px-2.5 py-1 text-xs font-bold text-amber-300 shadow-lg shadow-black/30 backdrop-blur-md"
              aria-hidden
            >
              ★ {spot.surface_quality}
              <span className="font-medium text-zinc-500">/5</span>
            </span>
          )}
        </div>
      </div>

      {/* ===== Cuerpo ===== */}
      <div className="relative -mt-6 flex flex-1 flex-col px-5 pb-5">
        <h3 className="text-xl font-bold leading-tight text-white transition-colors duration-300 group-hover/spot:text-amber-200">
          {spot.name}
        </h3>
        {location && (
          <p className="mt-1 inline-flex items-center gap-1 text-sm text-zinc-400">
            <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 text-amber-400" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M8 14.25s4.75-4.1 4.75-7.6a4.75 4.75 0 1 0-9.5 0c0 3.5 4.75 7.6 4.75 7.6Z" strokeLinejoin="round" />
              <circle cx="8" cy="6.5" r="1.6" />
            </svg>
            <span className="truncate">{location}</span>
          </p>
        )}

        <div className="mt-4">
          <SurfaceMeter
            quality={spot.surface_quality}
            label={t("surfaceLabel")}
            ariaLabel={t("qualityLabel", { value: spot.surface_quality ?? 0 })}
          />
        </div>

        {spot.description && (
          <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-zinc-400" title={spot.description}>
            {spot.description}
          </p>
        )}

        {/* Próximas randonnées */}
        <div className="mt-auto pt-4">
          <div
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${
              upcomingCount > 0
                ? "border-amber-400/25 bg-amber-400/[0.07] text-amber-300"
                : "border-zinc-800 bg-zinc-950/40 text-zinc-500"
            }`}
          >
            {upcomingCount > 0 ? (
              <span className="relative flex h-2 w-2" aria-hidden>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-70" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-400" />
              </span>
            ) : (
              <span className="h-2 w-2 rounded-full bg-zinc-700" aria-hidden />
            )}
            <span className="font-semibold">
              {upcomingCount > 0 ? t("upcomingCount", { count: upcomingCount }) : t("noUpcoming")}
            </span>
          </div>

          <div className="mt-3 flex gap-2">
            <Link
              href={`/eventos?spot=${spot.id}`}
              className={`flex-1 rounded-lg px-3 py-2 text-center text-sm ${
                upcomingCount > 0
                  ? "btn-premium"
                  : "btn-ghost border border-zinc-700 font-medium text-zinc-200 hover:border-amber-400 hover:text-amber-400"
              }`}
            >
              {t("viewEvents")}
            </Link>
            {directionsUrl && (
              <a
                href={directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-sm font-medium text-zinc-200 hover:border-emerald-400 hover:text-emerald-400"
              >
                <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="m2.5 7.5 11-5-5 11-1.5-4.5-4.5-1.5Z" strokeLinejoin="round" />
                </svg>
                {t("directions")}
              </a>
            )}
          </div>

          <div className="mt-3 border-t border-zinc-800/80 pt-3">
            <ReportButton spotId={spot.id} userId={userId} />
          </div>
        </div>
      </div>
    </article>
  );
}
