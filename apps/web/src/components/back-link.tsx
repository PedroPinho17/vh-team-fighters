import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { SEE_MORE_CLASS } from "@/components/see-more-link";
import { cn } from "@/lib/utils";

type Props = {
  href: string;
  /** Translated label, e.g. «Eventos» or «Todos os álbuns». */
  label: string;
  className?: string;
  testId?: string;
};

/**
 * The public site's «back» button (album, event and news pages): the same outlined look as
 * «Ver mais», with a red arrow on the left. 44px tall; the focus outline is the global one.
 */
export function BackLink({ href, label, className, testId }: Props) {
  return (
    <Link href={href} className={cn(SEE_MORE_CLASS, className)} data-testid={testId}>
      <ArrowLeft className="h-4 w-4 shrink-0 text-accent-bright" aria-hidden />
      {label}
    </Link>
  );
}
