// Archivo: lib/map-tiles.ts
// Cálculo de teselas OpenStreetMap (las mismas que usa el mapa Leaflet) para
// pintar una miniatura estática centrada en un punto, sin cargar Leaflet.

export const TILE_SIZE = 256;

export type TileGrid = {
  /** Teselas en orden de filas; col/row relativos a la esquina superior izquierda. */
  tiles: { url: string; col: number; row: number }[];
  cols: number;
  rows: number;
  /** Posición del punto en píxeles dentro de la rejilla. */
  pointX: number;
  pointY: number;
};

/**
 * Rejilla de 3×2 teselas alrededor de (lat, lng): cubre al menos 256 px a
 * cada lado en horizontal y 128 px en vertical, suficiente para un banner.
 */
export function getTileGrid(lat: number, lng: number, zoom = 15): TileGrid {
  const n = 2 ** zoom;
  const latRad = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  const xt = ((lng + 180) / 360) * n;
  const yt = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const tileX = Math.floor(xt);
  const tileY = Math.floor(yt);
  const fx = xt - tileX;
  const fy = yt - tileY;

  const col0 = tileX - 1;
  const row0 = fy < 0.5 ? tileY - 1 : tileY;
  const cols = 3;
  const rows = 2;

  const tiles: TileGrid["tiles"] = [];
  for (let row = 0; row < rows; row++) {
    const y = row0 + row;
    if (y < 0 || y >= n) continue;
    for (let col = 0; col < cols; col++) {
      const x = (((col0 + col) % n) + n) % n;
      tiles.push({ url: `https://tile.openstreetmap.org/${zoom}/${x}/${y}.png`, col, row });
    }
  }

  return {
    tiles,
    cols,
    rows,
    pointX: (tileX - col0 + fx) * TILE_SIZE,
    pointY: (tileY - row0 + fy) * TILE_SIZE,
  };
}
