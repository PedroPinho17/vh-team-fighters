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
 * História page masthead: kicker + title + intro with the club logo
 * (desktop two-column; mobile stacked, title first).
 */
export function HistoryPageHeader({ locale, logoUrl, title, intro, clubName }: Props) {
  const copy = t(locale).history;
  const alt = crestAlt(locale, clubName);

  return (
    <header className="grid gap-8 md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] md:items-center md:gap-12">
      <div className="min-w-0 order-1">
        <p className="text-xs uppercase tracking-[0.2em] text-accent-bright">{copy.title}</p>
        <h1 className="mt-3 font-display text-6xl tracking-wide md:text-7xl">{title}</h1>
        {intro ? <p className="mt-5 max-w-2xl text-lg text-cream/85">{intro}</p> : null}
      </div>

      <div className="order-2 flex justify-start md:justify-end">
        <div
          className="flex h-28 w-28 items-center justify-center border border-line bg-panel/40 p-3 sm:h-32 sm:w-32 md:h-40 md:w-40 md:p-4"
          data-testid="history-header-logo"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoUrl}
            alt={alt}
            className="max-h-full max-w-full object-contain"
          />
        </div>
      </div>
    </header>
  );
}
