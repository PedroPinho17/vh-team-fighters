import { SiteHeader } from "@/components/site-header";
import { SiteFooter, type FooterContact } from "@/components/site-footer";
import { PublicChatWidget } from "@/components/public-chat-widget";
import { getBranding } from "@/lib/branding";
import { publicGet } from "@/lib/api";
import { getPublicModules } from "@/lib/modules";
import { getPublicSponsors, getSiteContent } from "@/lib/site-content";
import { getRequestLocale } from "@/lib/locale-server";

/** Avoid prerender/fetch against API during Docker/CI image builds. */
export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const locale = await getRequestLocale();
  const [{ logoUrl }, contact, modules, siteContent] = await Promise.all([
    getBranding(),
    publicGet<FooterContact>("/api/public/contact").catch(() => null),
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
        modules={modules}
        locale={locale}
        phone={contact?.phone}
        email={contact?.email}
        enrollmentsOpen={modules.enrollments}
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
        locale={locale}
      />
      <PublicChatWidget enabled={modules.public_chat} locale={locale} />
    </>
  );
}
