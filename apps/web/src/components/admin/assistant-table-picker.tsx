"use client";

import { useId, useMemo, useState } from "react";
import { ChevronDown, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { searchChatViews, type ChatView } from "@/lib/assistant-access";
import { BACKOFFICE_COPY } from "@/lib/i18n/backoffice";
import { localize } from "@/lib/i18n/pack";
import { cn } from "@/lib/utils";

const COPY = localize(BACKOFFICE_COPY.assistantTables, "pt");

/** Above this many tables the panel gets a quick search box. */
export const TABLE_PICKER_SEARCH_FROM = 8;

export function tablePickerLabel(selected: number): string {
  if (selected <= 0) return COPY.triggerAll;
  if (selected === 1) return COPY.triggerOne;
  return COPY.triggerMany.replace("{n}", String(selected));
}

type Props = {
  views: readonly ChatView[];
  selected: readonly string[];
  onChange: (names: string[]) => void;
};

/**
 * «Tabelas» above the question box: focuses the next questions on some of the tables the
 * profile may read. Collapsed by default; with nothing chosen every allowed table is used.
 * It only narrows: the API ignores any name outside what the profile may read.
 */
export function AssistantTablePicker({ views, selected, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const panelId = useId();
  const searchId = useId();
  const chosen = useMemo(() => new Set(selected), [selected]);
  const shown = useMemo(() => searchChatViews(views, query), [views, query]);

  if (!views.length) return null;

  function toggle(name: string, on: boolean) {
    // Keeps the list in catalogue order, whatever order the boxes were ticked in.
    onChange(views.map((v) => v.name).filter((n) => (n === name ? on : chosen.has(n))));
  }

  return (
    <div className="mb-2" data-testid="assistant-table-picker">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
          className={cn(
            "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:pointer-fine:min-h-8",
            selected.length
              ? "border-accent/60 bg-accent/10 text-cream"
              : "border-line-strong text-cream/80 hover:border-accent/50 hover:text-cream",
          )}
        >
          <Table2 className="size-3.5 shrink-0" aria-hidden="true" />
          {tablePickerLabel(selected.length)}
          <ChevronDown
            className={cn("size-3.5 shrink-0 transition-transform motion-reduce:transition-none", open && "rotate-180")}
            aria-hidden="true"
          />
        </button>
        {selected.length ? (
          <span className="text-[11px] text-cream/75" data-testid="assistant-tables-active">
            {COPY.activeNote}
          </span>
        ) : null}
      </div>

      <div
        id={panelId}
        hidden={!open}
        role="region"
        aria-label={COPY.panelTitle}
        className="mt-2 space-y-3 rounded-lg border border-line bg-ink/40 p-3"
      >
        <p className="text-xs text-muted">{COPY.help}</p>
        {views.length > TABLE_PICKER_SEARCH_FROM ? (
          <div className="space-y-1.5">
            <FieldLabel htmlFor={searchId} className="text-xs">
              {COPY.searchLabel}
            </FieldLabel>
            <Input
              id={searchId}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoComplete="off"
              className="h-11 text-base sm:text-sm"
            />
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!shown.length || shown.every((v) => chosen.has(v.name))}
            onClick={() => onChange(views.map((v) => v.name).filter((n) => chosen.has(n) || shown.some((v) => v.name === n)))}
          >
            {COPY.selectAll}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={!selected.length} onClick={() => onChange([])}>
            {COPY.clear}
          </Button>
        </div>
        {shown.length ? (
          <fieldset>
            <legend className="sr-only">{COPY.listLabel}</legend>
            <ul className="grid max-h-56 gap-1 overflow-y-auto pr-1 sm:grid-cols-2">
              {shown.map((view) => (
                <li key={view.name}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 py-1 transition hover:bg-white/5 focus-within:ring-2 focus-within:ring-accent sm:pointer-fine:min-h-9">
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-accent focus-visible:outline-none"
                      checked={chosen.has(view.name)}
                      onChange={(e) => toggle(view.name, e.target.checked)}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-cream">{view.description}</span>
                      <span className="block truncate font-mono text-[11px] text-muted">{view.name}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        ) : (
          <p className="text-xs text-muted">{COPY.noMatch}</p>
        )}
      </div>
    </div>
  );
}
