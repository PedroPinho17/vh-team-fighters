import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { AssociationAnnouncementBar } from "@/components/association-announcement-bar";
import { ASSOCIATION_FEATURED_ANCHOR } from "@/components/association-featured-event-card";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter, type FooterContact } from "@/components/site-footer";
import { PublicChatWidgetLoader } from "@/components/public-chat-widget-loader";
import { getBranding } from "@/lib/branding";
import { publicGet } from "@/lib/api";
import {
  ASSOCIATION_DISMISS_COOKIE,
  fillAssociationCopy,
  formatAssociationBarDate,
  ASSOCIATION_COUNTDOWN_MAX_DAYS,
  getNextAssociationEvent,
  isAssociationAnnouncementDismissed,
} from "@/lib/association-public";
import { getPublicModules } from "@/lib/modules";
import { getPublicNav } from "@/lib/nav-api";
import { getPublicPushStatus } from "@/lib/public-push-server";
import { getNavContentFlags, sponsorsFlag } from "@/lib/nav-content";
import {
  getPublicAssociacao,
  getPublicSponsors,
  getSiteContent,
  siteLimit,
  whatsappDigits,
} from "@/lib/site-content";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";
import { headerLabels, publicChatCopy } from "@/lib/public-ui-labels";
import { mediaUrl } from "@/lib/utils";
import { MODALITY_CATEGORIES } from "@vh/shared";

/** Avoid prerender/fetch against API during Docker/CI image builds. */
export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const locale = await getRequestLocale();
  const copy = t(locale);
  const [{ logoUrl }, contact, modules, siteContent, navItems] = await Promise.all([
    getBranding(),
    publicGet<FooterContact>("/api/public/contact").catch(() => null),
    getPublicModules(),
    getSiteContent(),
    // CMS menu (/admin/menu); null when unavailable: the header then uses PUBLIC_NAV_TREE.
    getPublicNav(),
  ]);
  // Module-gated: only what the nav can show is fetched, all in parallel.
  const [sponsors, contentFlags, associacao, pushStatus] = await Promise.all([
    modules.sponsors ? getPublicSponsors() : Promise.resolve([]),
    getNavContentFlags(modules),
    modules.association ? getPublicAssociacao() : Promise.resolve(null),
    getPublicPushStatus(),
  ]);
  const hasContent = { ...contentFlags, sponsors: sponsorsFlag(modules, sponsors.length) };
  const settings = siteContent.settings;
  // Same number as the footer's WhatsApp link.
  const chatWaDigits = whatsappDigits(settings?.associationWhatsapp) || whatsappDigits(contact?.phone);

  const nextEvent = associacao
    ? getNextAssociationEvent(
        associacao.posts ?? [],
        undefined,
        siteLimit(settings, "associationBarDaysBefore"),
      )
    : null;
  // Dismissed bars are left out here, on the server: nothing appears or vanishes after load.
  const dismissed = nextEvent
    ? isAssociationAnnouncementDismissed(
        (await cookies()).get(ASSOCIATION_DISMISS_COOKIE)?.value,
        nextEvent.post.id,
      )
    : false;
  // Red dot next to «Associação» in the menu while an event is 14 days away or less.
  const associationSoon = associacao
    ? getNextAssociationEvent(associacao.posts ?? [], undefined, ASSOCIATION_COUNTDOWN_MAX_DAYS) !== null
    : false;
  let announcement: ReactNode = null;
  if (nextEvent && !dismissed) {
    const { post, state, daysLeft } = nextEvent;
    const eventDate = post.eventDate!.trim();
    const timeLabel = post.eventTimeLabel?.trim() || null;
    const dateCompact = formatAssociationBarDate(eventDate, locale);
    const dateSegment = timeLabel ? `${dateCompact} · ${timeLabel}` : dateCompact;
    const waDigits =
      whatsappDigits(associacao?.association?.whatsapp) ||
      whatsappDigits(settings?.associationWhatsapp) ||
      whatsappDigits(contact?.phone);
    const canWhatsapp = Boolean(post.whatsappReservationEnabled && waDigits);
    const reserveHref = canWhatsapp
      ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
          fillAssociationCopy(copy.association.reserveWhatsappPrefill, {
            title: post.title,
            data: dateSegment,
          }),
        )}`
      : `/associacao#${ASSOCIATION_FEATURED_ANCHOR}`;

    announcement = (
      <AssociationAnnouncementBar
        locale={locale}
        postId={post.id}
        title={post.title}
        state={state}
        daysLeft={daysLeft}
        imageUrl={mediaUrl(post.imageUrl)}
        dateSegment={dateSegment}
        reserveHref={reserveHref}
        copy={{
          badgeToday: copy.association.badgeToday,
          badgeTomorrow: copy.association.badgeTomorrow,
          badgeSoon: copy.association.badgeSoon,
          reservePlace: copy.association.reservePlace,
          dismissAnnouncement: copy.association.dismissAnnouncement,
        }}
      />
    );
  }

  return (
    <>
      {announcement}
      <SiteHeader
        logoUrl={logoUrl}
        clubName={settings?.clubName}
        headerBrandLine1={settings?.headerBrandLine1}
        headerBrandLine2={settings?.headerBrandLine2}
        modules={modules}
        hasContent={hasContent}
        navItems={navItems}
        locale={locale}
        labels={headerLabels(copy)}
        phone={contact?.phone}
        email={contact?.email}
        enrollmentsOpen={modules.enrollments}
        pushStatus={pushStatus}
        associationSoon={associationSoon}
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
        notificationsLink={pushStatus.enabled}
      />
      <PublicChatWidgetLoader
        enabled={modules.public_chat}
        locale={locale}
        copy={publicChatCopy(copy)}
        logoUrl={logoUrl}
        modalities={(siteContent.modalities ?? [])
          .filter((m) => m.published !== false)
          .map((m) => ({ slug: m.slug, name: m.name, category: m.category ?? null }))}
        modalityCategories={MODALITY_CATEGORIES}
        whatsappHref={chatWaDigits ? `https://wa.me/${chatWaDigits}` : null}
      />
    </>
  );
}
