"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FaqItem } from "@/lib/site-content";

type Props = {
  items: FaqItem[];
  /** Light (cream) or dark (ink) surface. */
  tone?: "light" | "dark";
};

/** `tone` is kept for callers; the site now has a single dark surface system. */
export function FaqAccordion({ items }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (!items.length) return null;

  return (
    <div className="space-y-2">
      {items.map((item) => {
        const open = openId === item.id;
        const panelId = `faq-${item.id}`;
        return (
          <div key={item.id} className="rounded-md border border-line bg-panel">
            <button
              type="button"
              className="flex min-h-14 w-full items-center justify-between gap-4 rounded-md px-5 py-3 text-left text-sm font-semibold text-cream transition-colors hover:bg-white/5"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => setOpenId(open ? null : item.id)}
            >
              <span>{item.question}</span>
              <ChevronDown
                aria-hidden
                className={cn("h-4 w-4 shrink-0 text-muted transition-transform", open && "rotate-180")}
              />
            </button>
            {open && (
              <div
                id={panelId}
                className="border-t border-line px-5 py-4 text-sm leading-relaxed text-cream/85"
              >
                {item.answer}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
