import { BrandCover } from "@/components/brand-cover";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";

type Props = {
  locale: PublicLocale;
  /** Same URL as SiteHeader / SiteFooter (`getBranding().logoUrl`). */
  logoUrl: string;
  title: string;
  intro?: string | null;
  clubName?: string | null;
};

function crestAlt(locale: PublicLocale, clubName?: string | null): string {
  const name = clubName?.trim() || "VH Team Fighters";
  return t(locale).home.heroCrestAlt.replace("{clubName}", name);
}

/**
 * História page hero: breadcrumb, H1, intro, and crest / group visual on the right.
 */
export function HistoryPageHeader({ locale, logoUrl, title, intro, clubName }: Props) {
  const copy = t(locale).history;
  const alt = crestAlt(locale, clubName);

  return (
    <header className="grid gap-10 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] md:items-end md:gap-12">
      <div className="min-w-0">
        <nav aria-label="Breadcrumb" className="text-sm text-muted">
          <ol className="flex flex-wrap items-center gap-2">
            <li>{copy.breadcrumbClub}</li>
            <li aria-hidden>/</li>
            <li className="font-medium text-cream" aria-current="page">
              {copy.title}
            </li>
          </ol>
        </nav>
        <h1 className="mt-4 font-display text-6xl tracking-wide text-cream md:text-7xl lg:text-[5.5rem]">
          {title}
        </h1>
        {intro ? (
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-cream/85">{intro}</p>
        ) : null}
      </div>

      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-panel">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt={alt}
            className="h-full w-full object-contain p-8"
            data-testid="history-header-logo"
          />
        ) : (
          <BrandCover clubName={clubName} subtitle={copy.title} />
        )}
      </div>
    </header>
  );
}
