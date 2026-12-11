/** «Acessos do assistente»: shapes returned by GET /api/admin/assistant/access and draft helpers. */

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
