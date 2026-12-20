// Archivo: components/map-preview.tsx
// Miniatura estática de mapa compartida por la tarjeta de spot y el punto de
// encuentro del detalle de evento.
import { getTileGrid, TILE_SIZE } from "@/lib/map-tiles";

/**
 * Miniatura del mapa centrada en un punto, sin Leaflet: 6 teselas OSM en tema
 * oscuro (.spot-map-tiles), tinte de marca y pin ámbar con halo. Ocupa todo su
 * contenedor (absolute inset-0); el zoom al pasar el ratón se activa con un
 * ancestro `group/map`.
 */
export function MapPreview({ id, latitude, longitude }: { id: string; latitude: number; longitude: number }) {
  const gradientId = `spot-pin-${id}`;
  const grid = getTileGrid(latitude, longitude);
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden bg-zinc-900">
      <div
        className="spot-map-tiles absolute transition-transform duration-700 ease-out-expo group-hover/map:scale-110"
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
          className="relative h-9 w-7 drop-shadow-[0_6px_10px_rgb(249_115_22/0.55)] transition-transform duration-500 ease-out-expo group-hover/map:-translate-y-1.5"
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
