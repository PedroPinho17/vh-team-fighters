"use client";

type Props = {
  label: string;
};

/** Reloads the current document (offline fallback CTA). */
export function OfflineRetryButton({ label }: Props) {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="mt-8 inline-flex h-12 min-w-[11rem] items-center justify-center rounded-md bg-accent px-6 font-semibold text-white transition hover:bg-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
    >
      {label}
    </button>
  );
}
