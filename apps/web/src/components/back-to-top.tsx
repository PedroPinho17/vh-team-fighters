"use client";

import { ChevronUp } from "lucide-react";

type Props = {
  label: string;
};

/** Smooth-scroll to top and move focus to `#conteudo`. */
export function BackToTop({ label }: Props) {
  return (
    <button
      type="button"
      className="inline-flex min-h-11 items-center gap-1 text-xs text-muted transition hover:text-cream"
      data-testid="footer-back-to-top"
      onClick={() => {
        window.scrollTo({ top: 0, behavior: "smooth" });
        const main = document.getElementById("conteudo");
        if (main) {
          main.focus({ preventScroll: true });
        }
      }}
    >
      {label}
      <ChevronUp className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}
