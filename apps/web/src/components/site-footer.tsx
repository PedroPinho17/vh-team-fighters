import { MediaImage } from "@/components/ui/media-image";
import Link from "next/link";
import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { BackToTop } from "@/components/back-to-top";
import { LanguageSelect } from "@/components/language-select";
import { mediaUrl } from "@/lib/utils";
import { PUBLIC_MODULE_DEFAULTS, type PublicModules } from "@/lib/modules";
import type { PublicSponsor, SiteSettings } from "@/lib/site-content";
import { siteLimit, whatsappDigits } from "@/lib/site-content";
import type { PublicLocale } from "@/lib/locale";
import { t, weekdayShortLabel } from "@/lib/i18n";
import { mapsSearchUrl } from "@/lib/maps";
import { resolveFooterColumns, type NavContentFlags } from "@/lib/public-nav";

/** Lucide dropped brand icons — keep compact SVGs for social buttons. */
function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function FacebookIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
      <path d="M14 8h3V4h-3c-2.8 0-5 2.2-5 5v2H6v4h3v7h4v-7h3l1-4h-4V9c0-.6.4-1 1-1z" />
    </svg>
  );
}

export type FooterOpeningHour = {
  day: string;
  open?: string;
  close?: string;
  closed?: boolean;
};

export type FooterContact = {
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
  youtubeUrl?: string | null;
  mapEmbedUrl?: string | null;
  openingHours?: FooterOpeningHour[] | null;
};

type Props = {
  logoUrl?: string | null;
  contact?: FooterContact | null;
  settings?: SiteSettings | null;
  modules?: PublicModules;
  hasContent?: NavContentFlags;
  sponsors?: PublicSponsor[];
  locale?: PublicLocale;
  /** Visitor notifications are on: link to /notificacoes. */
  notificationsLink?: boolean;
};

const DAY_ORDER = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
];

/**
 * Large-screen grid of the footer, keyed by the number of grid children (the brand block plus
 * the link columns + contacts). Written out literally for Tailwind.
 */
const FOOTER_GRID: Record<number, string> = {
  1: "lg:grid-cols-[1fr]",
  2: "lg:grid-cols-[1.15fr_minmax(9rem,1fr)]",
  3: "lg:grid-cols-[1.15fr_repeat(2,minmax(8rem,1fr))]",
  4: "lg:grid-cols-[1.15fr_repeat(3,minmax(8rem,1fr))]",
  5: "lg:grid-cols-[1.15fr_repeat(3,minmax(7.5rem,1fr))_minmax(11rem,1.1fr)]",
};

/** Grid class for brand + `columnCount` link columns + optional contacts column. */
export function footerGridClass(columnCount: number, hasContacts = false): string {
  const total = Math.min(5, Math.max(1, Math.trunc(columnCount) + 1 + (hasContacts ? 1 : 0)));
  return FOOTER_GRID[total];
}

function socialButtonClass() {
  return "inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-line-strong text-cream transition hover:border-accent hover:text-accent-bright";
}

export function SiteFooter({
  logoUrl,
  contact,
  settings,
  modules,
  hasContent,
  sponsors = [],
  locale = "pt",
  notificationsLink = false,
}: Props) {
  const copy = t(locale);
  const footer = copy.footer;
  const scheduleClosed = copy.schedule.closed;
  const src = logoUrl || "/logo.png";
  const clubName = settings?.clubName ?? "VH Team Fighters";
  const tagline = (settings?.footerSlogan ?? "").trim() || footer.tagline;
  const footerSponsors = sponsors.slice(0, siteLimit(settings, "footerSponsorsMax"));
  const showSponsorsStrip = Boolean(modules?.sponsors) && footerSponsors.length > 0;
  const showSponsorsLink = Boolean(modules?.sponsors);
  const columns = resolveFooterColumns(modules ?? PUBLIC_MODULE_DEFAULTS, hasContent);
  const year = new Date().getFullYear();

  const address = contact?.address?.trim() || settings?.associationAddress?.trim() || null;
  const phone = contact?.phone?.trim() || null;
  const email = contact?.email?.trim() || null;
  const instagram = contact?.instagramUrl?.trim() || null;
  const facebook = contact?.facebookUrl?.trim() || null;
  const waDigits =
    whatsappDigits(settings?.associationWhatsapp) || whatsappDigits(phone);
  const waHref = waDigits ? `https://wa.me/${waDigits}` : null;
  const hours = [...(contact?.openingHours ?? [])].sort(
    (a, b) => DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day),
  );
  const hasContacts = Boolean(address || phone || email || hours.length);

  return (
    <footer className="border-t border-line bg-ink text-cream/70">
      {showSponsorsStrip && (
        <div className="border-b border-line">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-6 px-6 py-6">
            <p className="text-xs uppercase tracking-widest text-muted">{footer.sponsors}</p>
            {footerSponsors.map((s) => {
              const logo = mediaUrl(s.logoUrl);
              const node = logo ? (
                // Width/height only reserve space: w-auto keeps each logo's own shape.
                <MediaImage
                  src={logo}
                  alt={s.name}
                  width={100}
                  height={32}
                  className="h-8 w-auto max-w-[100px] object-contain opacity-80 grayscale transition hover:opacity-100 hover:grayscale-0"
                />
              ) : (
                <span className="text-xs text-muted">{s.name}</span>
              );
              return s.websiteUrl ? (
                <a
                  key={s.id}
                  href={s.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={s.name}
                >
                  {node}
                </a>
              ) : (
                <span key={s.id}>{node}</span>
              );
            })}
            <Link href="/patrocinadores" className="text-xs uppercase tracking-widest text-accent-bright">
              {footer.seeAll}
            </Link>
          </div>
        </div>
      )}

      <div
        className={`mx-auto grid max-w-[1200px] gap-10 px-6 py-12 sm:grid-cols-2 ${footerGridClass(columns.length, hasContacts)}`}
      >
        <div className="sm:col-span-2 lg:col-span-1">
          <div className="flex items-center gap-3">
            <MediaImage
              src={src}
              alt=""
              width={52}
              height={52}
              className="h-[52px] w-[52px] rounded-[10px] object-contain"
            />
            <p className="font-display text-xl tracking-wide text-cream uppercase">{clubName}</p>
          </div>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">{tagline}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {instagram ? (
              <a
                href={instagram}
                target="_blank"
                rel="noopener noreferrer"
                className={socialButtonClass()}
                aria-label={footer.socialInstagram}
                data-testid="footer-social-instagram"
              >
                <InstagramIcon className="h-4 w-4" />
              </a>
            ) : null}
            {facebook ? (
              <a
                href={facebook}
                target="_blank"
                rel="noopener noreferrer"
                className={socialButtonClass()}
                aria-label={footer.socialFacebook}
                data-testid="footer-social-facebook"
              >
                <FacebookIcon className="h-4 w-4" />
              </a>
            ) : null}
            {waHref ? (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className={socialButtonClass()}
                aria-label={footer.socialWhatsapp}
                data-testid="footer-social-whatsapp"
              >
                <MessageCircle className="h-4 w-4" aria-hidden />
              </a>
            ) : null}
          </div>
          <Link
            href="/contactos"
            className="mt-5 inline-flex min-h-11 items-center rounded-md bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-strong"
          >
            {footer.trialCta}
          </Link>
        </div>

        {columns.map((col) => (
          <div key={col.id}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              {copy.nav[col.labelKey] ?? col.labelKey}
            </p>
            <ul className="mt-3 space-y-1 md:space-y-2">
              {col.links.map((link) => (
                <li key={`${col.id}-${link.href}`}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-11 items-center py-0 text-sm text-cream/85 transition-colors hover:text-cream md:min-h-0 md:py-1"
                  >
                    {copy.nav[link.labelKey] ?? link.labelKey}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}

        {hasContacts ? (
          <div className="sm:col-span-2 lg:col-span-1" data-testid="footer-contacts">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              {footer.contact}
            </p>
            <ul className="mt-3 space-y-3 text-sm">
              {address ? (
                <li className="flex gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-accent-bright" aria-hidden />
                  <div>
                    <p className="text-cream/85 whitespace-pre-line">{address}</p>
                    <a
                      href={mapsSearchUrl(address)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex min-h-11 items-center text-accent-bright hover:text-cream"
                    >
                      {footer.map} →
                    </a>
                  </div>
                </li>
              ) : null}
              {phone ? (
                <li className="flex gap-3">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-accent-bright" aria-hidden />
                  <a
                    href={`tel:${phone.replace(/\s/g, "")}`}
                    className="inline-flex min-h-11 items-center text-cream/85 hover:text-cream"
                  >
                    {phone}
                  </a>
                </li>
              ) : null}
              {email ? (
                <li className="flex gap-3">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-accent-bright" aria-hidden />
                  <a
                    href={`mailto:${email}`}
                    className="inline-flex min-h-11 min-w-0 items-center text-cream/85 [overflow-wrap:anywhere] hover:text-cream"
                  >
                    {email}
                  </a>
                </li>
              ) : null}
              {hours.length > 0 ? (
                <li className="flex gap-3">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-accent-bright" aria-hidden />
                  <ul className="space-y-0.5 text-cream/85" aria-label={footer.hours}>
                    {hours.map((h) => (
                      <li key={h.day}>
                        {weekdayShortLabel(h.day, locale)}{" "}
                        {h.closed
                          ? scheduleClosed
                          : `${h.open ?? ""}–${h.close ?? ""}`.replace(/^–|–$/g, "")}
                      </li>
                    ))}
                  </ul>
                </li>
              ) : null}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-6 pb-[calc(4.5rem+env(safe-area-inset-bottom))] pt-5 text-xs text-muted sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:pb-5">
          <p>
            © {year} {clubName} · {footer.rightsReserved}
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href="/privacidade" className="inline-flex min-h-11 items-center hover:text-cream">
              {footer.privacy}
            </Link>
            {notificationsLink ? (
              <Link
                href="/notificacoes"
                className="inline-flex min-h-11 items-center hover:text-cream"
              >
                {copy.publicPush.title}
              </Link>
            ) : null}
            {showSponsorsLink ? (
              <Link
                href="/patrocinadores"
                className="inline-flex min-h-11 items-center hover:text-cream"
              >
                {footer.sponsors}
              </Link>
            ) : null}
            <LanguageSelect locale={locale} label={copy.language} variant="compact" />
            <BackToTop label={footer.backToTop} />
          </div>
        </div>
      </div>
    </footer>
  );
}
