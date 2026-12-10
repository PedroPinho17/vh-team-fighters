import { SiteHeader } from "@/components/site-header";
import { SiteFooter, type FooterContact } from "@/components/site-footer";
import { PublicChatWidget } from "@/components/public-chat-widget";
import { getBranding } from "@/lib/branding";
import { publicGet } from "@/lib/api";
import { getPublicModules } from "@/lib/modules";
import { getPublicNav } from "@/lib/nav-api";
import { getNavContentFlags, sponsorsFlag } from "@/lib/nav-content";
import { getPublicSponsors, getSiteContent } from "@/lib/site-content";
import { getRequestLocale } from "@/lib/locale-server";

/** Avoid prerender/fetch against API during Docker/CI image builds. */
export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const locale = await getRequestLocale();
  const [{ logoUrl }, contact, modules, siteContent, navItems] = await Promise.all([
    getBranding(),
    publicGet<FooterContact>("/api/public/contact").catch(() => null),
    getPublicModules(),
    getSiteContent(),
    // CMS menu (/admin/menu); null when unavailable: the header then uses PUBLIC_NAV_TREE.
    getPublicNav(),
  ]);
  // Module-gated: only what the nav can show is fetched, all in parallel.
  const [sponsors, contentFlags] = await Promise.all([
    modules.sponsors ? getPublicSponsors() : Promise.resolve([]),
    getNavContentFlags(modules),
  ]);
  const hasContent = { ...contentFlags, sponsors: sponsorsFlag(modules, sponsors.length) };
  const settings = siteContent.settings;

  return (
    <>
      <SiteHeader
        logoUrl={logoUrl}
        clubName={settings?.clubName}
        headerBrandLine1={settings?.headerBrandLine1}
        headerBrandLine2={settings?.headerBrandLine2}
        modules={modules}
        hasContent={hasContent}
        navItems={navItems}
        locale={locale}
        phone={contact?.phone}
        email={contact?.email}
        enrollmentsOpen={modules.enrollments}
      />
      <main id="conteudo" tabIndex={-1} className="min-h-dvh focus:outline-none">
        {children}
      </main>
      <SiteFooter
        logoUrl={logoUrl}
        contact={contact}
        settings={settings}
        modules={modules}
        hasContent={hasContent}
        sponsors={sponsors}
        locale={locale}
      />
      <PublicChatWidget enabled={modules.public_chat} locale={locale} />
    </>
  );
}
