import { notFound } from "next/navigation";
import Link from "next/link";
import { getPublicModules } from "@/lib/modules";
import { publicGet } from "@/lib/api";
import type { Metadata } from "next";
import { getRequestLocale } from "@/lib/locale-server";
import { getFormat } from "@/lib/format";
import { t } from "@/lib/i18n";
import { NovidadesHeader } from "@/components/novidades-header";
import { getNovidadesCounts } from "@/lib/novidades-counts";
import { getSiteContent } from "@/lib/site-content";
import { lisbonTodayYmd } from "@/lib/schedule-week";
import { PublicPushPrompt } from "@/components/public-push/public-push-prompt";
import { getPublicPushStatus } from "@/lib/public-push-server";
import { splitEventsByDate } from "@vh/shared";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).events;
  return { title: copy.title, description: copy.metaDescription };
}

type Event = {
  id: string;
  title: string;
  date: string;
  location?: string | null;
  description?: string | null;
  imageKey?: string | null;
  result?: string | null;
};

function EventRow({
  event,
  formatDate,
  resultTemplate,
}: {
  event: Event;
  formatDate: (value: string) => string;
  resultTemplate: string;
}) {
  const day = event.date.slice(8, 10);
  const monthLabel = formatDate(event.date);
  return (
    <Link
      href={`/eventos/${event.id}`}
      className="flex gap-4 rounded-xl border border-line bg-panel p-4 transition hover:border-accent sm:gap-6 sm:p-5"
    >
      <div className="flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-md border border-line bg-ink">
        <span className="font-display text-3xl leading-none text-cream">{day}</span>
        <span className="mt-0.5 text-[10px] uppercase tracking-widest text-accent-bright">
          {monthLabel.split(" ").slice(1, 2).join(" ") || monthLabel}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        {event.location ? (
          <p className="text-xs uppercase tracking-widest text-muted">{event.location}</p>
        ) : null}
        <h2 className="mt-1 font-display text-2xl tracking-wide text-cream sm:text-3xl">
          {event.title}
        </h2>
        {event.description ? (
          <p className="mt-2 text-sm text-cream/75">{event.description}</p>
        ) : null}
        {event.result?.trim() ? (
          <p className="mt-3 inline-flex rounded-sm bg-accent-soft px-2 py-1 text-xs font-semibold uppercase tracking-widest text-accent-bright">
            {resultTemplate.replace("{result}", event.result.trim())}
          </p>
        ) : null}
      </div>
    </Link>
  );
}

export default async function EventosPage() {
  if (!(await getPublicModules()).events) notFound();
  const locale = await getRequestLocale();
  const { formatDate } = getFormat(locale);
  const copy = t(locale);
  const [events, counts, content, pushStatus] = await Promise.all([
    publicGet<Event[]>("/api/public/events").catch(() => [] as Event[]),
    getNovidadesCounts(),
    getSiteContent(),
    getPublicPushStatus(),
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
        <PublicPushPrompt status={pushStatus} locale={locale} topic="events" className="mb-8" />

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
                <EventRow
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
                <EventRow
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
