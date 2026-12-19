// Archivo: components/avatar-map-icon.ts
// Icono de Leaflet con el avatar circular de un usuario (foto o inicial
// sobre su color). HTML plano porque los iconos de Leaflet no son React.
// Solo cliente: importa leaflet.
import L from "leaflet";
import { avatarColor, avatarInitial } from "./avatar";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function avatarMapIcon(
  username: string,
  avatarUrl: string | null,
  { size = 36, borderColor = "#4ade80", faded = false }: { size?: number; borderColor?: string; faded?: boolean } = {}
): L.DivIcon {
  let inner: string;
  let background = "#18181b";
  if (avatarUrl) {
    inner = `<img src="${escapeHtml(avatarUrl)}" alt="" style="width:100%;height:100%;object-fit:cover;" />`;
  } else {
    const c = avatarColor(username);
    background = c.background;
    inner = `<span style="display:flex;width:100%;height:100%;align-items:center;justify-content:center;color:${c.color};font-weight:600;font-size:${Math.round(size * 0.42)}px;">${escapeHtml(avatarInitial(username))}</span>`;
  }
  return L.divIcon({
    className: "",
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;border:3px solid ${borderColor};background:${background};overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,0.5);${faded ? "opacity:0.55;filter:grayscale(0.6);" : ""}">${inner}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}
