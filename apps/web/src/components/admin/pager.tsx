"use client";

import { Button } from "@/components/ui/button";
import { pageInfo, pageSummaryText } from "@/lib/billing-ui";

/** "A mostrar X–Y de N" plus Anterior/Seguinte when the list spans more than one page. */
export function Pager({
  page,
  limit,
  total,
  shown,
  busy,
  onPageChange,
}: {
  page: number;
  limit: number;
  total: number;
  shown: number;
  busy?: boolean;
  onPageChange: (page: number) => void;
}) {
  const info = pageInfo(page, limit, total, shown);
  return (
    <nav aria-label="Paginação" className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-cream/45">{pageSummaryText(info, total)}</p>
      {info.needsPager && (
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy || !info.hasPrev}
            onClick={() => onPageChange(page - 1)}
          >
            Anterior
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy || !info.hasNext}
            onClick={() => onPageChange(page + 1)}
          >
            Seguinte
          </Button>
        </div>
      )}
    </nav>
  );
}
