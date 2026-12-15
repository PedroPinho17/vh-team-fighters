/**
 * Placeholder for the home sections below the hero while their data streams in.
 * Same frame as the first sections (full-width band, 1200px column, py-16 / md:py-24), so the
 * real content replaces it without moving what is already on screen. Screen readers hear one
 * short status; the grey blocks are hidden from them (no fake text).
 */
export function HomeSectionsSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" data-testid="home-sections-skeleton">
      <span role="status" className="sr-only">
        {label}
      </span>
      <div aria-hidden className="border-b border-line bg-ink">
        <div className="mx-auto max-w-[1200px] px-6 py-16 md:py-24">
          <div className="h-10 w-56 max-w-full animate-pulse rounded-md bg-panel motion-reduce:animate-none md:h-12 md:w-72" />
          <div className="mt-4 h-4 w-full max-w-xl animate-pulse rounded bg-panel motion-reduce:animate-none" />
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((key) => (
              <div
                key={key}
                className="h-40 animate-pulse rounded-xl border border-line bg-panel motion-reduce:animate-none"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
