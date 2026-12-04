"use client";

import { useCallback, useEffect, useState } from "react";
import { mediaUrl } from "@/lib/utils";

type Item = {
  id: string;
  imageKey: string;
  alt?: string | null;
  album?: string | null;
};

export type GalleryLabels = {
  empty: string;
  photoAlt: string;
  enlarged: string;
  close: string;
  previous: string;
  next: string;
};

export function GalleryGrid({ items, labels }: { items: Item[]; labels: GalleryLabels }) {
  const [active, setActive] = useState<number | null>(null);

  const close = useCallback(() => setActive(null), []);
  const prev = useCallback(() => {
    setActive((i) => (i == null ? i : (i + items.length - 1) % items.length));
  }, [items.length]);
  const next = useCallback(() => {
    setActive((i) => (i == null ? i : (i + 1) % items.length));
  }, [items.length]);

  useEffect(() => {
    if (active == null) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, close, prev, next]);

  if (!items.length) {
    return (
      <p className="mt-8 text-muted">{labels.empty}</p>
    );
  }

  const current = active != null ? items[active] : null;
  const currentSrc = current ? mediaUrl(current.imageKey) : null;

  return (
    <>
      <div className="mt-12 columns-1 gap-4 sm:columns-2 lg:columns-3">
        {items.map((item, index) => {
          const src = mediaUrl(item.imageKey);
          if (!src) return null;
          return (
            <button
              key={item.id}
              type="button"
              className="mb-4 block w-full break-inside-avoid overflow-hidden border border-line text-left transition hover:border-accent"
              onClick={() => setActive(index)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={item.alt ?? labels.photoAlt}
                className="w-full object-cover"
                loading="lazy"
              />
            </button>
          );
        })}
      </div>

      {current && currentSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/90 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={current.alt ?? labels.enlarged}
          onClick={close}
        >
          <button
            type="button"
            className="absolute right-4 top-4 text-sm uppercase tracking-widest text-cream/80 hover:text-accent-bright"
            onClick={close}
          >
            {labels.close}
          </button>
          {items.length > 1 && (
            <>
              <button
                type="button"
                className="absolute left-3 top-1/2 -translate-y-1/2 px-3 py-2 text-cream/80 hover:text-accent-bright md:left-6"
                onClick={(e) => {
                  e.stopPropagation();
                  prev();
                }}
                aria-label={labels.previous}
              >
                ←
              </button>
              <button
                type="button"
                className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-2 text-cream/80 hover:text-accent-bright md:right-6"
                onClick={(e) => {
                  e.stopPropagation();
                  next();
                }}
                aria-label={labels.next}
              >
                →
              </button>
            </>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={currentSrc}
            alt={current.alt ?? labels.photoAlt}
            className="max-h-[90vh] max-w-full object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
