// Genera la pantalla de carga de la PWA a partir del icono de la app:
//   - public/splash/*.png: imágenes de arranque de iOS (una por tamaño de iPhone y iPad)
//   - public/splash.html: la misma vista, animada, que sirve el service worker
//   - lib/splash-images.ts: las etiquetas <link> para el layout
// Ejecutar tras cambiar el icono: npx tsx scripts/generate-splash.ts
import { mkdir, rm, writeFile } from "node:fs/promises";
import sharp from "sharp";

const BACKGROUND = "#09090b";
const ICON_SIZE = 128; // en puntos CSS, igual en las imágenes y en el HTML
const ICON_RADIUS = 28;
const MIN_DURATION_MS = 3000; // tiempo mínimo que se ve la pantalla animada

// [ancho, alto, densidad, alto de la barra de estado], en puntos.
const IPHONES = [
  [320, 568, 2, 20],
  [375, 667, 2, 20],
  [414, 736, 3, 20],
  [375, 812, 3, 50],
  [414, 896, 2, 48],
  [414, 896, 3, 44],
  [390, 844, 3, 47],
  [428, 926, 3, 47],
  [393, 852, 3, 59],
  [430, 932, 3, 59],
  [402, 874, 3, 62],
  [420, 912, 3, 68],
  [440, 956, 3, 62],
] as const;

// Los iPad se usan también en horizontal; iOS mantiene device-width y
// device-height en vertical y solo cambia la orientación.
const IPADS = [
  [744, 1133, 2, 24],
  [768, 1024, 2, 20],
  [810, 1080, 2, 20],
  [820, 1180, 2, 24],
  [834, 1112, 2, 20],
  [834, 1194, 2, 24],
  [834, 1210, 2, 24],
  [1024, 1366, 2, 24],
  [1032, 1376, 2, 24],
] as const;

const SCREENS = [
  ...[...IPHONES, ...IPADS].map((d) => [...d, "portrait"] as const),
  ...IPADS.map((d) => [...d, "landscape"] as const),
];

async function icon(size: number) {
  const radius = Math.round((size * ICON_RADIUS) / ICON_SIZE);
  const mask = Buffer.from(
    `<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}"/></svg>`
  );
  return sharp("public/icons/icon-512.png")
    .resize(size, size)
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toBuffer();
}

async function main() {
  await rm("public/splash", { recursive: true, force: true });
  await mkdir("public/splash", { recursive: true });

  const links = [];
  for (const [width, height, ratio, statusBar, orientation] of SCREENS) {
    const portrait = orientation === "portrait";
    const w = (portrait ? width : height) * ratio;
    const h = (portrait ? height : width) * ratio;
    const size = ICON_SIZE * ratio;
    const file = `/splash/${w}x${h}.png`;
    await sharp({ create: { width: w, height: h, channels: 3, background: BACKGROUND } })
      .composite([
        {
          input: await icon(size),
          left: Math.round((w - size) / 2),
          // Con la barra de estado negra, la web empieza debajo de ella: el
          // icono se baja media barra para que no salte al pasar al HTML.
          top: Math.round((h + statusBar * ratio - size) / 2),
        },
      ])
      .png({ palette: true })
      .toFile(`public${file}`);
    links.push({
      url: file,
      media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: ${orientation})`,
    });
  }

  await writeFile(
    "lib/splash-images.ts",
    `// Generado por scripts/generate-splash.ts — no editar a mano.\nexport const SPLASH_IMAGES = ${JSON.stringify(links, null, 2)};\n`
  );

  // El icono va incrustado para que la pantalla se pinte sin tocar la red.
  const data = (await sharp(await icon(384)).webp({ quality: 90 }).toBuffer()).toString("base64");
  await writeFile(
    "public/splash.html",
    `<!doctype html>
<!-- Generado por scripts/generate-splash.ts — no editar a mano. -->
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="${BACKGROUND}" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black" />
    <title>WeRoll</title>
    <script>
      // Solo móviles y tablets; en escritorio queda el fondo liso. iPadOS se
      // identifica como Mac, así que se distingue por la pantalla táctil.
      var ua = navigator.userAgent;
      if (/Android|iPhone|iPad|iPod|Mobile/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) {
        document.documentElement.className = "mobile";
      }
    </script>
    <style>
      html, body { margin: 0; height: 100%; overflow: hidden; background: ${BACKGROUND}; }
      img, .loader { position: absolute; left: 50%; top: 50%; }
      img { width: ${ICON_SIZE}px; height: ${ICON_SIZE}px; margin: -${ICON_SIZE / 2}px 0 0 -${ICON_SIZE / 2}px; }
      .loader { transform: translateX(-50%); margin-top: ${ICON_SIZE / 2 + 32}px; text-align: center; }
      .bar { width: 160px; height: 4px; overflow: hidden; border-radius: 4px; background: #27272a; }
      .bar::after {
        content: ""; display: block; width: 40%; height: 100%; border-radius: 4px;
        background: linear-gradient(to right, #fcd34d, #f97316);
        animation: slide 1.1s ease-in-out infinite;
      }
      html:not(.mobile) img, html:not(.mobile) .loader { display: none; }
      @keyframes slide { from { transform: translateX(-100%); } to { transform: translateX(250%); } }
      @media (prefers-reduced-motion: reduce) { .bar::after { width: 100%; animation: none; } }
      p { margin: 14px 0 0; color: #a1a1aa; font: 14px system-ui, -apple-system, sans-serif; }
    </style>
  </head>
  <body>
    <img src="data:image/webp;base64,${data}" alt="WeRoll" />
    <div class="loader" role="status">
      <div class="bar"></div>
      <p id="label">Cargando…</p>
    </div>
    <script>
      var lang = (navigator.language || "es").slice(0, 2);
      document.getElementById("label").textContent =
        { en: "Loading…", fr: "Chargement…" }[lang] || "Cargando…";
      // Dos frames para que la pantalla esté pintada antes de pedir la app;
      // sigue visible y animada hasta que la página nueva está lista. En
      // móvil se indica hasta cuándo debe verse como mínimo: el service
      // worker retiene la respuesta mientras la app carga en paralelo.
      var mobile = document.documentElement.className === "mobile";
      var target = mobile ? "/?splash=" + (Date.now() + ${MIN_DURATION_MS}) : "/";
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { location.replace(target); });
      });
    </script>
  </body>
</html>
`
  );
}

main();
