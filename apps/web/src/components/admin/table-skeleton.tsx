import { cn } from "@/lib/utils";

/** Placeholder rows while an admin table loads (avoids a blank flash). */
export function TableSkeleton({
  rows = 5,
  cols = 4,
  className,
}: {
  rows?: number;
  cols?: number;
  className?: string;
}) {
  return (
    <div
      className={cn("overflow-hidden rounded-md border border-line", className)}
      role="status"
      aria-busy="true"
      aria-label="A carregar"
    >
      <div className="border-b border-line bg-panel-2 px-4 py-3">
        <div className="h-3 w-40 animate-pulse rounded bg-line-strong/60" />
      </div>
      <ul className="divide-y divide-line">
        {Array.from({ length: rows }, (_, r) => (
          <li key={r} className="grid gap-3 px-4 py-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {Array.from({ length: cols }, (_, c) => (
              <div
                key={c}
                className="h-3 animate-pulse rounded bg-line/80"
                style={{ width: `${60 + ((r + c) % 4) * 10}%` }}
              />
            ))}
          </li>
        ))}
      </ul>
      <span className="sr-only">A carregar…</span>
    </div>
  );
}
