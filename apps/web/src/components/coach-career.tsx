import { getApiBase } from "@/lib/api";
import {
  credentialMetaLine,
  hasCoachCareer,
  publicPersonCvUrl,
  sortCareerCredentials,
  sortCareerMilestones,
  type PublicPerson,
} from "@/lib/people-public";
import { cn } from "@/lib/utils";

/** Same-origin on SSR/public HTML; getApiBase() only when already in the browser. */
function publicCvHref(personId: string): string {
  const base = typeof window === "undefined" ? "" : getApiBase();
  return publicPersonCvUrl(personId, base);
}

export type CoachCareerCopy = {
  careerTitle: string;
  careerSubtitle: string;
  downloadCv: string;
  yearsInMartialArts: string;
  foundedClub: string;
  championsSince: string;
  championsSinceLabel: string;
  timelineHeading: string;
  credentialsHeading: string;
  rankLabel: string;
};

type Props = {
  person: PublicPerson;
  copy: CoachCareerCopy;
  clubName?: string | null;
};

type StatCell = {
  key: string;
  value: string;
  label: string;
};

function DownloadIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 19h14" />
    </svg>
  );
}

function MedalIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="9" r="5.25" />
      <path d="M8.5 13.5 7 21l5-2.5L17 21l-1.5-7.5" />
      <path d="M12 6.5v2.5" />
    </svg>
  );
}

function buildStats(
  person: PublicPerson,
  copy: CoachCareerCopy,
  clubName: string | null | undefined,
): StatCell[] {
  const cells: StatCell[] = [];
  if (person.yearsExperience != null) {
    cells.push({
      key: "years",
      value: String(person.yearsExperience),
      label: copy.yearsInMartialArts,
    });
  }
  const rank = person.rank?.trim();
  if (rank) {
    cells.push({
      key: "rank",
      value: rank,
      label: copy.rankLabel,
    });
  }
  if (person.foundedYear != null) {
    const club = clubName?.trim() || "";
    cells.push({
      key: "founded",
      value: String(person.foundedYear),
      label: copy.foundedClub.replace("{club}", club),
    });
  }
  if (person.championsSinceYear != null) {
    cells.push({
      key: "champions",
      value: copy.championsSince.replace("{year}", String(person.championsSinceYear)),
      label: copy.championsSinceLabel,
    });
  }
  return cells;
}

/** Public Percurso block under a coach profile card. */
export function CoachCareer({ person, copy, clubName }: Props) {
  if (!hasCoachCareer(person)) return null;

  const stats = buildStats(person, copy, clubName);
  const milestones = sortCareerMilestones(person.milestones ?? []);
  const credentials = sortCareerCredentials(person.credentials ?? []);
  const hasCv = Boolean(person.cvPdfKey?.trim());
  const cvHref = hasCv ? publicCvHref(person.id) : null;
  const subtitle = copy.careerSubtitle.replace("{name}", person.name);

  return (
    <section className="mt-8 text-cream" data-testid="coach-career">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="font-display text-4xl uppercase tracking-wide md:text-5xl">
            {copy.careerTitle}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted md:text-base">{subtitle}</p>
        </div>
        {cvHref ? (
          <a
            href={cvHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-md border border-line-strong px-4 text-sm font-semibold text-cream transition hover:border-accent hover:text-white"
            data-testid="coach-career-cv"
          >
            <DownloadIcon className="h-4 w-4" />
            {copy.downloadCv}
          </a>
        ) : null}
      </div>

      {stats.length > 0 ? (
        <div
          className={cn(
            "mt-8 grid grid-cols-1 gap-6 border-y border-line py-6 sm:gap-0",
            stats.length === 1 && "sm:grid-cols-1",
            stats.length === 2 && "sm:grid-cols-2",
            stats.length === 3 && "sm:grid-cols-3",
            stats.length >= 4 && "sm:grid-cols-4",
          )}
          data-testid="coach-career-stats"
        >
          {stats.map((stat, index) => (
            <div
              key={stat.key}
              className={cn(
                "min-w-0 sm:px-5",
                index > 0 && "sm:border-l sm:border-line",
              )}
              data-testid={`coach-career-stat-${stat.key}`}
            >
              <p className="font-display text-3xl uppercase tracking-wide text-cream md:text-4xl">
                {stat.value}
              </p>
              <p className="mt-1 text-sm text-muted">{stat.label}</p>
            </div>
          ))}
        </div>
      ) : null}

      {milestones.length || credentials.length ? (
        <div className="mt-10 grid gap-10 md:grid-cols-2 md:gap-12">
          {milestones.length ? (
            <div data-testid="coach-career-timeline">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                {copy.timelineHeading}
              </h3>
              <ol className="relative mt-6 space-y-6 pl-1">
                <span
                  aria-hidden
                  className="pointer-events-none absolute bottom-1 left-[0.4375rem] top-1 w-px bg-line-strong"
                />
                {milestones.map((m) => (
                  <li key={m.id} className="relative pl-8" data-testid={`coach-career-milestone-${m.id}`}>
                    <span
                      aria-hidden
                      className={cn(
                        "absolute left-0 top-1.5 z-10 h-3.5 w-3.5 -translate-x-1/2 rounded-full",
                        m.highlight
                          ? "bg-accent ring-4 ring-ink"
                          : "border-2 border-line-strong bg-ink",
                      )}
                    />
                    <p className="font-display text-2xl leading-none tracking-wide text-cream md:text-3xl">
                      {m.year}
                    </p>
                    <p className="mt-1.5 text-sm font-semibold text-cream md:text-base">{m.title}</p>
                    {m.detail?.trim() ? (
                      <p className="mt-0.5 text-sm text-muted">{m.detail.trim()}</p>
                    ) : null}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}

          {credentials.length ? (
            <div data-testid="coach-career-credentials">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                {copy.credentialsHeading}
              </h3>
              <ul className="mt-6 space-y-5">
                {credentials.map((c) => {
                  const meta = credentialMetaLine(c);
                  return (
                    <li
                      key={c.id}
                      className="flex gap-3"
                      data-testid={`coach-career-credential-${c.id}`}
                    >
                      <MedalIcon className="mt-0.5 h-5 w-5 shrink-0 text-accent-bright" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-cream md:text-base">{c.title}</p>
                        {meta ? <p className="mt-0.5 text-sm text-muted">{meta}</p> : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
