"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MediaImage } from "@/components/ui/media-image";
import type { PublicSponsor } from "@/lib/site-content";
import { mediaUrl } from "@/lib/utils";

type Props = {
  sponsors: PublicSponsor[];
  label: string;
  seeAll: string;
};

/**
 * Sponsors strip at the top of the footer. Not on the homepage, which already has the
 * «Quem nos apoia» section. usePathname is known while rendering on the server, so the
 * strip is never added or removed after the page loads.
 */
export function FooterSponsorsStrip({ sponsors, label, seeAll }: Props) {
  const pathname = usePathname();
  if (!sponsors.length || pathname === "/") return null;
  return (
    <div className="border-b border-line" data-testid="footer-sponsors">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-6 px-6 py-6">
        <p className="text-xs uppercase tracking-widest text-muted">{label}</p>
        {sponsors.map((s) => {
          const logo = mediaUrl(s.logoUrl);
          const node = logo ? (
            // Width/height only reserve space: w-auto keeps each logo's own shape. Always in colour.
            <MediaImage
              src={logo}
              alt={s.name}
              width={100}
              height={32}
              className="h-8 w-auto max-w-[100px] object-contain opacity-90 transition hover:opacity-100"
            />
          ) : (
            <span className="text-xs text-muted">{s.name}</span>
          );
          return s.websiteUrl ? (
            <a key={s.id} href={s.websiteUrl} target="_blank" rel="noopener noreferrer" title={s.name}>
              {node}
            </a>
          ) : (
            <span key={s.id}>{node}</span>
          );
        })}
        <Link href="/patrocinadores" className="text-xs uppercase tracking-widest text-accent-bright">
          {seeAll}
        </Link>
      </div>
    </div>
  );
}
