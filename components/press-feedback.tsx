"use client";

import { useEffect } from "react";

/**
 * Respuesta táctil global para TODOS los enlaces y botones de la app:
 *  - al presionar: el elemento se hunde (más en botones pequeños, menos en
 *    tarjetas grandes),
 *  - al soltar: rebota con un pequeño "overshoot",
 *  - al activarse (click, también con teclado): pulso de luz ámbar —un anillo
 *    que se expande y una onda desde el punto pulsado—.
 *
 * Se hace con la Web Animations API sobre la propiedad `scale` y con capas
 * `position: fixed` colgadas del <body>: no toca el árbol de React ni pisa
 * las utilidades `transition`/`hover:*` de cada elemento.
 * Con prefers-reduced-motion solo queda un pulso suave (sin escala).
 * Para excluir un elemento: data-no-press. Para que un enlace estirado anime
 * su tarjeta: data-press-stretched en el enlace y data-press-root en la tarjeta.
 */

const SELECTOR = 'a[href], button, [role="button"], summary, label[for]';
const RELEASE_EASING = "cubic-bezier(0.34, 1.56, 0.64, 1)";

function isDisabled(el: Element) {
  return (
    (el as HTMLButtonElement).disabled === true ||
    el.getAttribute("aria-disabled") === "true" ||
    el.closest("[data-no-press]") !== null
  );
}

/**
 * Elemento que se anima. Un enlace "estirado" (data-press-stretched, cuyo
 * ::after cubre una tarjeta entera) anima su tarjeta: el ancestro con
 * data-press-root.
 */
function pressTarget(target: EventTarget | null): HTMLElement | null {
  const el = (target as Element | null)?.closest<HTMLElement>(SELECTOR);
  if (!el || isDisabled(el)) return null;
  if (el.hasAttribute("data-press-stretched")) {
    return el.closest<HTMLElement>("[data-press-root]") ?? el;
  }
  return el;
}

function pressScale(el: HTMLElement) {
  const { width, height } = el.getBoundingClientRect();
  const size = Math.max(width, height);
  if (size < 64) return 0.9;
  if (size < 200) return 0.95;
  if (size < 420) return 0.975;
  return 0.985;
}

/** Pulso ámbar: anillo exterior + onda recortada a la forma del elemento. */
function pulse(el: HTMLElement, x: number | null, y: number | null, reduced: boolean) {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  const radius = getComputedStyle(el).borderRadius || "0.5rem";
  const big = Math.max(rect.width, rect.height) > 300;

  const base: Partial<CSSStyleDeclaration> = {
    position: "fixed",
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    borderRadius: radius,
    pointerEvents: "none",
    zIndex: "2147483000",
  };

  const ring = document.createElement("div");
  Object.assign(ring.style, base);
  document.body.appendChild(ring);
  const spread = big ? 6 : 12;
  ring
    .animate(
      [
        { boxShadow: "0 0 0 0 rgb(251 191 36 / 0.55), 0 0 0 0 rgb(249 115 22 / 0.35)", opacity: 1 },
        {
          boxShadow: `0 0 0 ${spread}px rgb(251 191 36 / 0), 0 0 ${spread * 2}px ${spread / 2}px rgb(249 115 22 / 0)`,
          opacity: 0,
        },
      ],
      { duration: reduced ? 400 : 650, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    )
    .finished.finally(() => ring.remove());

  if (reduced) return;

  const clip = document.createElement("div");
  Object.assign(clip.style, base, { overflow: "hidden" });
  const cx = (x ?? rect.left + rect.width / 2) - rect.left;
  const cy = (y ?? rect.top + rect.height / 2) - rect.top;
  const d = Math.hypot(Math.max(cx, rect.width - cx), Math.max(cy, rect.height - cy)) * 2;
  const wave = document.createElement("span");
  Object.assign(wave.style, {
    position: "absolute",
    left: `${cx - d / 2}px`,
    top: `${cy - d / 2}px`,
    width: `${d}px`,
    height: `${d}px`,
    borderRadius: "9999px",
    background: "radial-gradient(circle, rgb(255 255 255 / 0.35), rgb(251 191 36 / 0.18) 45%, transparent 70%)",
  });
  clip.appendChild(wave);
  document.body.appendChild(clip);
  wave
    .animate(
      [
        { transform: "scale(0)", opacity: 1 },
        { transform: "scale(1)", opacity: 0 },
      ],
      { duration: 600, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    )
    .finished.finally(() => clip.remove());
}

export function PressFeedback() {
  useEffect(() => {
    if (typeof Element.prototype.animate !== "function") return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let pressed: { el: HTMLElement; from: number; to: number; anim: Animation } | null = null;
    let lastPointer: { x: number; y: number; t: number } | null = null;

    const release = () => {
      if (!pressed) return;
      const { el, from, to, anim } = pressed;
      pressed = null;
      anim.cancel();
      el.animate(
        [
          { scale: String(to) },
          { scale: String(from + (from - to) * 0.35), offset: 0.55 },
          { scale: String(from) },
        ],
        { duration: 480, easing: RELEASE_EASING },
      );
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      lastPointer = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      if (motion.matches) return;
      const el = pressTarget(e.target);
      if (!el) return;
      release();
      // Parte de la escala actual (p. ej. hover:scale-110) para no dar saltos.
      const current = parseFloat(getComputedStyle(el).scale);
      const from = Number.isFinite(current) ? current : 1;
      const to = from * pressScale(el);
      const anim = el.animate([{ scale: String(from) }, { scale: String(to) }], {
        duration: 110,
        easing: "cubic-bezier(0.2, 0, 0, 1)",
        fill: "forwards",
      });
      pressed = { el, from, to, anim };
    };

    const onClick = (e: MouseEvent) => {
      const el = pressTarget(e.target);
      if (!el) return;
      // Clicks de teclado (Enter/Espacio) llegan con detail 0: pulso centrado.
      const fromPointer = e.detail > 0 && lastPointer && e.timeStamp - lastPointer.t < 1500;
      pulse(el, fromPointer ? lastPointer!.x : null, fromPointer ? lastPointer!.y : null, motion.matches);
    };

    // iOS Safari solo aplica :active si hay algún listener de touchstart.
    const noop = () => {};

    document.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("pointerup", release, { passive: true });
    document.addEventListener("pointercancel", release, { passive: true });
    document.addEventListener("dragstart", release);
    document.addEventListener("click", onClick, { capture: true, passive: true });
    document.addEventListener("touchstart", noop, { passive: true });
    window.addEventListener("blur", release);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointerup", release);
      document.removeEventListener("pointercancel", release);
      document.removeEventListener("dragstart", release);
      document.removeEventListener("click", onClick, { capture: true });
      document.removeEventListener("touchstart", noop);
      window.removeEventListener("blur", release);
    };
  }, []);

  return null;
}
