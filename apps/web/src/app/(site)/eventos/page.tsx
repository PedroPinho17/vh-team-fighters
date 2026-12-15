import { notFound } from "next/navigation";
import Link from "next/link";
import { getPublicModules } from "@/lib/modules";
import { publicGet } from "@/lib/api";
import type { Metadata } from "next";
import { getRequestLocale } from "@/lib/locale-server";
import { getFormat } from "@/lib/format";
import { t } from "@/lib/i18n";
import { EventCard, type PublicEvent } from "@/components/event-card";
import { NovidadesHeader } from "@/components/novidades-header";
import { getNovidadesCounts } from "@/lib/novidades-counts";
import { getSiteContent } from "@/lib/site-content";
import { lisbonTodayYmd } from "@/lib/schedule-week";
import { splitEventsByDate } from "@vh/shared";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).events;
  return { title: copy.title, description: copy.metaDescription };
}

export default async function EventosPage() {
  if (!(await getPublicModules()).events) notFound();
  const locale = await getRequestLocale();
  const { formatDate } = getFormat(locale);
  const copy = t(locale);
  const [events, counts, content] = await Promise.all([
    publicGet<PublicEvent[]>("/api/public/events").catch(() => [] as PublicEvent[]),
    getNovidadesCounts(),
    getSiteContent(),
  ]);
  // Same rule as the homepage «Eventos» block (shared with the API).
  const { upcoming, past } = splitEventsByDate(events, lisbonTodayYmd());
  const instagram = content.settings?.associationInstagram?.trim() || null;
  const instagramHref = instagram
    ? instagram.startsWith("http")
      ? instagram
      : `https://instagram.com/${instagram.replace(/^@/, "")}`
    : null;

  return (
    <div className="bg-ink pt-10 md:pt-14">
      <div className="mx-auto max-w-[1200px] px-6 pb-20">
        <NovidadesHeader locale={locale} active="eventos" counts={counts} />

        <section>
          <h2 className="font-display text-3xl tracking-wide text-cream md:text-4xl">
            {copy.events.upcoming}
          </h2>
          {upcoming.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-line-strong px-6 py-10 text-center">
              <p className="text-muted">{copy.novidades.upcomingEmpty}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-3">
                <Link
                  href="/horarios"
                  className="inline-flex min-h-11 items-center rounded-md border border-line-strong px-5 text-sm font-semibold text-cream hover:border-accent"
                >
                  {copy.novidades.seeSchedule}
                </Link>
                {instagramHref ? (
                  <a
                    href={instagramHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center rounded-md border border-line-strong px-5 text-sm font-semibold text-cream hover:border-accent"
                  >
                    {copy.novidades.followInstagram}
                  </a>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              {upcoming.map((e) => (
                <EventCard
                  key={e.id}
                  event={e}
                  formatDate={formatDate}
                  resultTemplate={copy.novidades.resultLabel}
                />
              ))}
            </div>
          )}
        </section>

        {past.length > 0 ? (
          <section className="mt-14">
            <h2 className="font-display text-3xl tracking-wide text-cream md:text-4xl">
              {copy.events.past}
            </h2>
            <div className="mt-6 space-y-4">
              {past.map((e) => (
                <EventCard
                  key={e.id}
                  event={e}
                  formatDate={formatDate}
                  resultTemplate={copy.novidades.resultLabel}
                />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
