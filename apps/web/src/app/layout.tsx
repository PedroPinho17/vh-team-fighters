import type { Metadata, Viewport } from "next";
import { Bebas_Neue, DM_Sans } from "next/font/google";
import { faviconMetadata, getBranding } from "@/lib/branding";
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
  const [branding, content] = await Promise.all([getBranding(), getSiteContent()]);
  const settings = content.settings;
  const clubName = settings?.clubName ?? "VH Team Fighters";
  const description =
    settings?.defaultSeoDescription ??
    "Kickboxing team — treinos, eventos e competição em Lobão.";
  const ogDescription =
    settings?.footerSlogan ?? "Kickboxing com atitude, disciplina e resultados.";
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
    // CMS favicon only when one was uploaded (?v= cache bust); static icons otherwise.
    icons: faviconMetadata(branding),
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
