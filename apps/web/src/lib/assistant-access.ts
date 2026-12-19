/** «Acessos do assistente»: shapes returned by GET /api/admin/assistant/access and draft helpers. */

import { adminFetch } from "@/lib/admin-api";

export const ASSISTANT_ACCESS_ENDPOINT = "/api/admin/assistant/access";

export type AccessColumn = {
  name: string;
  description: string;
  /** Personal or confidential data: off by default, needs an explicit confirmation. */
  sensitive: boolean;
  enabled: boolean;
};

export type AccessView = {
  name: string;
  description: string;
  enabled: boolean;
  columns: AccessColumn[];
  modules: string[];
  activeNow: boolean;
};

export type AccessScopeKey = "public" | "SUPER_ADMIN" | "ADMIN" | "PRESIDENT" | "EDITOR" | "NONE";

export type AccessScope = {
  key: AccessScopeKey;
  hasAccess: boolean;
  dbRole: string | null;
  schema: string | null;
  views: AccessView[];
};

export type AssistantAccessMap = {
  editable: boolean;
  scopes: AccessScope[];
  alwaysBlocked: string[];
  limits: { defaultRows: number; maxRows: number; timeoutSeconds: number };
};

export type DraftView = { name: string; enabled: boolean; columns: string[] };

export function draftFromScope(scope: AccessScope): DraftView[] {
  return scope.views.map((v) => ({
    name: v.name,
    enabled: v.enabled,
    columns: v.columns.filter((c) => c.enabled).map((c) => c.name),
  }));
}

function key(view: string, column: string) {
  return `${view}.${column}`;
}

/** Sensitive columns switched on in the draft (on an enabled view) that are off today. */
export function newlySensitive(scope: AccessScope, draft: DraftView[]): string[] {
  const before = new Set<string>();
  for (const view of scope.views) {
    if (!view.enabled) continue;
    for (const c of view.columns) if (c.sensitive && c.enabled) before.add(key(view.name, c.name));
  }
  const out: string[] = [];
  for (const d of draft) {
    if (!d.enabled) continue;
    const view = scope.views.find((v) => v.name === d.name);
    for (const name of d.columns) {
      const column = view?.columns.find((c) => c.name === name);
      if (column?.sensitive && !before.has(key(d.name, name))) out.push(key(d.name, name));
    }
  }
  return out;
}

/** True when the draft differs from what is saved. */
export function draftChanged(scope: AccessScope, draft: DraftView[]): boolean {
  const saved = draftFromScope(scope);
  if (saved.length !== draft.length) return true;
  return saved.some((s, i) => {
    const d = draft[i]!;
    if (d.name !== s.name || d.enabled !== s.enabled) return true;
    const a = [...s.columns].sort().join("|");
    const b = [...d.columns].sort().join("|");
    return a !== b;
  });
}

export function setViewEnabled(draft: DraftView[], view: string, enabled: boolean): DraftView[] {
  return draft.map((d) => (d.name === view ? { ...d, enabled } : d));
}

export function setColumn(draft: DraftView[], view: string, column: string, on: boolean): DraftView[] {
  return draft.map((d) => {
    if (d.name !== view) return d;
    const has = d.columns.includes(column);
    if (on === has) return d;
    return { ...d, columns: on ? [...d.columns, column] : d.columns.filter((c) => c !== column) };
  });
}

/**
 * «Selecionar todas» switches on every column that is not sensitive (sensitive ones are
 * always switched on one by one, with a confirmation) and keeps sensitive ones already on.
 * «Nenhuma» clears every column.
 */
export function setAllColumns(draft: DraftView[], view: AccessView, on: boolean): DraftView[] {
  return draft.map((d) => {
    if (d.name !== view.name) return d;
    if (!on) return { ...d, columns: [] };
    const keep = d.columns.filter((c) => view.columns.find((x) => x.name === c)?.sensitive);
    return { ...d, columns: [...view.columns.filter((c) => !c.sensitive).map((c) => c.name), ...keep] };
  });
}

export function regularColumnsState(view: AccessView, draft: DraftView | undefined) {
  const regular = view.columns.filter((c) => !c.sensitive);
  const on = new Set(draft?.columns ?? []);
  return {
    allSelected: regular.length > 0 && regular.every((c) => on.has(c.name)),
    noneSelected: (draft?.columns.length ?? 0) === 0,
  };
}

/** «Todas», «Ativas», «Desativadas», «Com dados sensíveis» on «O que pode ler». */
export type AccessViewFilter = "all" | "on" | "off" | "sensitive";

export const ACCESS_VIEW_FILTERS: readonly AccessViewFilter[] = ["all", "on", "off", "sensitive"];

/** Lower case, no accents, single spaces: «Inscrições» matches «inscricoes». */
export function normalizeAccessSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function hasSensitiveColumns(view: AccessView): boolean {
  return view.columns.some((c) => c.sensitive);
}

/** Does the view pass the quick filter, judged on the draft (what is on screen, saved or not)? */
export function matchesAccessFilter(view: AccessView, draft: DraftView | undefined, filter: AccessViewFilter): boolean {
  const on = draft?.enabled ?? false;
  if (filter === "on") return on;
  if (filter === "off") return !on;
  if (filter === "sensitive") return hasSensitiveColumns(view);
  return true;
}

/** Search over the friendly title, the technical name and every column (name and meaning). */
export function matchesAccessSearch(view: AccessView, query: string): boolean {
  const q = normalizeAccessSearch(query);
  if (!q) return true;
  const haystack = [view.description, view.name, ...view.columns.flatMap((c) => [c.name, c.description])];
  return haystack.some((text) => normalizeAccessSearch(text).includes(q));
}

export function filterAccessViews(
  views: readonly AccessView[],
  draft: readonly DraftView[],
  query: string,
  filter: AccessViewFilter,
): AccessView[] {
  const byName = new Map(draft.map((d) => [d.name, d]));
  return views.filter((v) => matchesAccessFilter(v, byName.get(v.name), filter) && matchesAccessSearch(v, query));
}

/** How many views each quick filter would show (search applied, so the counts match the list). */
export function accessFilterCounts(
  views: readonly AccessView[],
  draft: readonly DraftView[],
  query: string,
): Record<AccessViewFilter, number> {
  const counts = { all: 0, on: 0, off: 0, sensitive: 0 } satisfies Record<AccessViewFilter, number>;
  for (const filter of ACCESS_VIEW_FILTERS) counts[filter] = filterAccessViews(views, draft, query, filter).length;
  return counts;
}

export type AccessSummary = { viewsOn: number; views: number; columnsOn: number };

/** «X de Y tabelas ativas · Z colunas ativas»: only columns of views that are on count. */
export function accessSummary(views: readonly AccessView[], draft: readonly DraftView[]): AccessSummary {
  const byName = new Map(draft.map((d) => [d.name, d]));
  let viewsOn = 0;
  let columnsOn = 0;
  for (const view of views) {
    const d = byName.get(view.name);
    if (!d?.enabled) continue;
    viewsOn += 1;
    columnsOn += d.columns.length;
  }
  return { viewsOn, views: views.length, columnsOn };
}

/** Columns on in the draft, out of all, and whether a personal data column is among them. */
export function viewColumnsBadge(view: AccessView, draft: DraftView | undefined) {
  const on = new Set(draft?.columns ?? []);
  return {
    on: view.columns.filter((c) => on.has(c.name)).length,
    total: view.columns.length,
    sensitiveOn: view.columns.some((c) => c.sensitive && on.has(c.name)),
  };
}

export type ChatView = { name: string; description: string };

/**
 * Tables the caller's own assistant can read right now, for «Tabelas» in the chat. Same rule as
 * the API: switched on, offered now (role and modules), at least one column on, and a personal
 * data view (the only ones with sensitive columns) only with one of its sensitive columns on.
 * The API checks again: this list only decides what can be chosen, never what is allowed.
 */
export function chatSelectableViews(map: AssistantAccessMap | null | undefined, role: string | null | undefined): ChatView[] {
  const scope = map?.scopes.find((s) => s.key === role);
  if (!scope?.hasAccess) return [];
  return scope.views
    .filter((view) => {
      if (!view.enabled || !view.activeNow) return false;
      const on = view.columns.filter((c) => c.enabled);
      if (!on.length) return false;
      return !hasSensitiveColumns(view) || on.some((c) => c.sensitive);
    })
    .map((view) => ({ name: view.name, description: view.description.replace(/\.$/, "") }));
}

/**
 * The caller's own tables for the chat. Any failure (no permission, offline, old API) is an
 * empty list: the chooser stays hidden and the chat works as before, over every allowed view.
 */
export async function fetchChatViews(role: string | null | undefined): Promise<ChatView[]> {
  try {
    return chatSelectableViews(await adminFetch<AssistantAccessMap>(ASSISTANT_ACCESS_ENDPOINT), role);
  } catch {
    return [];
  }
}

/** Chat views matching the quick search (title or technical name). */
export function searchChatViews(views: readonly ChatView[], query: string): ChatView[] {
  const q = normalizeAccessSearch(query);
  if (!q) return [...views];
  return views.filter((v) => normalizeAccessSearch(`${v.description} ${v.name}`).includes(q));
}
