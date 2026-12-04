import Link from "next/link";
import type { ReactNode } from "react";
import { opensInNewTab } from "@/lib/nav-api";

type Props = {
  href: string;
  openInNewTab?: boolean;
  className?: string;
  onClick?: () => void;
  "aria-current"?: "page";
  children: ReactNode;
};

/**
 * Menu link. Site paths use next/link; external URLs and items flagged "open in a new
 * tab" become a plain anchor with target=_blank and rel=noopener noreferrer.
 */
export function NavAnchor({ href, openInNewTab = false, children, ...rest }: Props) {
  if (opensInNewTab({ href, openInNewTab })) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" {...rest}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} {...rest}>
      {children}
    </Link>
  );
}
