"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Calendar as CalendarIcon, ChevronDown } from "lucide-react";
import { FieldLabel } from "@/components/ui/field";
import { currentLisbonMonth } from "@/lib/billing";
import {
  formatMonthPeriodLabel,
  monthOptions,
  periodQuickKind,
  periodQuickValue,
  splitMonthPeriod,
  type MonthPeriodValue,
  type PeriodQuickRange,
  yearOptions,
} from "@/lib/month-period";
import { cn } from "@/lib/utils";

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 sm:pointer-fine:h-9";

const QUICK: Array<{ id: PeriodQuickRange; label: string }> = [
  { id: "month", label: "Mês atual" },
  { id: "year", label: "Ano atual" },
  { id: "all", label: "Todos" },
];

export type MonthFieldProps = {
  id?: string;
  label?: string;
  value: MonthPeriodValue;
  onChange: (next: MonthPeriodValue) => void;
  /** When false, hide «Ano atual» / «Todos» (athletes only need a month). */
  allowYearAndAll?: boolean;
  className?: string;
};

/**
 * Admin period control: shows pt-PT («dezembro de 2026»), stores YYYY-MM / YYYY / "".
 * Quick ranges sit in a segmented control of the same control height.
 */
export function MonthField({
  id,
  label = "Período",
  value,
  onChange,
  allowYearAndAll = true,
  className,
}: MonthFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const panelId = `${fieldId}-panel`;
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const lisbon = currentLisbonMonth();
  const split = splitMonthPeriod(value) ?? splitMonthPeriod(lisbon)!;
  const [draftYear, setDraftYear] = useState(split.year);
  const activeQuick = periodQuickKind(value);
  const quickOptions = allowYearAndAll ? QUICK : QUICK.filter((q) => q.id === "month");

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      const s = splitMonthPeriod(value) ?? splitMonthPeriod(lisbon)!;
      setDraftYear(s.year);
    }
  }, [open, value, lisbon]);

  function pickMonth(month: string) {
    onChange(`${draftYear}-${month}`);
    setOpen(false);
  }

  function pickQuick(kind: PeriodQuickRange) {
    onChange(periodQuickValue(kind));
    setOpen(false);
  }

  return (
    <div ref={rootRef} className={cn("@container relative space-y-1", className)}>
      <FieldLabel htmlFor={fieldId} className="text-cream/70">
        {label}
      </FieldLabel>
      {/* Side by side only when the field itself is wide enough (container query), never by
          viewport: in a narrow filter column the shortcuts go below instead of overlapping. */}
      <div className="flex flex-col gap-2 @[26rem]:flex-row @[26rem]:items-center">
        <button
          type="button"
          id={fieldId}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            SELECT_CLASS,
            "inline-flex min-w-0 items-center justify-between gap-2 text-left @[26rem]:flex-1",
            open && "border-accent ring-2 ring-accent/60",
          )}
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <CalendarIcon className="h-4 w-4 shrink-0 text-muted" aria-hidden />
            <span className="truncate">{formatMonthPeriodLabel(value)}</span>
          </span>
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted transition-transform", open && "rotate-180")} aria-hidden />
        </button>
        <div
          role="group"
          aria-label="Atalhos de período"
          className="flex h-11 shrink-0 rounded-md border border-line-strong sm:pointer-fine:h-9"
        >
          {quickOptions.map((q) => (
            <button
              key={q.id}
              type="button"
              aria-pressed={activeQuick === q.id}
              onClick={() => pickQuick(q.id)}
              className={cn(
                "flex-1 whitespace-nowrap px-2.5 text-xs font-semibold transition-colors @[26rem]:flex-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
                activeQuick === q.id ? "bg-accent text-white" : "bg-field text-cream/80 hover:bg-white/5",
              )}
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Escolher mês"
          className="absolute left-0 right-0 z-30 mt-1 rounded-md border border-line-strong bg-panel p-3 shadow-xl shadow-black/40 sm:right-auto sm:min-w-[20rem]"
        >
          <div className="mb-3">
            <FieldLabel htmlFor={`${fieldId}-year`} className="text-cream/70">
              Ano
            </FieldLabel>
            <select
              id={`${fieldId}-year`}
              className={cn(SELECT_CLASS, "mt-1")}
              value={draftYear}
              onChange={(e) => setDraftYear(Number(e.target.value))}
            >
              {yearOptions(draftYear).map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <div role="listbox" aria-label="Mês" className="grid grid-cols-3 gap-1.5">
            {monthOptions().map((m) => {
              const selected = value === `${draftYear}-${m.value}`;
              return (
                <button
                  key={m.value}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => pickMonth(m.value)}
                  className={cn(
                    "h-11 rounded-md border px-2 text-xs font-semibold capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:pointer-fine:h-9",
                    selected
                      ? "border-accent bg-accent/20 text-cream"
                      : "border-line bg-ink/40 text-cream/90 hover:bg-white/5",
                  )}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
          {allowYearAndAll && (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
              <button
                type="button"
                className="h-11 rounded-md border border-line-strong px-3 text-xs font-semibold text-cream hover:bg-white/5 sm:pointer-fine:h-9"
                onClick={() => {
                  onChange(String(draftYear));
                  setOpen(false);
                }}
              >
                Todo o ano {draftYear}
              </button>
              <button
                type="button"
                className="h-11 rounded-md border border-line-strong px-3 text-xs font-semibold text-cream hover:bg-white/5 sm:pointer-fine:h-9"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
              >
                Limpar (todos)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
