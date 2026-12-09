"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Characters at which we always offer «Ver mais» even before layout measures overflow. */
export const PERSON_BIO_TOGGLE_CHARS = 160;

type Props = {
  text: string;
  readMore: string;
  readLess: string;
  className?: string;
  /** When true, always show the full text (featured layout). */
  full?: boolean;
};

/**
 * Grid-card bio: ~4 lines with an accessible «Ver mais» / «Ver menos» toggle.
 * Featured cards pass `full` so the whole text is visible.
 */
export function PersonBio({ text, readMore, readLess, className, full = false }: Props) {
  const id = useId();
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [needsToggle, setNeedsToggle] = useState(
    () => !full && text.trim().length >= PERSON_BIO_TOGGLE_CHARS,
  );

  useEffect(() => {
    if (full) {
      setNeedsToggle(false);
      return;
    }
    if (text.trim().length >= PERSON_BIO_TOGGLE_CHARS) {
      setNeedsToggle(true);
      return;
    }
    const el = ref.current;
    if (!el || open) return;
    const measure = () => {
      if (el.scrollHeight > el.clientHeight + 1) setNeedsToggle(true);
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [text, full, open]);

  if (!text) return null;

  if (full) {
    return <p className={cn("text-sm leading-relaxed text-cream/70 md:text-base", className)}>{text}</p>;
  }

  return (
    <div className={cn("mt-3", className)}>
      <p ref={ref} id={id} className={cn("text-sm text-cream/70", !open && "line-clamp-4")}>
        {text}
      </p>
      {needsToggle ? (
        <button
          type="button"
          className="mt-2 min-h-11 text-xs uppercase tracking-widest text-accent-bright hover:text-cream sm:pointer-fine:min-h-0"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? readLess : readMore}
        </button>
      ) : null}
    </div>
  );
}
