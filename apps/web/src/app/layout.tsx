import type { Metadata, Viewport } from "next";
import { Bebas_Neue, DM_Sans } from "next/font/google";
import { getBranding } from "@/lib/branding";
import { getSiteContent } from "@/lib/site-content";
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

export async function generateMetadata(): Promise<Metadata> {
  const [{ faviconUrl }, content] = await Promise.all([getBranding(), getSiteContent()]);
  const settings = content.settings;
  const clubName = settings?.clubName ?? "VH Team Fighters";
  const description =
    settings?.defaultSeoDescription ??
    "Kickboxing team — treinos, eventos e competição em Lobão.";
  const ogDescription =
    settings?.footerSlogan ?? "Kickboxing com atitude, disciplina e resultados.";
  const siteUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  // Prefer CMS favicon (with ?v= bust from getBranding). Keep static PWA icons as fallback.
  const cmsIcon = faviconUrl && !faviconUrl.includes(":9010") ? faviconUrl : null;
  const icon = cmsIcon ?? "/logo.png";
  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: settings?.defaultSeoTitle ?? clubName,
      template: `%s · ${clubName}`,
    },
    description,
    openGraph: {
      type: "website",
      locale: "pt_PT",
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
    icons: {
      icon: cmsIcon
        ? [
            { url: cmsIcon },
            { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          ]
        : [
            { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
            { url: icon, type: "image/png" },
          ],
      shortcut: cmsIcon ?? "/icons/icon-192.png",
      apple: cmsIcon
        ? [{ url: cmsIcon }]
        : [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
  };
}
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-PT">
      <body className={`${display.variable} ${body.variable} font-sans antialiased`}>
        <a href="#conteudo" className="skip-link">
          Saltar para o conteúdo
        </a>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
