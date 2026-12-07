import Link from "next/link";
import { mediaUrl } from "@/lib/utils";
import { PUBLIC_MODULE_DEFAULTS, type PublicModules } from "@/lib/modules";
import type { PublicSponsor, SiteSettings } from "@/lib/site-content";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { resolveFooterColumns, type NavContentFlags } from "@/lib/public-nav";
import { InstallAppButton } from "@/components/pwa/install-app-button";

export type FooterContact = {
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
  youtubeUrl?: string | null;
  mapEmbedUrl?: string | null;
};

type Props = {
  logoUrl?: string | null;
  contact?: FooterContact | null;
  settings?: SiteSettings | null;
  modules?: PublicModules;
  hasContent?: NavContentFlags;
  sponsors?: PublicSponsor[];
  locale?: PublicLocale;
};

/**
 * Large-screen grid of the footer, keyed by the number of grid children (the brand block plus
 * the link columns). Written out in full because Tailwind only emits classes it can read
 * literally, and `repeat(auto-fit, ...)` is not valid inside a mixed track list.
 */
const FOOTER_GRID: Record<number, string> = {
  1: "lg:grid-cols-[1fr]",
  2: "lg:grid-cols-[1.2fr_minmax(9rem,1fr)]",
  3: "lg:grid-cols-[1.2fr_repeat(2,minmax(9rem,1fr))]",
  4: "lg:grid-cols-[1.2fr_repeat(3,minmax(9rem,1fr))]",
  5: "lg:grid-cols-[1.2fr_repeat(4,minmax(9rem,1fr))]",
};

/** Grid class for a footer with `columnCount` link columns next to the brand block. */
export function footerGridClass(columnCount: number): string {
  const total = Math.min(5, Math.max(1, Math.trunc(columnCount) + 1));
  return FOOTER_GRID[total];
}

function mapsSearchUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

export function SiteFooter({
  logoUrl,
  contact,
  settings,
  modules,
  hasContent,
  sponsors = [],
  locale = "pt",
}: Props) {
  const copy = t(locale);
  const footer = copy.footer;
  const src = logoUrl || "/logo.png";
  const clubName = settings?.clubName ?? "VH Team Fighters";
  const slogan = settings?.footerSlogan ?? "Boxe · Kickboxing · Lobão";
  const phone = contact?.phone;
  const email = contact?.email;
  const address = contact?.address ?? settings?.associationAddress ?? "Lobão";
  const phoneHref = phone ? `tel:${phone.replace(/\s/g, "")}` : null;
  const mailHref = email ? `mailto:${email}` : null;
  const showSponsors = Boolean(modules?.sponsors) && sponsors.length > 0;
  const columns = resolveFooterColumns(modules ?? PUBLIC_MODULE_DEFAULTS, hasContent);

  return (
    <footer className="border-t border-line bg-ink text-cream/70">
      {showSponsors && (
        <div className="border-b border-line">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-6 px-5 py-6">
            <p className="text-xs uppercase tracking-widest text-muted">{footer.sponsors}</p>
            {sponsors.slice(0, 8).map((s) => {
              const logo = mediaUrl(s.logoUrl);
              const node = logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logo}
                  alt={s.name}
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
        className={`mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:grid-cols-2 ${footerGridClass(columns.length)}`}
      >
        <div>
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="h-14 w-14 object-contain" />
            <div>
              <p className="font-display text-xl text-cream">{clubName}</p>
              <p className="mt-1 text-sm">{slogan}</p>
            </div>
          </div>
          {address && <p className="mt-4 text-sm text-muted">{address}</p>}
          {address && (
            <a
              href={mapsSearchUrl(address)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex min-h-11 items-center text-xs uppercase tracking-widest text-accent-bright hover:text-cream"
            >
              {footer.map}
            </a>
          )}
          <div className="mt-4 flex flex-col gap-1 text-sm">
            {phoneHref && (
              <a href={phoneHref} className="inline-flex min-h-11 items-center hover:text-cream">
                {footer.phone}: {phone}
              </a>
            )}
            {mailHref && (
              <a href={mailHref} className="inline-flex min-h-11 items-center hover:text-cream">
                {footer.email}: {email}
              </a>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {contact?.instagramUrl && (
              <a
                href={contact.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center hover:text-cream"
              >
                Instagram
              </a>
            )}
            {contact?.facebookUrl && (
              <a
                href={contact.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center hover:text-cream"
              >
                Facebook
              </a>
            )}
            {contact?.youtubeUrl && (
              <a
                href={contact.youtubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center hover:text-cream"
              >
                YouTube
              </a>
            )}
          </div>
        </div>

        {columns.map((col) => (
          <div key={col.id}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              {copy.nav[col.labelKey] ?? col.labelKey}
            </p>
            <ul className="mt-3 space-y-1">
              {col.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-11 items-center text-sm transition-colors hover:text-cream"
                  >
                    {copy.nav[link.labelKey] ?? link.labelKey}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-line">
        {/* Extra bottom room on phones so the floating buttons never sit on these links. */}
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 pb-[calc(4.5rem+env(safe-area-inset-bottom))] pt-5 text-xs text-muted sm:pb-5">
          <p>© {new Date().getFullYear()} {clubName}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            <Link href="/privacidade" className="inline-flex min-h-11 items-center hover:text-cream">
              {footer.privacy}
            </Link>
            <Link href="/contactos" className="inline-flex min-h-11 items-center hover:text-cream">
              {footer.contact}
            </Link>
            <InstallAppButton className="inline-flex min-h-11 items-center hover:text-cream" />
          </div>
        </div>
      </div>
    </footer>
  );
}
