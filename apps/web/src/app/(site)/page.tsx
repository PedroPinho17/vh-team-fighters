import Link from "next/link";
import type { Metadata } from "next";
import { publicGet } from "@/lib/api";
import { SITE_HOME_TAG } from "@/lib/cache-tags";
import { mediaUrl } from "@/lib/utils";
import { getPublicModules } from "@/lib/modules";
import {
  getPublicSponsors,
  getSiteContent,
  pageOf,
} from "@/lib/site-content";
import { FaqAccordion } from "@/components/faq-accordion";
import { PublicPlansSection } from "@/components/public-plans";
import { SponsorStrip } from "@/components/sponsor-strip";
import { getRequestLocale } from "@/lib/locale-server";
import { DATE_LOCALE } from "@/lib/locale";
import { t } from "@/lib/i18n";

type Home = {
  heroTitle: string;
  heroSubtitle: string;
  bodyText: string;
  ctaPrimaryLabel: string;
  ctaPrimaryHref: string;
  ctaSecondaryLabel?: string | null;
  ctaSecondaryHref?: string | null;
  heroImageKey?: string | null;
  updatedAt?: string | Date | null;
};

type Person = {
  id: string;
  name: string;
  role: string;
  bio: string;
  photoKey?: string | null;
};
type Event = { id: string; title: string; date: string; location?: string | null };

async function getHome(): Promise<Home | null> {
  try {
    return await publicGet<Home>("/api/public/home", { tags: [SITE_HOME_TAG] });
  } catch {
    return null;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const content = await getSiteContent();
  const settings = content.settings;
  const title = settings?.defaultSeoTitle ?? t(locale).nav["/"];
  const description = settings?.defaultSeoDescription ?? t(locale).home.subtitle;
  return {
    title: title === settings?.clubName ? "Início" : title,
    description,
    openGraph: {
      title: settings?.clubName ?? "VH Team Fighters",
      description: settings?.footerSlogan ?? description,
    },
  };
}

export default async function HomePage() {
  const locale = await getRequestLocale();
  const copy = t(locale);
  const [home, fighters, events, modules, content] = await Promise.all([
    getHome(),
    publicGet<Person[]>("/api/public/people?role=FIGHTER").catch(() => [] as Person[]),
    publicGet<Event[]>("/api/public/events").catch(() => [] as Event[]),
    getPublicModules(),
    getSiteContent(),
  ]);
  const sponsors = modules.sponsors ? await getPublicSponsors() : [];

  const heroImage = mediaUrl(home?.heroImageKey, home?.updatedAt) ?? null;
  const teamPage = pageOf(content, "home.team");
  const eventsPage = pageOf(content, "home.events");
  const modalities = content.modalities;
  const faq = modules.faq ? content.faq : [];

  return (
    <>
      <section className="relative min-h-[100svh] overflow-hidden">
        <div
          className="absolute inset-0 bg-ink bg-cover bg-center"
          style={heroImage ? { backgroundImage: `url(${heroImage})` } : undefined}
          role={heroImage ? "img" : undefined}
          aria-label={heroImage ? home?.heroTitle ?? "VH Team Fighters" : undefined}
        />
        {/* Legibility scrim over the photo only (not decorative). */}
        {heroImage && <div className="absolute inset-0 bg-ink/70 md:bg-ink/60" />}
        <div className="absolute inset-x-0 bottom-0 h-px bg-line" />
        <div className="relative mx-auto flex min-h-[100svh] max-w-6xl flex-col justify-end px-5 pb-20 pt-32">
          <span aria-hidden className="animate-rise mb-6 block h-1 w-14 bg-accent" />
          <h1 className="animate-rise break-words font-display text-6xl leading-[0.9] tracking-wide text-cream sm:text-7xl md:text-8xl lg:text-9xl">
            {home?.heroTitle ?? content.settings?.clubName ?? "VH Team Fighters"}
          </h1>
          <p className="animate-rise-delay mt-4 max-w-xl text-lg text-cream/80 md:text-xl">
            {home?.heroSubtitle ?? content.settings?.footerSlogan ?? copy.home.subtitle}
          </p>
          <div className="animate-rise-delay mt-8 flex flex-wrap gap-3">
            <Link
              href={home?.ctaPrimaryHref ?? "/contactos"}
              className="inline-flex h-12 items-center rounded-md bg-accent px-6 font-semibold text-white transition hover:bg-accent-strong"
            >
              {home?.ctaPrimaryLabel ?? copy.cta.enroll}
            </Link>
            {home?.ctaSecondaryHref && (
              <Link
                href={home.ctaSecondaryHref}
                className="inline-flex h-12 items-center rounded-md border border-cream/30 px-6 font-semibold text-cream transition hover:border-accent hover:text-accent-bright"
              >
                {home.ctaSecondaryLabel ?? copy.cta.learnMore}
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="bg-ink text-cream">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-2 md:items-center md:py-24">
          <h2 className="font-display text-5xl tracking-wide md:text-6xl">
            {teamPage?.title ?? copy.home.team}
          </h2>
          <p className="text-lg leading-relaxed text-cream/85">
            {home?.bodyText || copy.home.teamBody}
          </p>
        </div>
      </section>

      {modalities.length > 0 && (
        <section className="border-t border-line bg-panel text-cream">
          <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
            <h2 className="font-display text-5xl tracking-wide">{copy.home.modalities}</h2>
            <div className="mt-10 grid gap-6 sm:grid-cols-2">
              {modalities.map((m) => {
                const image = mediaUrl(m.imageUrl);
                return (
                  <article
                    key={m.id}
                    className="overflow-hidden rounded-lg border border-line bg-ink"
                  >
                    {image && (
                      <div
                        className="h-40 bg-cover bg-center"
                        style={{ backgroundImage: `url(${image})` }}
                        role="img"
                        aria-label={m.name}
                      />
                    )}
                    <div className="p-5">
                      <h3 className="font-display text-3xl">{m.name}</h3>
                      <p className="mt-3 text-sm leading-relaxed text-muted">
                        {m.shortDescription || m.description}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <section className="border-t border-line bg-ink">
        <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
          <div className="mb-10 flex items-end justify-between gap-4">
            <h2 className="font-display text-5xl tracking-wide text-cream">
              {teamPage?.intro?.trim() || copy.home.fighters}
            </h2>
            <Link href="/lutadores" className="text-sm uppercase tracking-widest text-accent-bright">
              {copy.footer.seeAll}
            </Link>
          </div>
          {fighters.length ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {fighters.slice(0, 3).map((p) => {
                const photo = mediaUrl(p.photoKey);
                return (
                  <article key={p.id} className="overflow-hidden rounded-lg border border-line bg-panel">
                    <div
                      className="h-48 bg-panel-2 bg-cover bg-center"
                      style={{
                        backgroundImage: photo
                          ? `url(${photo})`
                          : "none",
                      }}
                      role={photo ? "img" : undefined}
                      aria-label={photo ? p.name : undefined}
                    />
                    <div className="p-5">
                      <h3 className="font-display text-3xl text-cream">{p.name}</h3>
                      <p className="mt-3 line-clamp-3 text-sm text-muted">{p.bio}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="text-muted">
              {teamPage?.bodyMarkdown?.trim() || copy.home.teamEmpty}
            </p>
          )}
        </div>
      </section>

      {modules.events && (
        <section className="border-t border-line bg-panel">
          <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
            <h2 className="font-display text-5xl tracking-wide text-cream">
              {eventsPage?.title ?? copy.home.events}
            </h2>
            <div className="mt-8 space-y-4">
              {events.slice(0, 3).map((e) => (
                <Link
                  key={e.id}
                  href={`/eventos/${e.id}`}
                  className="flex flex-col justify-between gap-2 border-b border-line py-4 transition hover:border-accent md:flex-row md:items-center"
                >
                  <span className="font-display text-2xl text-cream">{e.title}</span>
                  <span className="text-sm text-muted">
                    {new Date(e.date).toLocaleDateString(DATE_LOCALE[locale])}
                    {e.location ? ` · ${e.location}` : ""}
                  </span>
                </Link>
              ))}
              {!events.length && (
                <p className="text-muted">
                  {eventsPage?.bodyMarkdown?.trim() || copy.home.eventsEmpty}
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {modules.payments && <PublicPlansSection />}

      {faq.length > 0 && (
        <section className="border-t border-line bg-ink text-cream">
          <div className="mx-auto max-w-3xl px-5 py-16 md:py-24">
            <h2 className="font-display text-5xl tracking-wide">{copy.home.faqTitle}</h2>
            <p className="mt-3 text-muted">{copy.home.faqIntro}</p>
            <div className="mt-8">
              <FaqAccordion items={faq} tone="dark" />
            </div>
          </div>
        </section>
      )}

      {modules.sponsors && (
        <SponsorStrip sponsors={sponsors} title={copy.footer.sponsors} seeAll={copy.footer.seeAll} />
      )}
    </>
  );
}
