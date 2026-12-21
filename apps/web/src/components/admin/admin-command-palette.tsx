"use client";

import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Search } from "lucide-react";
import { useDialogFocus } from "@/hooks/use-dialog-focus";
import { cn } from "@/lib/utils";
import { ADMIN_NAV_ICONS, type SidebarGroup } from "@/components/admin/admin-sidebar";
import { adminNavTitle } from "@/lib/admin-nav";

export type PaletteItem = { href: string; label: string; group: string; icon: keyof typeof ADMIN_NAV_ICONS };

/** Lowercase, no accents: «graduacoes» finds «Graduações». */
function fold(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Every visible backoffice page (the same list the sidebar shows), plus the profile. */
export function paletteItems(groups: readonly SidebarGroup[], profileHref: string): PaletteItem[] {
  const items: PaletteItem[] = groups.flatMap((g) =>
    g.items.map((s) => ({ href: s.href, label: adminNavTitle(s), group: g.label, icon: s.icon })),
  );
  items.push({ href: profileHref, label: "Perfil", group: "Conta", icon: "users" });
  return items;
}

/** Matches every word of the query against the label (or the group). */
export function filterPaletteItems(items: readonly PaletteItem[], query: string): PaletteItem[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [...items];
  return items.filter((item) => {
    const haystack = fold(`${item.label} ${item.group}`);
    return words.every((w) => haystack.includes(w));
  });
}

type Props = {
  items: readonly PaletteItem[];
  onClose: () => void;
  onNavigate: (href: string) => void;
};

/** Ctrl K: search the backoffice pages; ↑ ↓ choose, Enter opens, Esc closes. */
export function AdminCommandPalette({ items, onClose, onNavigate }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const results = useMemo(() => filterPaletteItems(items, query), [items, query]);
  const onCloseRef = useDialogFocus(dialogRef, onClose, {
    initialFocus: (root) => root.querySelector<HTMLElement>("input"),
  });
  const current = results[Math.min(active, results.length - 1)];

  function go(item: PaletteItem | undefined) {
    if (!item) return;
    onCloseRef.current();
    onNavigate(item.href);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(current);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]" role="presentation">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Fechar procura"
        className="absolute inset-0 bg-black/60"
        onClick={() => onCloseRef.current()}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Procurar página do backoffice"
        className="relative w-full max-w-lg overflow-hidden rounded-xl border border-line-strong bg-panel shadow-2xl shadow-black/60"
      >
        <div className="flex items-center gap-2 border-b border-line px-4">
          <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden />
          <input
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={current ? `${listId}-${current.href}` : undefined}
            aria-autocomplete="list"
            aria-label="Procurar página"
            placeholder="Procurar página…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            className="h-12 min-w-0 flex-1 bg-transparent text-base text-cream outline-none placeholder:text-muted sm:text-sm"
          />
          <kbd className="rounded border border-line-strong px-1.5 py-0.5 text-[11px] text-muted">Esc</kbd>
        </div>
        <ul id={listId} role="listbox" aria-label="Páginas" className="max-h-[50vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-muted">Nenhuma página encontrada.</li>
          ) : (
            results.map((item) => {
              const Icon = ADMIN_NAV_ICONS[item.icon];
              const selected = item === current;
              return (
                <li
                  key={item.href}
                  id={`${listId}-${item.href}`}
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActive(results.indexOf(item))}
                  onClick={() => go(item)}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 text-sm",
                    selected ? "bg-accent-soft text-cream" : "text-cream/80",
                  )}
                >
                  <Icon className={cn("h-4 w-4 shrink-0", selected ? "text-accent-bright" : "text-muted")} aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  <span className="text-xs text-muted">{item.group}</span>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
