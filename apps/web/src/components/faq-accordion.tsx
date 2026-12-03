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

export function FaqAccordion({ items, tone = "dark" }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (!items.length) return null;

  const isDark = tone === "dark";

  return (
    <div className="space-y-2">
      {items.map((item) => {
        const open = openId === item.id;
        return (
          <div
            key={item.id}
            className={cn(
              "border",
              isDark ? "border-white/10 bg-ink/40" : "border-ink/10 bg-white",
            )}
          >
            <button
              type="button"
              className={cn(
                "flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold transition",
                isDark ? "text-cream hover:bg-white/5" : "text-ink hover:bg-ink/5",
              )}
              aria-expanded={open}
              onClick={() => setOpenId(open ? null : item.id)}
            >
              <span>{item.question}</span>
              <ChevronDown
                className={cn(
                  "h-4 w-4 shrink-0 transition",
                  open && "rotate-180",
                  isDark ? "text-cream/50" : "text-ink/40",
                )}
              />
            </button>
            {open && (
              <div
                className={cn(
                  "border-t px-5 py-4 text-sm leading-relaxed",
                  isDark
                    ? "border-white/10 text-cream/70"
                    : "border-ink/10 text-ink/70",
                )}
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
