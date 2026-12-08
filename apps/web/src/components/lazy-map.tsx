"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  embedUrl: string;
  title: string;
  fallbackHref: string;
  fallbackLabel: string;
  privacyHint: string;
  loadLabel: string;
};

/**
 * Defers the Google Maps iframe until near the viewport and after an explicit
 * click, with a static Maps link for privacy-conscious visitors.
 */
export function LazyMap({
  embedUrl,
  title,
  fallbackHref,
  fallbackLabel,
  privacyHint,
  loadLabel,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const showIframe = inView && accepted;

  return (
    <div ref={ref} className="overflow-hidden border border-line bg-ink">
      {showIframe ? (
        <iframe
          title={title}
          src={embedUrl}
          className="h-64 w-full md:h-72"
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <div className="flex min-h-64 flex-col items-center justify-center gap-4 bg-panel-2 px-5 py-6 text-center md:min-h-72">
          <p className="max-w-sm text-sm text-muted">{privacyHint}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setAccepted(true)}
              className="inline-flex h-11 items-center rounded-md bg-accent px-4 text-sm font-semibold text-white transition hover:bg-accent-strong"
            >
              {loadLabel}
            </button>
            <a
              href={fallbackHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center rounded-md border border-cream/30 px-4 text-sm font-semibold text-cream transition hover:border-accent"
            >
              {fallbackLabel}
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
