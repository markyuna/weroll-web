// Archivo: app/[locale]/about/page.tsx
// Server Component: página "Sobre nosotros". Solo enlazada desde el footer
// (ver components/footer.tsx) — no vive en el header ni en el menú móvil.
import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/card";
import { IconTile } from "@/components/icon-tile";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3001";

const PROCESS_STEPS = [
  { icon: "💡", titleKey: "processStep1Title", bodyKey: "processStep1Body" },
  { icon: "🗺️", titleKey: "processStep2Title", bodyKey: "processStep2Body" },
  { icon: "🛼", titleKey: "processStep3Title", bodyKey: "processStep3Body" },
] as const;

const BIOS = [
  {
    src: "/img/titi.webp",
    nameKey: "bio1Name",
    roleKey: "bio1Role",
    bodyKey: "bio1Body",
    altKey: "bio1Alt",
  },
  {
    src: "/img/marcos.webp",
    nameKey: "bio2Name",
    roleKey: "bio2Role",
    bodyKey: "bio2Body",
    altKey: "bio2Alt",
  },
] as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "About" });

  const languages = Object.fromEntries(
    routing.locales.map((l) => [l, `${siteUrl}${getPathname({ href: "/about", locale: l })}`])
  );

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: { languages },
    openGraph: {
      title: t("metaTitle"),
      description: t("metaDescription"),
      images: [{ url: "/img/og-default.jpg", width: 1200, height: 630 }],
      type: "website",
    },
    twitter: { card: "summary_large_image" },
  };
}

export default async function AboutPage() {
  const t = await getTranslations("About");

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16">
      <div className="mx-auto max-w-3xl">
        <PageHeader title={t("title")} subtitle={t("eyebrow")} />

        {/* ===== Introducción ===== */}
        <div className="space-y-4">
          <p className="text-zinc-300 leading-relaxed">{t("introBody1")}</p>
          <p className="text-zinc-300 leading-relaxed">{t("introBody2")}</p>
          <p className="text-zinc-300 leading-relaxed">{t("introBody3")}</p>
        </div>

        {/* ===== Proceso ===== */}
        <div className="mt-16">
          <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-500">
            {t("processEyebrow")}
          </span>
          <h2 className="font-display mt-2 text-3xl sm:text-4xl uppercase text-white">
            {t("processTitle")}
          </h2>
          <p className="text-zinc-400 mt-3 leading-relaxed">{t("processIntro")}</p>

          <div className="mt-8 grid gap-5 sm:grid-cols-3">
            {PROCESS_STEPS.map((step, i) => (
              <Card key={step.titleKey} className="p-6">
                <IconTile icon={step.icon} className="mb-4" />
                <h3 className="text-white font-semibold mb-1.5">
                  {i + 1}. {t(step.titleKey)}
                </h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{t(step.bodyKey)}</p>
              </Card>
            ))}
          </div>
        </div>

        {/* ===== Bio ===== */}
        <div className="mt-16">
          <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-500">
            {t("bioEyebrow")}
          </span>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            {BIOS.map((bio) => (
              <Card key={bio.nameKey} className="p-6">
                <div className="flex items-start gap-4">
                  <Image
                    src={bio.src}
                    alt={t(bio.altKey)}
                    width={96}
                    height={96}
                    className="h-24 w-24 shrink-0 rounded-card object-cover"
                  />
                  <div>
                    <h3 className="text-white font-semibold">{t(bio.nameKey)}</h3>
                    <p className="text-sm text-amber-400">{t(bio.roleKey)}</p>
                    <p className="text-sm text-zinc-400 mt-2 leading-relaxed">{t(bio.bodyKey)}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
