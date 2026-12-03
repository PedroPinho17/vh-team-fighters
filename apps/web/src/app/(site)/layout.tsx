import { SiteHeader } from "@/components/site-header";
import { SiteFooter, type FooterContact } from "@/components/site-footer";
import { PublicChatWidget } from "@/components/public-chat-widget";
import { getBranding } from "@/lib/branding";
import { publicGet } from "@/lib/api";
import { getPublicModules } from "@/lib/modules";
import { getPublicSponsors, getSiteContent } from "@/lib/site-content";

/** Avoid prerender/fetch against API during Docker/CI image builds. */
export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [{ logoUrl }, contact, modules, siteContent] = await Promise.all([
    getBranding(),
    publicGet<FooterContact>("/api/public/contact", 60).catch(() => null),
    getPublicModules(),
    getSiteContent(),
  ]);
  const sponsors = modules.sponsors ? await getPublicSponsors() : [];
  const settings = siteContent.settings;

  return (
    <>
      <SiteHeader
        logoUrl={logoUrl}
        clubName={settings?.clubName}
        navLinks={settings?.navigationLinks}
        modules={modules}
      />
      <main id="conteudo" tabIndex={-1} className="min-h-screen focus:outline-none">
        {children}
      </main>
      <SiteFooter
        logoUrl={logoUrl}
        contact={contact}
        settings={settings}
        modules={modules}
        sponsors={sponsors}
      />
      <PublicChatWidget enabled={modules.public_chat} />
    </>
  );
}
