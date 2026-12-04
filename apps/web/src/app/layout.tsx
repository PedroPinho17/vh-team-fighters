import type { Metadata, Viewport } from "next";
import { Bebas_Neue, DM_Sans } from "next/font/google";
import { headers } from "next/headers";
import { faviconMetadata, getBranding } from "@/lib/branding";
import { getSiteContent } from "@/lib/site-content";
import { getRequestLocale } from "@/lib/locale-server";
import {
  HTML_LANG,
  isAdminPath,
  languageAlternates,
  OG_LOCALE,
  PATHNAME_HEADER,
  PUBLIC_LOCALES,
  type PublicLocale,
} from "@/lib/locale";
import { t } from "@/lib/i18n";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import { PWA_THEME_COLOR } from "./manifest";
import "./globals.css";

const display = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const body = DM_Sans({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: PWA_THEME_COLOR,
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

/** Pathname from the middleware, and the page language (the back office is always Portuguese). */
async function getPageContext(): Promise<{ pathname: string | null; locale: PublicLocale; admin: boolean }> {
  let pathname: string | null = null;
  try {
    pathname = (await headers()).get(PATHNAME_HEADER);
  } catch {
    pathname = null;
  }
  const admin = pathname != null && isAdminPath(pathname);
  return { pathname, admin, locale: admin ? "pt" : await getRequestLocale() };
}

export async function generateMetadata(): Promise<Metadata> {
  const [branding, content, page] = await Promise.all([
    getBranding(),
    getSiteContent(),
    getPageContext(),
  ]);
  const { locale } = page;
  const copy = t(locale).common;
  const settings = content.settings;
  const clubName = settings?.clubName ?? "VH Team Fighters";
  const description = settings?.defaultSeoDescription ?? copy.siteDescription;
  const ogDescription = settings?.footerSlogan ?? copy.siteSlogan;
  const siteUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: settings?.defaultSeoTitle ?? clubName,
      template: `%s · ${clubName}`,
    },
    description,
    openGraph: {
      type: "website",
      locale: OG_LOCALE[locale],
      alternateLocale: PUBLIC_LOCALES.filter((code) => code !== locale).map((code) => OG_LOCALE[code]),
      siteName: clubName,
      title: clubName,
      description: ogDescription,
    },
    twitter: {
      card: "summary_large_image",
      title: clubName,
      description: ogDescription,
    },
    manifest: "/manifest.webmanifest",
    applicationName: clubName,
    appleWebApp: {
      capable: true,
      title: "VH Team",
      statusBarStyle: "black",
    },
    formatDetection: { telephone: false },
    ...(page.pathname && !page.admin
      ? { alternates: languageAlternates(page.pathname, locale) }
      : {}),
    // CMS favicon only when one was uploaded (?v= cache bust); static icons otherwise.
    icons: faviconMetadata(branding),
  };
}
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { locale } = await getPageContext();
  return (
    <html lang={HTML_LANG[locale]}>
      <body className={`${display.variable} ${body.variable} font-sans antialiased`}>
        <a href="#conteudo" className="skip-link">
          {t(locale).common.skipToContent}
        </a>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
