"use client";

import { useState } from "react";
import { markdownToHtml } from "@/lib/markdown";
import { isLongFighterBio } from "@/lib/people-public";

export type FighterBioCopy = {
  bioMore: string;
  bioLess: string;
};

/**
 * Athlete biography in the profile modal. Long ones (> 320 characters) start clamped to
 * 4 lines with «Ler biografia completa». Mount it with `key={person.id}` so switching
 * athlete starts clamped again.
 */
export function FighterBio({
  bio,
  id,
  copy,
}: {
  bio: string | null | undefined;
  /** Id of the text block (the toggle's aria-controls). */
  id: string;
  copy: FighterBioCopy;
}) {
  const [expanded, setExpanded] = useState(false);
  const html = bio ? markdownToHtml(bio) : "";
  if (!html) return null;
  const long = isLongFighterBio(bio);
  const clamped = long && !expanded;

  return (
    <div className="mt-6">
      <div
        id={id}
        className={`prose-invert max-w-none text-sm leading-relaxed text-cream/85 [&_li]:my-1 [&_strong]:text-cream [&_ul]:list-disc [&_ul]:pl-5 ${
          clamped
            ? // Paragraphs run inline while clamped so the 4 lines count across them.
              "line-clamp-4 [&_li]:inline [&_p]:inline [&_p+p]:before:content-['_'] [&_ul]:inline"
            : ""
        }`}
        dangerouslySetInnerHTML={{ __html: html }}
        data-testid="fighter-profile-bio"
        data-clamped={clamped ? "true" : undefined}
      />
      {long ? (
        <button
          type="button"
          className="mt-2.5 inline-flex min-h-11 items-center text-[13px] font-semibold uppercase tracking-[0.08em] text-accent-bright transition hover:text-white"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((v) => !v)}
          data-testid="fighter-profile-bio-toggle"
        >
          {expanded ? copy.bioLess : copy.bioMore}
        </button>
      ) : null}
    </div>
  );
}
