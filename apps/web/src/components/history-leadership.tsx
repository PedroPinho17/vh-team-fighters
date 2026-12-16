import { SeeMoreLink } from "@/components/see-more-link";
import { PersonPhoto } from "@/components/person-photo";
import { personAnchorId } from "@/lib/people-public";
import { userInitials } from "@/lib/user-initials";
import { cn, mediaUrl } from "@/lib/utils";

/** «Quem lidera o clube» as GET /api/public/history serves it (already translated). */
export type HistoryLeadershipData = {
  id: string;
  leadershipTitle: string | null;
  leadershipIntro: string | null;
  presidentName: string | null;
  presidentRoleLabel: string | null;
  presidentQuote: string | null;
  presidentPhotoKey: string | null;
  showFounder: boolean;
  founderBlurb: string | null;
};

export type HistoryLeadershipFounder = { id: string; name: string; photoKey?: string | null };

export type HistoryLeadershipCopy = {
  leadershipTitle: string;
  leadershipIntro: string;
  presidentFallbackRole: string;
  presidentPhotoAlt: string;
  founderSince: string;
  founderLabel: string;
  viewProfile: string;
};

type Props = {
  leadership: HistoryLeadershipData | null | undefined;
  founder: HistoryLeadershipFounder | null | undefined;
  foundedYear: number | null | undefined;
  clubName?: string | null;
  copy: HistoryLeadershipCopy;
};

function text(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Section between the timeline and «Escreve o próximo capítulo». The president card shows
 * only with a name; the founder card only when switched on with a public coach. Without
 * any card the section is not rendered. One card takes the full width; on mobile the
 * cards stack with the president first.
 */
export function HistoryLeadership({ leadership, founder, foundedYear, clubName, copy }: Props) {
  if (!leadership) return null;
  const presidentName = text(leadership.presidentName);
  const founderName = leadership.showFounder ? text(founder?.name) : null;
  if (!presidentName && !founderName) return null;

  const title = text(leadership.leadershipTitle) ?? copy.leadershipTitle;
  const intro = text(leadership.leadershipIntro) ?? copy.leadershipIntro;
  const both = Boolean(presidentName && founderName);

  return (
    <section className="mt-16" aria-labelledby="history-leadership-title" data-testid="history-leadership">
      <h2 id="history-leadership-title" className="font-display text-4xl tracking-wide">
        {title}
      </h2>
      <p className="mt-3 max-w-2xl text-cream/75">{intro}</p>
      <div
        className={cn("mt-8 grid gap-6", both && "lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]")}
        data-testid="history-leadership-cards"
        data-count={both ? 2 : 1}
      >
        {presidentName ? (
          <PresidentCard
            name={presidentName}
            role={text(leadership.presidentRoleLabel) ?? copy.presidentFallbackRole}
            quote={text(leadership.presidentQuote)}
            photoUrl={mediaUrl(leadership.presidentPhotoKey) ?? null}
            photoAlt={copy.presidentPhotoAlt.replace("{name}", presidentName)}
          />
        ) : null}
        {founderName && founder ? (
          <FounderCard
            founder={founder}
            name={founderName}
            blurb={text(leadership.founderBlurb)}
            label={
              foundedYear != null
                ? copy.founderSince.replace("{year}", String(foundedYear))
                : copy.founderLabel
            }
            viewProfile={copy.viewProfile}
            clubName={clubName}
          />
        ) : null}
      </div>
    </section>
  );
}

function PresidentCard({
  name,
  role,
  quote,
  photoUrl,
  photoAlt,
}: {
  name: string;
  role: string;
  quote: string | null;
  photoUrl: string | null;
  photoAlt: string;
}) {
  return (
    <article
      className="grid gap-6 rounded-xl border border-line bg-panel p-5 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)] sm:items-center md:p-6"
      data-testid="history-president"
    >
      {photoUrl ? (
        <PersonPhoto
          src={photoUrl}
          alt={photoAlt}
          sizes="(max-width: 640px) 100vw, 200px"
          className="rounded-lg md:h-auto"
        />
      ) : (
        <div
          className="mx-auto flex size-28 items-center justify-center rounded-full border border-line-strong bg-panel-2 font-display text-4xl tracking-wide text-cream sm:size-36"
          aria-hidden="true"
          data-testid="history-president-initials"
        >
          {userInitials(name)}
        </div>
      )}
      <div>
        {quote ? (
          <blockquote className="text-xl leading-relaxed text-cream md:text-2xl" data-testid="history-president-quote">
            <span aria-hidden="true" className="mr-1 font-display text-4xl leading-none text-accent">
              “
            </span>
            {quote}
            <span aria-hidden="true" className="ml-1 font-display text-4xl leading-none text-accent">
              ”
            </span>
          </blockquote>
        ) : null}
        <p className={cn("font-display text-3xl tracking-wide text-cream", quote && "mt-5")}>{name}</p>
        <p className="mt-1 text-[11px] uppercase tracking-[0.16em] text-muted">{role}</p>
      </div>
    </article>
  );
}

function FounderCard({
  founder,
  name,
  blurb,
  label,
  viewProfile,
  clubName,
}: {
  founder: HistoryLeadershipFounder;
  name: string;
  blurb: string | null;
  label: string;
  viewProfile: string;
  clubName?: string | null;
}) {
  return (
    <article
      className="grid gap-5 rounded-xl border border-line bg-panel p-5 sm:grid-cols-[minmax(0,140px)_minmax(0,1fr)] sm:items-start md:p-6"
      data-testid="history-founder"
    >
      <PersonPhoto
        src={mediaUrl(founder.photoKey) ?? null}
        alt={name}
        sizes="(max-width: 640px) 100vw, 140px"
        className="rounded-lg md:h-auto"
        clubName={clubName}
      />
      <div>
        <span className="inline-flex rounded-sm bg-accent px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-white">
          {label}
        </span>
        <p className="mt-3 font-display text-3xl tracking-wide text-cream">{name}</p>
        {blurb ? <p className="mt-2 text-cream/80">{blurb}</p> : null}
        <SeeMoreLink href={`/coaches#${personAnchorId(founder.id)}`} className="mt-4">
          {viewProfile}
        </SeeMoreLink>
      </div>
    </article>
  );
}
