import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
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
import { BEFORE_INSTALL_CAPTURE_SCRIPT } from "@/components/pwa/before-install-capture";
import { PwaInstallLoader } from "@/components/pwa/pwa-install-loader";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import { PWA_THEME_COLOR } from "./manifest";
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
      statusBarStyle: "black-translucent",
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
      <body className={`${fontVariables} font-sans antialiased`}>
        <script dangerouslySetInnerHTML={{ __html: BEFORE_INSTALL_CAPTURE_SCRIPT }} />
        <a href="#conteudo" className="skip-link">
          {t(locale).common.skipToContent}
        </a>
        {children}
        <PwaInstallLoader />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
