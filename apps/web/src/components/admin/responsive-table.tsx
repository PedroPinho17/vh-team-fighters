"use client";

import {
  useId,
  type FocusEvent,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Where a column shows up in the mobile card (under the breakpoint). */
export type CardSlot = "title" | "badge" | "field" | "hidden";

export type ResponsiveColumn<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /**
   * Card slot: "title" (card heading, left), "badge" (status, top right), "field"
   * (label + value, the default) or "hidden" (only in the full table).
   */
  card?: CardSlot;
  /** Card label when the header is not plain text. */
  cardLabel?: string;
  /** Extra classes for the table cell (td). */
  className?: string;
  /** Extra classes for the table header (th). */
  headerClassName?: string;
  /** Allow sorting by this column (needs `sort` and `onSortChange` on the table). */
  sortable?: boolean;
};

export type TableSort = { key: string; direction: "asc" | "desc" };

export type ResponsiveTableProps<T> = {
  rows: readonly T[];
  rowKey: (row: T) => string;
  columns: ReadonlyArray<ResponsiveColumn<T>>;
  /** Accessible name of the table and of the card list. */
  label: string;
  /** Row actions: last table column (right aligned) and full-width buttons in the card. */
  actions?: (row: T) => ReactNode;
  actionsHeader?: string;
  /** Width below which the full table scrolls sideways inside its box (fallback only). */
  minTableWidth?: number;
  /**
   * Cards below this breakpoint, table from it up. Default md (768px). Wide tables
   * (many columns plus a sticky actions column) use xl: with the 256px sidebar, a
   * 1024px laptop leaves too little room and the actions would hide the middle columns.
   */
  breakpoint?: "md" | "lg" | "xl";
  /** Keep the first column visible while the table scrolls sideways. */
  stickyFirstColumn?: boolean;
  /**
   * Keep the actions column pinned on the right while the table scrolls sideways
   * (tablets, landscape phones). Default: on when minTableWidth is set.
   */
  stickyActions?: boolean;
  /** Shown instead of the table and cards when there are no rows. */
  empty?: ReactNode;
  /** Row selection (master/detail lists): click, Enter or Space selects the row. */
  onSelect?: (row: T) => void;
  isSelected?: (row: T) => boolean;
  /** Card button label for selection (cards have no row click). Default "Ver detalhe". */
  selectLabel?: string;
  sort?: TableSort | null;
  onSortChange?: (sort: TableSort) => void;
  /** Per-row extra props/classes (e.g. highlight after save). */
  rowClassName?: (row: T) => string | undefined;
  rowProps?: (row: T) => HTMLAttributes<HTMLElement> & Record<`data-${string}`, unknown>;
  /** "panel": bordered box (lists). "plain": no outer box (tables inside a panel). */
  variant?: "panel" | "plain";
  className?: string;
};

const BREAKPOINT = {
  md: { table: "hidden md:block", cards: "md:hidden" },
  lg: { table: "hidden lg:block", cards: "lg:hidden" },
  xl: { table: "hidden xl:block", cards: "xl:hidden" },
} as const;

function headerText<T>(col: ResponsiveColumn<T>): string {
  if (col.cardLabel) return col.cardLabel;
  return typeof col.header === "string" ? col.header : col.key;
}

/** Gap kept between a focused control and the pinned actions column. */
const PINNED_FOCUS_GAP = 8;

/**
 * Keyboard focus on a control that sits under the pinned actions column (table scrolled
 * sideways): scroll the box just enough to bring it out from behind the column.
 */
function revealFromPinnedActions(e: FocusEvent<HTMLDivElement>) {
  const target = e.target;
  if (!(target instanceof HTMLElement) || target.closest("[data-actions]")) return;
  const row = target.closest("tr");
  // A selectable row takes focus itself: its outline already spans the whole row.
  const pinned = row && row !== target ? row.querySelector<HTMLElement>("[data-actions]") : null;
  if (!pinned) return;
  const overlap = target.getBoundingClientRect().right - pinned.getBoundingClientRect().left;
  if (overlap > 0) e.currentTarget.scrollLeft += overlap + PINNED_FOCUS_GAP;
}

function nextSort(current: TableSort | null | undefined, key: string): TableSort {
  if (current?.key === key) return { key, direction: current.direction === "asc" ? "desc" : "asc" };
  return { key, direction: "asc" };
}

/**
 * One list, two layouts: a full table from the breakpoint up (horizontal scroll inside
 * its box only as a fallback) and, below it, one card per row with the key fields and
 * the row actions as full-width buttons. Both are in the DOM and CSS picks one, so the
 * server render matches and nothing jumps on hydration.
 */
export function ResponsiveTable<T>({
  rows,
  rowKey,
  columns,
  label,
  actions,
  actionsHeader = "Ações",
  minTableWidth,
  breakpoint = "md",
  stickyFirstColumn = false,
  stickyActions,
  empty,
  onSelect,
  isSelected,
  selectLabel = "Ver detalhe",
  sort,
  onSortChange,
  rowClassName,
  rowProps,
  variant = "panel",
  className,
}: ResponsiveTableProps<T>) {
  const sortSelectId = useId();
  const bp = BREAKPOINT[breakpoint];
  const pinActions = Boolean(actions) && (stickyActions ?? Boolean(minTableWidth));
  const pinnedCell = "sticky right-0 z-10 shadow-[-10px_0_10px_-10px_rgba(0,0,0,0.7)]";

  if (!rows.length && empty) return <>{empty}</>;

  const sortable = onSortChange ? columns.filter((c) => c.sortable) : [];
  const titleCols = columns.filter((c) => c.card === "title");
  const badgeCols = columns.filter((c) => c.card === "badge");
  const fieldCols = columns.filter((c) => (c.card ?? "field") === "field");

  function selectOnKey(e: KeyboardEvent<HTMLElement>, row: T) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect?.(row);
    }
  }

  return (
    <div className={cn("min-w-0", className)}>
      {/* Full table */}
      <div
        data-layout="table"
        onFocus={pinActions ? revealFromPinnedActions : undefined}
        className={cn(
          bp.table,
          "overflow-x-auto text-cream",
          variant === "panel" && "rounded-lg border border-line bg-panel",
        )}
      >
        <table
          aria-label={label}
          className="w-full text-left text-sm"
          style={minTableWidth ? { minWidth: minTableWidth } : undefined}
        >
          <thead
            className={cn(
              "text-xs uppercase tracking-wider text-muted",
              variant === "panel" && "bg-panel-2",
            )}
          >
            <tr>
              {columns.map((col, index) => {
                const active = sort?.key === col.key;
                const canSort = Boolean(col.sortable && onSortChange);
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={
                      canSort ? (active ? (sort?.direction === "asc" ? "ascending" : "descending") : "none") : undefined
                    }
                    className={cn(
                      "px-3 py-2 font-semibold",
                      stickyFirstColumn && index === 0 && "sticky left-0 z-10 bg-panel-2",
                      col.headerClassName,
                    )}
                  >
                    {canSort ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-cream"
                        onClick={() => onSortChange?.(nextSort(sort, col.key))}
                      >
                        {col.header}
                        {active ? (
                          sort?.direction === "asc" ? (
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                          )
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 opacity-60" aria-hidden />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
              {actions && (
                <th
                  scope="col"
                  className={cn("px-3 py-2 text-right font-semibold", pinActions && pinnedCell, pinActions && "bg-panel-2")}
                >
                  {actionsHeader}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const selected = isSelected?.(row) ?? false;
              return (
                <tr
                  key={rowKey(row)}
                  {...rowProps?.(row)}
                  aria-selected={onSelect ? selected : undefined}
                  tabIndex={onSelect ? 0 : undefined}
                  onClick={onSelect ? () => onSelect(row) : undefined}
                  onKeyDown={onSelect ? (e) => selectOnKey(e, row) : undefined}
                  className={cn(
                    "group border-t border-line align-top transition-colors hover:bg-row-hover",
                    onSelect && "cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2",
                    selected && "bg-panel-2",
                    rowClassName?.(row),
                  )}
                >
                  {columns.map((col, index) => (
                    <td
                      key={col.key}
                      className={cn(
                        "px-3 py-3",
                        stickyFirstColumn && index === 0 && "sticky left-0 z-10 bg-panel",
                        col.className,
                      )}
                    >
                      {col.cell(row)}
                    </td>
                  ))}
                  {actions && (
                    <td
                      data-actions
                      className={cn(
                        "px-3 py-3",
                        pinActions && pinnedCell,
                        pinActions && (selected ? "bg-panel-2" : "bg-panel group-hover:bg-row-hover"),
                      )}
                    >
                      <div className="flex flex-nowrap items-center justify-end gap-1">{actions(row)}</div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Cards */}
      <div data-layout="cards" className={cn(bp.cards, "space-y-3")}>
        {sortable.length > 0 && (
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <label htmlFor={sortSelectId} className="mb-1 block text-xs uppercase tracking-wider text-muted">
                Ordenar por
              </label>
              <select
                id={sortSelectId}
                className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream"
                value={sort ? `${sort.key}:${sort.direction}` : ""}
                onChange={(e) => {
                  const [key, direction] = e.target.value.split(":");
                  if (key) onSortChange?.({ key, direction: direction === "desc" ? "desc" : "asc" });
                }}
              >
                {!sort && <option value="">Sem ordem</option>}
                {sortable.flatMap((col) => [
                  <option key={`${col.key}:asc`} value={`${col.key}:asc`}>
                    {headerText(col)} (crescente)
                  </option>,
                  <option key={`${col.key}:desc`} value={`${col.key}:desc`}>
                    {headerText(col)} (decrescente)
                  </option>,
                ])}
              </select>
            </div>
          </div>
        )}
        <ul aria-label={label} className="space-y-3">
          {rows.map((row) => {
            const selected = isSelected?.(row) ?? false;
            return (
              <li
                key={rowKey(row)}
                {...rowProps?.(row)}
                aria-current={selected ? "true" : undefined}
                className={cn(
                  "min-w-0 rounded-lg border border-line p-4 text-sm text-cream transition-colors",
                  variant === "panel" ? "bg-panel" : "bg-ink/40",
                  selected && "border-accent/60 bg-panel-2",
                  rowClassName?.(row),
                )}
              >
                {(titleCols.length > 0 || badgeCols.length > 0) && (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 break-words text-base font-medium">
                      {titleCols.map((col) => (
                        <div key={col.key}>{col.cell(row)}</div>
                      ))}
                    </div>
                    {badgeCols.length > 0 && (
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {badgeCols.map((col) => (
                          <div key={col.key}>{col.cell(row)}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {fieldCols.length > 0 && (
                  <dl className="mt-3 grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-2">
                    {fieldCols.map((col) => (
                      <div key={col.key} className="contents">
                        <dt className="pt-0.5 text-xs uppercase tracking-wider text-muted">{headerText(col)}</dt>
                        <dd className="min-w-0 break-words">{col.cell(row)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {(actions || onSelect) && (
                  <div className="mt-4 flex flex-wrap gap-2 [&>*]:min-w-fit [&>*]:flex-1 [&>*]:basis-[calc(50%-0.25rem)]">
                    {onSelect && (
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => onSelect(row)}
                        className="inline-flex h-11 items-center justify-center rounded-md border border-line-strong px-3 text-sm font-semibold text-cream hover:bg-white/5"
                      >
                        {selectLabel}
                      </button>
                    )}
                    {actions?.(row)}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
