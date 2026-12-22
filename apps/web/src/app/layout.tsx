import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { getBrandConfig } from "@vh/shared";
import { fontVariables } from "@/fonts";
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
import { BrandProvider } from "@/components/brand-provider";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import { brandAccentStyle } from "@/lib/brand-text";
import { PWA_THEME_COLOR } from "@/lib/pwa/manifest";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: PWA_THEME_COLOR,
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Android Chrome shrinks the layout when the keyboard opens, so sticky form buttons stay visible.
  interactiveWidget: "resizes-content",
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
  // CLUB_* variables read per request, so one image serves any club.
  const brand = getBrandConfig();
  const copy = t(locale, brand).common;
  const settings = content.settings;
  const clubName = settings?.clubName ?? brand.clubName;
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
    // Only the back office is installable: its web app metadata lives in app/admin/layout.tsx.
    applicationName: clubName,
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
  // Read on the server per request and handed to the client through BrandProvider, so the
  // server HTML and the hydrated page use the same brand.
  const brand = getBrandConfig();
  const accentStyle = brandAccentStyle(brand);
  return (
    <html
      lang={HTML_LANG[locale]}
      // Only a custom CLUB_ACCENT sets these; the defaults stay in globals.css.
      style={Object.keys(accentStyle).length > 0 ? (accentStyle as React.CSSProperties) : undefined}
    >
      <body className={`${fontVariables} font-sans antialiased`}>
        <a href="#conteudo" className="skip-link">
          {t(locale, brand).common.skipToContent}
        </a>
        <BrandProvider brand={brand}>{children}</BrandProvider>
        {/* Site-wide so every page gets the /offline fallback; it never caches /api, auth, /admin or /media. */}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
