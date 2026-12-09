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
};

/** Link/chip filter by modality (works without JS; keeps ?lang=). Hidden when fewer than 2 options. */
export function PersonModalityFilter({
  path,
  options,
  activeSlug,
  lang,
  allLabel,
  filterLabel,
}: Props) {
  if (options.length < 2) return null;

  const chip = (active: boolean) =>
    active
      ? "border-accent bg-accent/20 text-cream"
      : "border-line-strong text-cream/75 hover:border-accent hover:text-cream";

  return (
    <nav className="mt-8" aria-label={filterLabel}>
      <ul className="flex flex-wrap gap-2">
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
