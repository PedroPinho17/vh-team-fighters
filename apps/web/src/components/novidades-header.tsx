import Link from "next/link";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";

export type NovidadesTab = "noticias" | "eventos" | "galeria";

type Props = {
  locale: PublicLocale;
  active: NovidadesTab;
  counts: { noticias: number; eventos: number; galeria: number };
};

const TABS: Array<{ id: NovidadesTab; href: string }> = [
  { id: "noticias", href: "/noticias" },
  { id: "eventos", href: "/eventos" },
  { id: "galeria", href: "/galeria" },
];

/** Shared Novidades masthead with Notícias / Eventos / Galeria tabs + counts. */
export function NovidadesHeader({ locale, active, counts }: Props) {
  const copy = t(locale).novidades;

  function label(id: NovidadesTab): string {
    if (id === "noticias") return copy.tabNews;
    if (id === "eventos") return copy.tabEvents;
    return copy.tabGallery;
  }

  return (
    <header className="mb-10">
      <h1 className="font-display text-6xl tracking-wide text-cream md:text-7xl lg:text-[5.5rem]">
        {copy.title}
      </h1>
      <p className="mt-3 max-w-2xl text-lg text-cream/80">{copy.subtitle}</p>
      <nav className="mt-8 border-b border-line" aria-label={copy.title}>
        <ul className="flex flex-wrap gap-1">
          {TABS.map((tab) => {
            const current = tab.id === active;
            const count = counts[tab.id];
            return (
              <li key={tab.id}>
                <Link
                  href={tab.href}
                  aria-current={current ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm uppercase tracking-widest transition ${
                    current
                      ? "border-accent text-cream"
                      : "border-transparent text-muted hover:text-cream"
                  }`}
                >
                  {label(tab.id)}
                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-panel-2 px-1.5 text-[11px] text-muted">
                    {count}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
