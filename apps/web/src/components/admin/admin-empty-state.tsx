import Link from "next/link";
import { Button } from "@/components/ui/button";

type AdminEmptyStateProps = {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionHref?: string;
};

/** Empty list with one clear next action. */
export function AdminEmptyState({
  title,
  description,
  actionLabel,
  onAction,
  actionHref,
}: AdminEmptyStateProps) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-md border border-dashed border-line bg-ink/30 px-5 py-10">
      <p className="font-display text-2xl tracking-wide text-cream">{title}</p>
      {description ? <p className="max-w-lg text-sm text-muted">{description}</p> : null}
      {actionLabel && actionHref ? (
        <Link
          href={actionHref}
          className="inline-flex h-9 items-center rounded-md bg-accent px-3 text-sm font-semibold text-white hover:bg-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {actionLabel}
        </Link>
      ) : null}
      {actionLabel && onAction && !actionHref ? (
        <Button type="button" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}
