import type { Metadata, Viewport } from "next";
import { ViewTransition } from "react";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { Anton, Geist, Geist_Mono } from "next/font/google";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { IntensityShell } from "@/components/intensity-shell";
import { PressFeedback } from "@/components/press-feedback";
import { Toaster } from "@/components/toaster";
import { routing } from "@/i18n/routing";
import { SPLASH_IMAGES } from "@/lib/splash-images";
import "../globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Tipografía display "Nocturno Urbano": titulares grandes en mayúsculas.
const anton = Anton({
  weight: "400",
  variable: "--font-anton",
  subsets: ["latin"],
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3001";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return {
    metadataBase: new URL(siteUrl),
    title: t("title"),
    description: t("description"),
    openGraph: {
      title: t("ogTitle"),
      description: t("ogTagline"),
      images: [{ url: "/img/og-default.jpg", width: 1200, height: 630 }],
      type: "website",
    },
    twitter: { card: "summary_large_image" },
    // PWA: el manifest lo genera app/manifest.ts; iOS además necesita
    // estas etiquetas para abrirse a pantalla completa desde el icono.
    icons: { apple: "/icons/apple-touch-icon.png" },
    appleWebApp: {
      capable: true,
      title: "WeRoll",
      statusBarStyle: "black",
      startupImage: SPLASH_IMAGES,
    },
    // Next solo emite "mobile-web-app-capable"; iOS necesita también la
    // etiqueta de Apple para mostrar las imágenes de arranque.
    other: { "apple-mobile-web-app-capable": "yes" },
  };
}

export const viewport: Viewport = {
  themeColor: "#09090b",
};

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);

  const messages = await getMessages();

  return (
    <html
      lang={locale}
      className={`${geistSans.variable} ${geistMono.variable} ${anton.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <ServiceWorkerRegister />
          <IntensityShell />
          <PressFeedback />
          <Toaster />
          <Header />
          {/* Transiciones entre páginas: el layout persiste, así que se anima
              la actualización de su contenido según el tipo de navegación
              (Link marca "page" por defecto; atrás/adelante, "nav-back"/
              "nav-forward"). Sin tipo (router.refresh, acciones) no se anima. */}
          <ViewTransition
            update={{ page: "page-fade", "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" }}
            default="none"
          >
            <div className="flex-1">{children}</div>
          </ViewTransition>
          <Footer />
          {/* Hueco para que la barra de pestañas fija (móvil) no tape el final. */}
          <div aria-hidden className="h-[calc(4rem+env(safe-area-inset-bottom))] shrink-0 bg-black md:hidden" />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
