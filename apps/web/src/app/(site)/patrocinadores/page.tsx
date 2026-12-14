import { MediaImage } from "@/components/ui/media-image";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicModules } from "@/lib/modules";
import {
  getPublicSponsors,
  getSiteContent,
  pageOf,
  type PublicSponsor,
} from "@/lib/site-content";
import { mediaUrl } from "@/lib/utils";
import { markdownToHtml } from "@/lib/markdown";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";

const TIER_ORDER: PublicSponsor["tier"][] = ["OURO", "PRATA", "BRONZE"];

export async function generateMetadata(): Promise<Metadata> {
  const [content, locale] = await Promise.all([getSiteContent(), getRequestLocale()]);
  const copy = t(locale).sponsors;
  const page = pageOf(content, "patrocinadores");
  return {
    title: page?.seoTitle ?? page?.title ?? copy.title,
    description: page?.seoDescription ?? page?.intro ?? copy.metaDescription,
  };
}

export default async function PatrocinadoresPage() {
  const modules = await getPublicModules();
  if (!modules.sponsors) notFound();
  const messages = t(await getRequestLocale());
  const copy = messages.sponsors;

  const [sponsors, content] = await Promise.all([
    getPublicSponsors(),
    getSiteContent(),
  ]);
  const page = pageOf(content, "patrocinadores");
  const bodyHtml = page?.bodyMarkdown ? markdownToHtml(page.bodyMarkdown) : "";

  const byTier = TIER_ORDER.map((tier) => ({
    tier,
    items: sponsors
      .filter((s) => s.tier === tier)
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, "pt")),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="bg-ink pb-20 pt-10 text-cream md:pt-14">
      <div className="mx-auto max-w-6xl px-5">
        <p className="mb-6 text-sm text-muted">
          <Link href="/" className="underline hover:text-accent-bright">
            {messages.common.backHome}
          </Link>
        </p>
        <h1 className="font-display text-6xl tracking-wide md:text-7xl">
          {page?.title ?? copy.title}
        </h1>
        {page?.intro && (
          <p className="mt-4 max-w-2xl text-lg text-cream/85">{page.intro}</p>
        )}
        {bodyHtml && (
          <div
            className="prose-vh mt-8 max-w-3xl"
            dangerouslySetInnerHTML={{ __html: bodyHtml }}
          />
        )}

        {byTier.length ? (
          <div className="mt-14 space-y-14">
            {byTier.map(({ tier, items }) => (
              <section key={tier}>
                <h2 className="font-display text-4xl tracking-wide">
                  {copy.tiers[tier]}
                </h2>
                <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((s) => {
                    const logo = mediaUrl(s.logoUrl);
                    const card = (
                      <div className="flex h-full flex-col items-center justify-center gap-4 border border-line bg-panel p-8 text-center transition hover:border-accent">
                        {logo ? (
                          // Width/height only reserve space: w-auto keeps each logo's own shape.
                          <MediaImage
                            src={logo}
                            alt={s.name}
                            width={240}
                            height={64}
                            className="h-16 w-auto max-w-full object-contain"
                          />
                        ) : null}
                        <p className="font-semibold">{s.name}</p>
                      </div>
                    );
                    return (
                      <li key={s.id}>
                        {s.websiteUrl ? (
                          <a
                            href={s.websiteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block h-full"
                          >
                            {card}
                          </a>
                        ) : (
                          card
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <p className="mt-14 text-muted">
            {copy.empty}
          </p>
        )}
      </div>
    </div>
  );
}
