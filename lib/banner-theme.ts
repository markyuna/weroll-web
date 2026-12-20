// Archivo: lib/banner-theme.ts
// Paletas de los banners generados (grupos, perfiles): degradado, halo y
// anillo. El color es estable por entidad, a partir de un hash de su id o
// username, así que cada grupo o patinador tiene siempre el mismo.

export const BANNER_THEMES = [
  { banner: "from-amber-500/50 via-orange-600/30 to-rose-700/30", ring: "from-amber-300 to-orange-500", glow: "bg-amber-400/30" },
  { banner: "from-rose-500/45 via-fuchsia-600/30 to-violet-700/30", ring: "from-rose-300 to-fuchsia-500", glow: "bg-rose-400/30" },
  { banner: "from-violet-500/45 via-indigo-600/30 to-sky-700/30", ring: "from-violet-300 to-indigo-500", glow: "bg-violet-400/30" },
  { banner: "from-emerald-500/40 via-teal-600/30 to-cyan-700/30", ring: "from-emerald-300 to-teal-500", glow: "bg-emerald-400/30" },
  { banner: "from-sky-500/45 via-cyan-600/30 to-blue-700/30", ring: "from-sky-300 to-blue-500", glow: "bg-sky-400/30" },
] as const;

export type BannerTheme = (typeof BANNER_THEMES)[number];

export function bannerThemeFor(seed: string): BannerTheme {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return BANNER_THEMES[hash % BANNER_THEMES.length];
}
