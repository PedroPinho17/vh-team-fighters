import Link from "next/link";
import { mediaUrl } from "@/lib/utils";
import type { PublicModules } from "@/lib/modules";
import type { PublicSponsor, SiteSettings } from "@/lib/site-content";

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
};

export function SiteFooter({
  logoUrl,
  contact,
  settings,
  modules,
  sponsors = [],
}: Props) {
  const src = logoUrl || "/logo.png";
  const clubName = settings?.clubName ?? "VH Team Fighters";
  const slogan = settings?.footerSlogan ?? "Boxe · Kickboxing · Lobão";
  const phone = contact?.phone;
  const address = contact?.address ?? settings?.associationAddress ?? "Lobão";
  const phoneHref = phone ? `tel:${phone.replace(/\s/g, "")}` : null;
  const showSponsors = Boolean(modules?.sponsors) && sponsors.length > 0;

  return (
    <footer className="border-t border-white/10 bg-ink text-cream/70">
      {showSponsors && (
        <div className="border-b border-white/10">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-6 px-5 py-6">
            <p className="text-xs uppercase tracking-widest text-cream/40">Patrocinadores</p>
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
                <span className="text-xs text-cream/55">{s.name}</span>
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
            <Link href="/patrocinadores" className="text-xs uppercase tracking-widest text-accent">
              Ver todos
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
            {address && <p className="mt-1 text-xs text-cream/50">{address}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-5 text-sm">
          <Link href="/contactos" className="hover:text-accent">
            Contactos
          </Link>
          <Link href="/privacidade" className="hover:text-accent">
            Privacidade
          </Link>
          {modules?.association && (
            <Link href="/associacao" className="hover:text-accent">
              Associação
            </Link>
          )}
          {modules?.sponsors && (
            <Link href="/patrocinadores" className="hover:text-accent">
              Patrocinadores
            </Link>
          )}
          {phoneHref && (
            <a href={phoneHref} className="hover:text-accent">
              {phone}
            </a>
          )}
          {contact?.instagramUrl && (
            <a
              href={contact.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-accent"
            >
              Instagram
            </a>
          )}
          {contact?.facebookUrl && (
            <a
              href={contact.facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-accent"
            >
              Facebook
            </a>
          )}
          {contact?.youtubeUrl && (
            <a
              href={contact.youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-accent"
            >
              YouTube
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}
