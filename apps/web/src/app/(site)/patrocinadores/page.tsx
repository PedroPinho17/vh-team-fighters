import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { SponsorPlate, type SponsorPlateHeight } from "@/components/sponsor-plate";
import type { FooterContact } from "@/components/site-footer";
import { publicGet } from "@/lib/api";
import { getPublicModules } from "@/lib/modules";
import {
  getPublicSponsors,
  getSiteContent,
  pageOf,
  whatsappDigits,
  type PublicSponsor,
} from "@/lib/site-content";
import {
  BECOME_SPONSOR_ANCHOR,
  groupSponsorsByTier,
  sortSponsors,
  sponsorDossierMailto,
  sponsorLayoutMode,
  type SponsorTier,
} from "@/lib/sponsors-public";
import { markdownToHtml } from "@/lib/markdown";
import { getRequestLocale } from "@/lib/locale-server";
import { t, type Messages } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const [content, locale] = await Promise.all([getSiteContent(), getRequestLocale()]);
  const copy = t(locale).sponsors;
  const page = pageOf(content, "patrocinadores");
  return {
    title: page?.seoTitle ?? page?.title ?? copy.title,
    description: page?.seoDescription ?? page?.intro ?? copy.metaDescription,
  };
}

type SponsorsCopy = Messages["sponsors"];

function TierPill({ tier, copy }: { tier: SponsorTier; copy: SponsorsCopy }) {
  const tone =
    tier === "OURO"
      ? "bg-[#F6E7B8] text-[#7A5A12]"
      : tier === "PRATA"
        ? "bg-[#E3E5EA] text-[#41464F]"
        : "bg-[#EBD3BC] text-[#6B3F1D]";
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest ${tone}`}>
      {copy.tiers[tier]}
    </span>
  );
}

/** The plate, as a link to the sponsor's site when there is one. */
function LinkedPlate({ sponsor, height }: { sponsor: PublicSponsor; height: SponsorPlateHeight }) {
  const plate = <SponsorPlate sponsor={sponsor} height={height} />;
  if (!sponsor.websiteUrl) return plate;
  return (
    <a
      href={sponsor.websiteUrl}
      target="_blank"
      rel="noopener noreferrer"
      title={sponsor.name}
      className="block rounded-[10px] transition hover:opacity-90"
    >
      {plate}
    </a>
  );
}

function TierHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="flex items-baseline gap-3 border-b border-line pb-4">
      <h2 className="font-display text-4xl tracking-wide text-cream">{title}</h2>
      {subtitle ? <p className="text-sm text-muted">{subtitle}</p> : null}
    </div>
  );
}

function GoldCards({ items, copy }: { items: PublicSponsor[]; copy: SponsorsCopy }) {
  return (
    <ul className="mt-6 grid gap-5 md:grid-cols-2" data-testid="sponsors-gold">
      {items.map((s) => (
        <li key={s.id} className="rounded-xl border border-line bg-panel p-5">
          <SponsorPlate sponsor={s} height={170} />
          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="font-semibold text-cream">{s.name}</p>
            <TierPill tier="OURO" copy={copy} />
          </div>
          {s.websiteUrl ? (
            <a
              href={s.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-accent-bright hover:text-cream"
            >
              {copy.visitSite}
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
              <span className="sr-only">: {s.name}</span>
            </a>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function SilverCards({ items, copy }: { items: PublicSponsor[]; copy: SponsorsCopy }) {
  return (
    <ul className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-3" data-testid="sponsors-silver">
      {items.map((s) => (
        <li key={s.id} className="rounded-xl border border-line bg-panel p-4">
          <LinkedPlate sponsor={s} height={110} />
          <div className="mt-3 flex items-center justify-between gap-2">
            <p className="min-w-0 truncate text-sm font-semibold text-cream">{s.name}</p>
            <TierPill tier="PRATA" copy={copy} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function PlateGrid({
  items,
  height,
  columns,
  testId,
}: {
  items: PublicSponsor[];
  height: SponsorPlateHeight;
  columns: string;
  testId: string;
}) {
  return (
    <ul className={`mt-6 grid grid-cols-2 gap-3 ${columns}`} data-testid={testId}>
      {items.map((s) => (
        <li key={s.id}>
          <LinkedPlate sponsor={s} height={height} />
        </li>
      ))}
    </ul>
  );
}

export default async function PatrocinadoresPage() {
  const modules = await getPublicModules();
  if (!modules.sponsors) notFound();
  const messages = t(await getRequestLocale());
  const copy = messages.sponsors;

  const [sponsors, content, contact] = await Promise.all([
    getPublicSponsors(),
    getSiteContent(),
    publicGet<FooterContact>("/api/public/contact").catch(() => null),
  ]);
  const page = pageOf(content, "patrocinadores");
  // The benefits list of «Torna-te patrocinador», written in the backoffice.
  const benefitsHtml = page?.bodyMarkdown?.trim() ? markdownToHtml(page.bodyMarkdown) : "";

  const mode = sponsorLayoutMode(sponsors);
  const groups = groupSponsorsByTier(sponsors);
  const itemsOf = (tier: SponsorTier) => groups.find((g) => g.tier === tier)?.items ?? [];

  // Same WhatsApp number as the footer; without one, the contact page.
  const waDigits =
    whatsappDigits(content.settings?.associationWhatsapp) || whatsappDigits(contact?.phone);
  const talkHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(copy.whatsappPrefill)}`
    : "/contactos";
  const dossierHref = sponsorDossierMailto(contact?.email, copy.dossierSubject);

  return (
    <div className="bg-ink pb-20 pt-10 text-cream md:pt-14">
      <div className="mx-auto max-w-6xl px-5">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-bright">{copy.pageEyebrow}</p>
        <h1 className="mt-2 font-display text-6xl tracking-wide md:text-7xl">{page?.title ?? copy.title}</h1>
        {page?.intro && <p className="mt-4 max-w-2xl text-lg text-cream/85">{page.intro}</p>}

        {!sponsors.length ? (
          <p className="mt-14 text-muted">{copy.empty}</p>
        ) : mode === "tiers" ? (
          <div className="mt-14 space-y-14" data-testid="sponsors-page" data-mode="tiers">
            {itemsOf("OURO").length ? (
              <section>
                <TierHeading title={copy.tiers.OURO} subtitle={copy.goldSubtitle} />
                <GoldCards items={itemsOf("OURO")} copy={copy} />
              </section>
            ) : null}
            {itemsOf("PRATA").length ? (
              <section>
                <TierHeading title={copy.tiers.PRATA} />
                <SilverCards items={itemsOf("PRATA")} copy={copy} />
              </section>
            ) : null}
            {itemsOf("BRONZE").length ? (
              <section>
                <TierHeading title={copy.tiers.BRONZE} />
                <PlateGrid items={itemsOf("BRONZE")} height={72} columns="lg:grid-cols-5" testId="sponsors-bronze" />
              </section>
            ) : null}
          </div>
        ) : (
          <section className="mt-14" data-testid="sponsors-page" data-mode="flat">
            <TierHeading title={copy.flatTitle} />
            <PlateGrid items={sortSponsors(sponsors)} height={110} columns="lg:grid-cols-3" testId="sponsors-flat" />
          </section>
        )}

        <section
          id={BECOME_SPONSOR_ANCHOR}
          className="mt-20 scroll-mt-28 rounded-2xl border border-line bg-gradient-to-br from-accent/15 via-panel to-panel p-6 md:p-12"
          data-testid="become-sponsor"
        >
          <div className={benefitsHtml ? "grid gap-10 lg:grid-cols-2 lg:items-center" : undefined}>
            <div>
              {benefitsHtml ? (
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-bright">
                  {copy.becomeEyebrow}
                </p>
              ) : null}
              <h2 className="mt-2 font-display text-5xl tracking-wide text-cream">{copy.becomeTitle}</h2>
              {benefitsHtml ? <p className="mt-4 max-w-lg text-cream/80">{copy.becomeText}</p> : null}
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href={talkHref}
                  {...(waDigits ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="inline-flex min-h-11 items-center rounded-md bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-strong"
                  data-testid="become-sponsor-talk"
                >
                  {copy.talkToUs}
                </Link>
                {dossierHref ? (
                  <a
                    href={dossierHref}
                    className="inline-flex min-h-11 items-center rounded-md border border-line-strong px-5 text-sm font-semibold text-cream transition hover:border-accent"
                    data-testid="become-sponsor-dossier"
                  >
                    {copy.askDossier}
                  </a>
                ) : null}
              </div>
            </div>
            {benefitsHtml ? (
              <div
                className="prose-vh max-w-none [&_li]:mb-3 [&_li]:rounded-xl [&_li]:border [&_li]:border-line [&_li]:bg-ink/60 [&_li]:p-4"
                data-testid="become-sponsor-benefits"
                dangerouslySetInnerHTML={{ __html: benefitsHtml }}
              />
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
