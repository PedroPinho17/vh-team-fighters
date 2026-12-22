"use client";

import { CalendarPlus } from "lucide-react";
import { buildAssociationEventIcs } from "@/lib/association-public";
import { useBrand } from "@/components/brand-provider";

type Props = {
  label: string;
  id: string;
  title: string;
  description?: string | null;
  location?: string | null;
  eventDate: string;
  eventTimeLabel?: string | null;
};

function downloadIcs(filename: string, contents: string) {
  const blob = new Blob([contents], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function AssociationAddToCalendarButton({
  label,
  id,
  title,
  description,
  location,
  eventDate,
  eventTimeLabel,
}: Props) {
  const brand = useBrand();
  return (
    <button
      type="button"
      data-testid="association-add-to-calendar"
      className="inline-flex min-h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-md border border-[#2A303C] px-5 text-sm font-semibold text-cream transition hover:border-accent"
      onClick={() => {
        const ics = buildAssociationEventIcs({
          clubName: brand.clubName,
          id,
          title,
          description,
          location,
          eventDate,
          eventTimeLabel,
        });
        const safe = title
          .toLowerCase()
          .replace(/[^a-z0-9]+/gi, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 48);
        downloadIcs(`${safe || "evento"}.ics`, ics);
      }}
    >
      <CalendarPlus className="h-4 w-4" aria-hidden />
      {label}
    </button>
  );
}
