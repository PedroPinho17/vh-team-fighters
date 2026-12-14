"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus, Trophy } from "lucide-react";
import { FighterProfileModal, type FighterProfileCopy } from "@/components/fighter-profile-modal";
import { PersonModalityTags } from "@/components/person-modality-tags";
import { PersonPhoto } from "@/components/person-photo";
import {
  displayPersonModalities,
  firstBioSentence,
  type PublicPerson,
} from "@/lib/people-public";
import { mediaUrl } from "@/lib/utils";

export type FightersRosterCopy = FighterProfileCopy & {
  alsoTrains: string;
  viewProfile: string;
  competeTitle: string;
  competeBody: string;
  competeCta: string;
  modalitiesLabel: string;
};

type Props = {
  people: PublicPerson[];
  copy: FightersRosterCopy;
  clubName?: string | null;
  /** Initial athlete id from `?atleta=` (server-resolved). */
  initialAtletaId?: string | null;
};

function FighterCard({
  person,
  copy,
  clubName,
  onOpen,
  buttonRef,
  priority = false,
}: {
  person: PublicPerson;
  copy: FightersRosterCopy;
  clubName?: string | null;
  onOpen: (id: string, trigger: HTMLButtonElement) => void;
  buttonRef?: (el: HTMLButtonElement | null) => void;
  /** First card: its photo is the LCP on phones, so it loads straight away. */
  priority?: boolean;
}) {
  const photo = mediaUrl(person.photoKey);
  const modalities = displayPersonModalities(person);
  const primary = modalities[0];
  const summary = firstBioSentence(person.bio);
  const title = person.titles?.map((t) => t.trim()).find(Boolean) ?? null;

  return (
    <article
      className="flex h-full flex-col overflow-hidden rounded-xl border border-line bg-panel"
      data-testid="person-card"
      data-person-id={person.id}
    >
      <div className="relative">
        <PersonPhoto
          src={photo}
          alt={person.name}
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          clubName={clubName}
          className="md:h-auto"
          imageClassName="object-[center_20%]"
          priority={priority}
        />
        <div className="absolute left-3 top-3 flex flex-wrap gap-2">
          {primary ? (
            <span className="inline-flex rounded-full bg-accent px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-white">
              {primary.name}
            </span>
          ) : null}
          {person.weightKg != null ? (
            <span className="inline-flex rounded-full bg-ink/85 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-cream">
              {person.weightKg} kg
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h2 className="font-display text-[40px] leading-none tracking-wide text-cream uppercase">
          {person.name}
        </h2>

        {title ? (
          <p
            className="mt-4 flex items-start gap-3 rounded-lg border border-accent/35 bg-accent-soft px-3 py-2.5 text-sm text-cream"
            data-testid="fighter-card-title"
          >
            <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-accent-bright" aria-hidden />
            <span>{title}</span>
          </p>
        ) : null}

        {summary ? (
          <p className="mt-4 text-sm leading-relaxed text-cream/80" data-testid="fighter-card-summary">
            {summary}
          </p>
        ) : null}

        {modalities.length > 1 ? (
          <div className="mt-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              {copy.alsoTrains}
            </p>
            <PersonModalityTags
              modalities={modalities}
              label={copy.modalitiesLabel}
              showAll
              secondaryOnly
              className="mt-2"
            />
          </div>
        ) : null}

        <button
          type="button"
          ref={buttonRef}
          className="mt-auto inline-flex min-h-12 w-full items-center justify-center rounded-md border border-line-strong px-4 text-sm font-semibold uppercase tracking-widest text-cream transition hover:border-accent hover:text-white"
          onClick={(e) => onOpen(person.id, e.currentTarget)}
          data-testid="fighter-open-profile"
        >
          {copy.viewProfile}
        </button>
      </div>
    </article>
  );
}

/** Fighters grid with compete CTA and accessible profile modal (`?atleta=`). */
export function FightersRoster({ people, copy, clubName, initialAtletaId = null }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [activeId, setActiveId] = useState<string | null>(initialAtletaId);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  /** Last `atleta` value we pushed to the URL — ignore echo from our own replace. */
  const lastWrittenAtleta = useRef<string | null>(initialAtletaId);

  const activeIndex = activeId ? people.findIndex((p) => p.id === activeId) : -1;
  const modalOpen = activeIndex >= 0;

  const syncQuery = useCallback(
    (atletaId: string | null) => {
      lastWrittenAtleta.current = atletaId;
      const params = new URLSearchParams(searchParams.toString());
      if (atletaId) params.set("atleta", atletaId);
      else params.delete("atleta");
      const q = params.toString();
      router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  // Share links + browser back/forward. Skip when the URL still matches what we wrote.
  const atletaFromUrl = searchParams.get("atleta");
  useEffect(() => {
    if (atletaFromUrl === lastWrittenAtleta.current) return;
    lastWrittenAtleta.current = atletaFromUrl;
    if (atletaFromUrl && people.some((p) => p.id === atletaFromUrl)) {
      setActiveId(atletaFromUrl);
      return;
    }
    setActiveId(null);
  }, [atletaFromUrl, people]);

  const openProfile = useCallback(
    (id: string, trigger: HTMLButtonElement) => {
      returnFocusRef.current = trigger;
      setActiveId(id);
      syncQuery(id);
    },
    [syncQuery],
  );

  const closeProfile = useCallback(() => {
    setActiveId(null);
    syncQuery(null);
    // Restore focus after unmount (modal's own effect may not run if we stop rendering it).
    queueMicrotask(() => returnFocusRef.current?.focus());
  }, [syncQuery]);

  const navigate = useCallback(
    (index: number) => {
      const next = people[index];
      if (!next) return;
      const btn = buttonRefs.current.get(next.id);
      if (btn) returnFocusRef.current = btn;
      setActiveId(next.id);
      syncQuery(next.id);
    },
    [people, syncQuery],
  );

  if (!people.length) return null;

  return (
    <>
      <div
        className="mt-12 grid gap-6"
        style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(340px, 100%), 1fr))" }}
        data-testid="person-roster"
        data-layout="fighters"
      >
        {people.map((person, index) => (
          <FighterCard
            key={person.id}
            priority={index === 0}
            person={person}
            copy={copy}
            clubName={clubName}
            onOpen={openProfile}
            buttonRef={(el) => {
              if (el) buttonRefs.current.set(person.id, el);
              else buttonRefs.current.delete(person.id);
            }}
          />
        ))}

        <div
          className="flex min-h-[280px] flex-col items-start justify-center gap-4 rounded-xl border border-dashed border-line-strong bg-transparent p-6"
          data-testid="fighters-compete-cta"
        >
          <Plus className="h-10 w-10 text-accent-bright" aria-hidden strokeWidth={1.5} />
          <h3 className="font-display text-3xl tracking-wide text-cream uppercase">
            {copy.competeTitle}
          </h3>
          <p className="max-w-sm text-sm leading-relaxed text-muted">{copy.competeBody}</p>
          <Link
            href="/contactos"
            className="inline-flex min-h-11 items-center text-sm uppercase tracking-widest text-accent-bright hover:text-cream"
          >
            {copy.competeCta}
            <span aria-hidden className="ml-2">
              →
            </span>
          </Link>
        </div>
      </div>

      {modalOpen ? (
        <FighterProfileModal
          people={people}
          index={activeIndex}
          open={modalOpen}
          onClose={closeProfile}
          onNavigate={navigate}
          copy={copy}
          clubName={clubName}
          returnFocusRef={returnFocusRef}
        />
      ) : null}
    </>
  );
}
