import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The site's «see more» button (e.g. «Ver horário completo»): outlined, cream text, red arrow.
 * One look for every section link that leads to another page.
 */
export const SEE_MORE_CLASS =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-line-strong bg-panel/40 px-5 text-sm font-semibold text-cream transition hover:border-accent";

const ARROW = <ArrowRight className="h-4 w-4 shrink-0 text-accent-bright" aria-hidden />;

type Props = {
  href: string;
  children: ReactNode;
  className?: string;
  /** Opens in a new tab (maps, other sites). */
  external?: boolean;
  testId?: string;
};

export function SeeMoreLink({ href, children, className, external, testId }: Props) {
  if (external) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(SEE_MORE_CLASS, className)}
        data-testid={testId}
      >
        {children}
        {ARROW}
      </a>
    );
  }
  return (
    <Link href={href} className={cn(SEE_MORE_CLASS, className)} data-testid={testId}>
      {children}
      {ARROW}
    </Link>
  );
}

/** Same look, as a plain label inside a card that is already a link. */
export function SeeMoreLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn(SEE_MORE_CLASS, "group-hover:border-accent", className)}>
      {children}
      {ARROW}
    </span>
  );
}
