import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { publicGet } from "@/lib/api";
import { getBranding } from "@/lib/branding";
import { getPublicModules } from "@/lib/modules";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";
import { markdownToHtml } from "@/lib/markdown";
import { mediaUrl } from "@/lib/utils";
import { getSiteContent } from "@/lib/site-content";
import { personAnchorId } from "@/lib/people-public";
import { SeeMoreLink } from "@/components/see-more-link";
import { HistoryPageHeader } from "@/components/history-page-header";
import { HistoryTimeline } from "@/components/history-timeline";
import { HistoryLeadership, type HistoryLeadershipData } from "@/components/history-leadership";
import { PersonPhoto } from "@/components/person-photo";

type HistoryPage = {
  title: string;
  intro?: string | null;
  bodyMarkdown?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
};

type Milestone = {
  id: string;
  year: number;
  title: string;
  body: string;
  imageKey?: string | null;
  sortOrder: number;
};

type HistoryPayload = {
  page: HistoryPage | null;
  foundedYear: number | null;
  founderName: string | null;
  founder?: { id: string; name: string; photoKey?: string | null } | null;
  milestones: Milestone[];
  leadership?: HistoryLeadershipData | null;
};

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const copy = t(locale).history;
  try {
    const data = await publicGet<HistoryPayload>("/api/public/history");
    return {
      title: data.page?.seoTitle || data.page?.title || copy.title,
      description: data.page?.seoDescription || copy.metaDescription,
    };
  } catch {
    return { title: copy.title, description: copy.metaDescription };
  }
}

export default async function HistoriaPage() {
  const locale = await getRequestLocale();
  const copy = t(locale);
  const historyCopy = copy.history;
  const modules = await getPublicModules();
  if (!modules.history) notFound();

  const [data, branding, siteContent] = await Promise.all([
    publicGet<HistoryPayload>("/api/public/history").catch(() => null),
    getBranding(),
    getSiteContent(),
  ]);

  const title = data?.page?.title || historyCopy.title;
  const milestones = data?.milestones ?? [];
  const body = data?.page?.bodyMarkdown?.trim();
  const bodyHtml = body ? markdownToHtml(body) : null;
  const clubName = siteContent.settings?.clubName ?? null;
  const founder = data?.founder ?? null;
  const founderName = data?.founderName?.trim() || founder?.name?.trim() || null;
  const timelineItems = milestones.map((m) => ({
    id: m.id,
    year: m.year,
    title: m.title,
    body: m.body,
    imageUrl: mediaUrl(m.imageKey),
  }));

  return (
    <div className="bg-ink text-cream">
      <div className="mx-auto max-w-[1200px] px-6 pb-20 pt-10 md:pt-14">
        <HistoryPageHeader
          locale={locale}
          logoUrl={branding.logoUrl}
          title={title}
          intro={data?.page?.intro}
          clubName={clubName}
        />

        {data && (data.foundedYear != null || founderName) && (
          <dl
            className="mt-12 grid gap-6 rounded-xl border border-line bg-panel px-5 py-6 sm:grid-cols-2"
            data-testid="history-stats"
          >
            {data.foundedYear != null && (
              <div className="sm:border-r sm:border-line sm:pr-6">
                <dd className="font-display text-5xl tracking-wide text-cream md:text-6xl">
                  {data.foundedYear}
                </dd>
                <dt className="mt-2 text-[11px] uppercase tracking-[0.16em] text-muted">
                  {historyCopy.founded}
                </dt>
              </div>
            )}
            {founderName && (
              <div>
                <dd className="text-xl font-semibold text-cream md:text-2xl">{founderName}</dd>
                <dt className="mt-2 text-[11px] uppercase tracking-[0.16em] text-muted">
                  {historyCopy.founder}
                </dt>
              </div>
            )}
          </dl>
        )}

        {(bodyHtml || founderName) && (
          <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,720px)_minmax(0,1fr)] lg:items-start">
            {bodyHtml ? (
              <div
                className="prose-vh max-w-[720px] text-cream/85"
                dangerouslySetInnerHTML={{ __html: bodyHtml }}
              />
            ) : (
              <div />
            )}
            {founderName ? (
              <aside className="overflow-hidden rounded-xl border border-line bg-panel">
                <PersonPhoto
                  src={mediaUrl(founder?.photoKey) ?? null}
                  alt={founderName}
                  sizes="(max-width: 1024px) 100vw, 320px"
                  clubName={clubName}
                />
                <div className="p-5">
                  <span className="inline-flex rounded-sm bg-accent px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-white">
                    {historyCopy.founderBadge}
                  </span>
                  <p className="mt-3 font-display text-3xl tracking-wide">{founderName}</p>
                  <SeeMoreLink
                    href={founder?.id ? `/coaches#${personAnchorId(founder.id)}` : "/coaches"}
                    className="mt-4"
                  >
                    {historyCopy.meetCoach}
                  </SeeMoreLink>
                </div>
              </aside>
            ) : null}
          </div>
        )}

        {/* Who leads the club comes before the timeline. Both sections keep mt-16. */}
        <HistoryLeadership
          leadership={data?.leadership}
          founder={founder}
          foundedYear={data?.foundedYear}
          clubName={clubName}
          copy={historyCopy}
        />

        {timelineItems.length === 0 ? (
          <section className="mt-16">
            <h2 className="font-display text-4xl tracking-wide">{historyCopy.timeline}</h2>
            <p className="mt-6 rounded-xl border border-line bg-panel p-6 text-muted">
              {historyCopy.empty}
            </p>
          </section>
        ) : (
          <HistoryTimeline
            locale={locale}
            heading={historyCopy.timeline}
            milestones={timelineItems}
            clubName={clubName}
          />
        )}
      </div>

      <section className="border-t border-line bg-panel" data-testid="history-cta">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-12 md:flex-row md:items-center md:justify-between md:py-14">
          <h2 className="max-w-xl font-display text-4xl tracking-wide md:text-5xl">
            {historyCopy.nextChapterCta}
          </h2>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/contactos"
              className="inline-flex min-h-12 items-center rounded-md bg-accent px-6 font-semibold text-white transition hover:bg-accent-strong"
            >
              {historyCopy.talkNow}
            </Link>
            <Link
              href="/coaches"
              className="inline-flex min-h-12 items-center rounded-md border border-line-strong px-6 font-semibold text-cream transition hover:border-accent hover:text-accent-bright"
            >
              {historyCopy.meetTeam}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
