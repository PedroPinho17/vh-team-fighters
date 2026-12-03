import Link from "next/link";
import { mediaUrl } from "@/lib/utils";
import type { PublicModules } from "@/lib/modules";
import type { PublicSponsor, SiteSettings } from "@/lib/site-content";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";

export type FooterContact = {
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
  youtubeUrl?: string | null;
};

type Props = {
  logoUrl?: string | null;
  contact?: FooterContact | null;
  settings?: SiteSettings | null;
  modules?: PublicModules;
  sponsors?: PublicSponsor[];
  locale?: PublicLocale;
};

export function SiteFooter({
  logoUrl,
  contact,
  settings,
  modules,
  sponsors = [],
  locale = "pt",
}: Props) {
  const copy = t(locale).footer;
  const src = logoUrl || "/logo.png";
  const clubName = settings?.clubName ?? "VH Team Fighters";
  const slogan = settings?.footerSlogan ?? "Boxe · Kickboxing · Lobão";
  const phone = contact?.phone;
  const address = contact?.address ?? settings?.associationAddress ?? "Lobão";
  const phoneHref = phone ? `tel:${phone.replace(/\s/g, "")}` : null;
  const showSponsors = Boolean(modules?.sponsors) && sponsors.length > 0;

  return (
    <footer className="border-t border-line bg-ink text-cream/70">
      {showSponsors && (
        <div className="border-b border-line">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-6 px-5 py-6">
            <p className="text-xs uppercase tracking-widest text-muted">{copy.sponsors}</p>
            {sponsors.slice(0, 8).map((s) => {
              const logo = mediaUrl(s.logoUrl);
              const node = logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logo}
                  alt={s.name}
                  className="h-8 w-auto max-w-[100px] object-contain opacity-80"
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
              {copy.seeAll}
            </Link>
          </div>
        </div>
      )}
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={clubName} className="h-14 w-14 object-contain" />
          <div>
            <p className="font-display text-xl text-cream">{clubName}</p>
            <p className="mt-1 text-sm">{slogan}</p>
            {address && <p className="mt-1 text-xs text-muted">{address}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <Link href="/contactos" className="inline-flex min-h-11 items-center transition-colors hover:text-cream">
            {copy.contact}
          </Link>
          <Link href="/privacidade" className="inline-flex min-h-11 items-center transition-colors hover:text-cream">
            {copy.privacy}
          </Link>
          {modules?.association && (
            <Link href="/associacao" className="inline-flex min-h-11 items-center transition-colors hover:text-cream">
              {copy.association}
            </Link>
          )}
          {modules?.sponsors && (
            <Link href="/patrocinadores" className="inline-flex min-h-11 items-center transition-colors hover:text-cream">
              {copy.sponsors}
            </Link>
          )}
          {phoneHref && (
            <a href={phoneHref} className="inline-flex min-h-11 items-center transition-colors hover:text-cream">
              {phone}
            </a>
          )}
          {contact?.instagramUrl && (
            <a
              href={contact.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center transition-colors hover:text-cream"
            >
              Instagram
            </a>
          )}
          {contact?.facebookUrl && (
            <a
              href={contact.facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center transition-colors hover:text-cream"
            >
              Facebook
            </a>
          )}
          {contact?.youtubeUrl && (
            <a
              href={contact.youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center transition-colors hover:text-cream"
            >
              YouTube
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}
