"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

type Clip = {
  src: string;
  poster: string;
  labelKey: "clip1Label" | "clip2Label" | "clip3Label" | "clip4Label";
  captionKey: "clip1Caption" | "clip2Caption" | "clip3Caption" | "clip4Caption";
};

const CLIPS: Clip[] = [
  {
    src: "/clips/night-orb.mp4",
    poster: "/clips/night-orb-poster.jpg",
    labelKey: "clip1Label",
    captionKey: "clip1Caption",
  },
  {
    src: "/clips/ride-pov.mp4",
    poster: "/clips/ride-pov-poster.jpg",
    labelKey: "clip2Label",
    captionKey: "clip2Caption",
  },
  {
    src: "/clips/under-bridge.mp4",
    poster: "/clips/under-bridge-poster.jpg",
    labelKey: "clip3Label",
    captionKey: "clip3Caption",
  },
  {
    src: "/clips/skatepark.mp4",
    poster: "/clips/skatepark-poster.jpg",
    labelKey: "clip4Label",
    captionKey: "clip4Caption",
  },
];

/**
 * Clips verticales reales, en autoplay silenciado.
 * Solo reproduce los que están en pantalla y respeta prefers-reduced-motion
 * (en ese caso se queda el póster, que ya cuenta la historia).
 */
export default function ClipStrip() {
  const t = useTranslations("ClipStrip");
  const refs = useRef<(HTMLVideoElement | null)[]>([]);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const video = entry.target as HTMLVideoElement;
          if (entry.isIntersecting) {
            video.play().catch(() => {
              /* el navegador puede bloquear el autoplay: se queda el póster */
            });
          } else {
            video.pause();
          }
        }
      },
      { threshold: 0.4 },
    );

    for (const video of refs.current) if (video) io.observe(video);
    return () => io.disconnect();
  }, []);

  return (
    <section className="bg-[#0A0B0F] px-6 py-20">
      <div className="mx-auto max-w-6xl">
        <div className="mb-3 flex items-center gap-4">
          <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#8A8F9E]">
            {t("eyebrow")}
          </span>
          <span className="h-px flex-1 bg-[#242833]" />
        </div>

        <h2 className="font-display text-[clamp(1.9rem,5vw,3rem)] uppercase leading-[0.95] text-white">
          {t("titleLine1")}
          <br />
          <span className="text-[#FF4D2E]">{t("titleLine2")}</span>
        </h2>

        <ul className="mt-10 -mx-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-6 pb-4 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
          {CLIPS.map((clip, i) => (
            <li
              key={clip.src}
              className="w-[68vw] shrink-0 snap-start sm:w-[46vw] md:w-auto"
            >
              <div className="overflow-hidden rounded-2xl border border-[#242833] bg-[#13151C]">
                <video
                  ref={(el) => {
                    refs.current[i] = el;
                  }}
                  src={clip.src}
                  poster={clip.poster}
                  muted
                  loop
                  playsInline
                  preload="none"
                  aria-label={t(clip.captionKey)}
                  className="aspect-[9/16] w-full object-cover"
                />
              </div>
              <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.2em] text-[#C8F135]">
                {t(clip.labelKey)}
              </p>
              <p className="mt-1 text-sm leading-snug text-[#8A8F9E]">
                {t(clip.captionKey)}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
