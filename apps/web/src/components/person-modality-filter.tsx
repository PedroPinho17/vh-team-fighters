import Link from "next/link";
import { peopleFilterHref } from "@/lib/people-public";

type ModalityOpt = { slug: string; name: string };

type Props = {
  path: "/coaches" | "/lutadores";
  options: ModalityOpt[];
  activeSlug: string | null;
  lang: string | null;
  allLabel: string;
  filterLabel: string;
  /**
   * When set, hide the filter unless there are at least this many people
   * (lutadores / coaches: 3). Still requires 2+ modality options.
   */
  peopleCount?: number;
  minPeople?: number;
};

/** Link/chip filter by modality (works without JS; keeps ?lang=). Hidden when fewer than 2 options. */
export function PersonModalityFilter({
  path,
  options,
  activeSlug,
  lang,
  allLabel,
  filterLabel,
  peopleCount,
  minPeople = 3,
}: Props) {
  if (typeof peopleCount === "number" && peopleCount < minPeople) return null;
  if (options.length < 2) return null;

  const chip = (active: boolean) =>
    active
      ? "border-accent bg-accent/20 text-cream"
      : "border-line-strong text-cream/75 hover:border-accent hover:text-cream";

  return (
    <nav className="mt-8" aria-label={filterLabel}>
      {/* One scrolling row on every screen. Wrapped chips change lines when the web font
          arrives (uppercase + tracking differ from the fallback) and push the page down (CLS). */}
      <ul className="-mx-6 flex snap-x gap-2 overflow-x-auto px-6 pb-2 [scrollbar-width:thin] [&>li]:shrink-0 [&>li]:snap-start">
        <li>
          <Link
            href={peopleFilterHref(path, { lang, modality: null })}
            className={`inline-flex min-h-11 items-center border px-3 text-xs uppercase tracking-widest ${chip(!activeSlug)}`}
            aria-current={!activeSlug ? "page" : undefined}
          >
            {allLabel}
          </Link>
        </li>
        {options.map((m) => {
          const active = activeSlug === m.slug;
          return (
            <li key={m.slug}>
              <Link
                href={peopleFilterHref(path, { lang, modality: m.slug })}
                className={`inline-flex min-h-11 items-center border px-3 text-xs uppercase tracking-widest ${chip(active)}`}
                aria-current={active ? "page" : undefined}
              >
                {m.name}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
