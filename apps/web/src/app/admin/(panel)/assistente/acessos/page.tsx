"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, Lock } from "lucide-react";
import { can } from "@vh/shared";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { SelectAllNone } from "@/components/admin/select-all-none";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { adminFetch, ApiError } from "@/lib/admin-api";
import { authClient } from "@/lib/auth-client";
import { BACKOFFICE_COPY } from "@/lib/i18n/backoffice";
import { localize } from "@/lib/i18n/pack";
import { normalizeRole } from "@/lib/roles";
import { cn } from "@/lib/utils";
import {
  ACCESS_VIEW_FILTERS,
  ASSISTANT_ACCESS_ENDPOINT,
  accessFilterCounts,
  accessSummary,
  draftChanged,
  draftFromScope,
  filterAccessViews,
  newlySensitive,
  regularColumnsState,
  setAllColumns,
  setColumn,
  setViewEnabled,
  viewColumnsBadge,
  type AccessColumn,
  type AccessScopeKey,
  type AccessView,
  type AccessViewFilter,
  type AssistantAccessMap,
  type DraftView,
} from "@/lib/assistant-access";

const ASSISTANT_ACCESS_COPY = localize(BACKOFFICE_COPY.assistantAccess, "pt");

const SCOPE_LABEL: Record<AccessScopeKey, string> = {
  public: ASSISTANT_ACCESS_COPY.scopePublic,
  SUPER_ADMIN: ASSISTANT_ACCESS_COPY.scopeSuperAdmin,
  ADMIN: ASSISTANT_ACCESS_COPY.scopeAdmin,
  PRESIDENT: ASSISTANT_ACCESS_COPY.scopePresident,
  EDITOR: ASSISTANT_ACCESS_COPY.scopeEditor,
  NONE: ASSISTANT_ACCESS_COPY.scopeNone,
};

const FILTER_LABEL: Record<AccessViewFilter, string> = {
  all: ASSISTANT_ACCESS_COPY.filterAll,
  on: ASSISTANT_ACCESS_COPY.filterOn,
  off: ASSISTANT_ACCESS_COPY.filterOff,
  sensitive: ASSISTANT_ACCESS_COPY.filterSensitive,
};

const SEARCH_ID = "acessos-procurar";

type PendingSensitive = { view: string; column: AccessColumn };

function viewTitle(view: AccessView): string {
  return view.description.replace(/\.$/, "");
}

function ViewCard({
  view,
  draft,
  readOnly,
  showModuleNote,
  expanded,
  onToggleExpanded,
  onToggleView,
  onToggleColumn,
  onAll,
}: {
  view: AccessView;
  draft: DraftView | undefined;
  readOnly: boolean;
  showModuleNote: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
  onToggleView: (on: boolean) => void;
  onToggleColumn: (column: AccessColumn, on: boolean) => void;
  onAll: (on: boolean) => void;
}) {
  const copy = ASSISTANT_ACCESS_COPY;
  const enabled = draft?.enabled ?? false;
  const on = new Set(draft?.columns ?? []);
  const state = regularColumnsState(view, draft);
  const badge = viewColumnsBadge(view, draft);
  const headingId = `acesso-${view.name}`;
  const panelId = `acesso-${view.name}-colunas`;
  const title = viewTitle(view);

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "rounded-md border bg-panel transition-colors",
        enabled ? "border-line-strong" : "border-line",
      )}
      data-testid={`access-view-${view.name}`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 sm:p-4">
        <div className="min-w-0 flex-1 basis-56">
          <h3 id={headingId} className="font-display text-lg text-cream sm:text-xl">
            {title}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono text-muted">{view.name}</span>
            <span className="rounded-full border border-line-strong px-2 py-0.5 tabular-nums text-cream/80">
              {copy.columnsCount.replace("{on}", String(badge.on)).replace("{total}", String(badge.total))}
            </span>
            {badge.sensitiveOn ? (
              <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-medium text-amber-100">
                {copy.sensitiveOnTag}
              </span>
            ) : null}
          </div>
          {showModuleNote && !view.activeNow ? (
            <p className="mt-1 text-xs text-amber-100/80">{copy.moduleOff}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2 text-sm text-cream/85 focus-within:ring-2 focus-within:ring-accent">
            <input
              type="checkbox"
              className="size-4 accent-accent focus-visible:outline-none"
              checked={enabled}
              disabled={readOnly}
              onChange={(e) => onToggleView(e.target.checked)}
            />
            {copy.viewOn}
          </label>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-expanded={expanded}
            aria-controls={panelId}
            aria-label={copy.columnsToggleLabel.replace("{view}", title)}
            onClick={onToggleExpanded}
          >
            {copy.columnsToggle}
            <ChevronDown
              className={cn("ml-1.5 size-4 transition-transform motion-reduce:transition-none", expanded && "rotate-180")}
              aria-hidden="true"
            />
          </Button>
        </div>
      </div>

      <div id={panelId} hidden={!expanded} className="space-y-3 border-t border-line px-3 pb-4 pt-3 sm:px-4">
        {enabled && !readOnly ? (
          <SelectAllNone
            noun={`${copy.columnsNoun} de ${view.name}`}
            allSelected={state.allSelected}
            noneSelected={state.noneSelected}
            onSelectAll={() => onAll(true)}
            onSelectNone={() => onAll(false)}
          />
        ) : null}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-sm">
            <caption className="sr-only">{view.description}</caption>
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-widest text-muted">
                <th scope="col" className="py-2 pr-3 font-semibold">{copy.colField}</th>
                <th scope="col" className="py-2 pr-3 font-semibold">{copy.colMeaning}</th>
                <th scope="col" className="py-2 font-semibold">{copy.colOn}</th>
              </tr>
            </thead>
            <tbody>
              {view.columns.map((column) => {
                const id = `acesso-${view.name}-${column.name}`;
                return (
                  <tr key={column.name} className="border-b border-line/60 last:border-0">
                    <th scope="row" className="py-2 pr-3 font-medium text-cream">
                      <label htmlFor={id}>{column.name}</label>
                      {column.sensitive ? (
                        <span className="ml-2 inline-flex items-center rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-100">
                          {copy.sensitiveTag}
                        </span>
                      ) : null}
                    </th>
                    <td className="py-2 pr-3 text-cream/75">{column.description}</td>
                    <td className="py-1">
                      <span className="inline-flex size-11 items-center justify-center sm:pointer-fine:size-8">
                        <input
                          id={id}
                          type="checkbox"
                          className="size-4 accent-accent"
                          checked={on.has(column.name)}
                          disabled={readOnly || !enabled}
                          onChange={(e) => onToggleColumn(column, e.target.checked)}
                        />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export default function AssistantAccessPage() {
  const copy = ASSISTANT_ACCESS_COPY;
  const { data: session, isPending } = authClient.useSession();
  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const allowed = can(role, "clube.assistente");

  const [map, setMap] = useState<AssistantAccessMap | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error" | "forbidden">("loading");
  const [scopeKey, setScopeKey] = useState<AccessScopeKey>("SUPER_ADMIN");
  const [draft, setDraft] = useState<DraftView[]>([]);
  const [pending, setPending] = useState<PendingSensitive | null>(null);
  const [confirmSave, setConfirmSave] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<AccessViewFilter>("all");
  /** Cards start collapsed, so every table fits on screen at a glance. */
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());

  const scope = useMemo(() => map?.scopes.find((s) => s.key === scopeKey) ?? null, [map, scopeKey]);

  const load = useCallback(async () => {
    setLoadState("loading");
    try {
      const data = await adminFetch<AssistantAccessMap>(ASSISTANT_ACCESS_ENDPOINT);
      setMap(data);
      setLoadState("ready");
    } catch (err) {
      setLoadState(err instanceof ApiError && err.status === 403 ? "forbidden" : "error");
    }
  }, []);

  useEffect(() => {
    if (isPending || !allowed) return;
    void load();
  }, [isPending, allowed, load]);

  useEffect(() => {
    setDraft(scope ? draftFromScope(scope) : []);
  }, [scope]);

  const readOnly = !map?.editable || !scope || scope.key === "NONE";
  const changed = scope ? draftChanged(scope, draft) : false;
  const sensitiveOn = scope ? newlySensitive(scope, draft) : [];
  useUnsavedChangesWarning(changed && !readOnly, saving);

  const views = scope?.views ?? [];
  const visible = useMemo(() => filterAccessViews(views, draft, query, filter), [views, draft, query, filter]);
  const counts = useMemo(() => accessFilterCounts(views, draft, query), [views, draft, query]);
  const summary = accessSummary(views, draft);
  const filtering = query.trim() !== "" || filter !== "all";

  function chooseScope(next: AccessScopeKey) {
    setStatus(null);
    setScopeKey(next);
    setExpanded(new Set());
  }

  function toggleExpanded(name: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  function clearFilters() {
    setQuery("");
    setFilter("all");
    document.getElementById(SEARCH_ID)?.focus();
  }

  function toggleColumn(view: string, column: AccessColumn, on: boolean) {
    setStatus(null);
    if (on && column.sensitive && !column.enabled) {
      setPending({ view, column });
      return;
    }
    setDraft((d) => setColumn(d, view, column.name, on));
  }

  async function save() {
    if (!scope) return;
    setSaving(true);
    setStatus(null);
    try {
      const data = await adminFetch<AssistantAccessMap>(`${ASSISTANT_ACCESS_ENDPOINT}/${scope.key}`, {
        method: "PUT",
        body: JSON.stringify({ views: draft, confirmSensitive: sensitiveOn.length > 0 }),
      });
      setMap(data);
      setStatus({ tone: "ok", text: copy.saved });
    } catch (err) {
      const message = err instanceof ApiError && err.status >= 400 && err.status < 500 ? err.message : "";
      setStatus({ tone: "error", text: message || copy.saveError });
    } finally {
      setSaving(false);
      setConfirmSave(false);
    }
  }

  const header = (
    <div className="space-y-2">
      <Link href="/admin/assistente" className="text-sm text-muted underline-offset-2 hover:text-cream hover:underline">
        {copy.back}
      </Link>
      <h1 className="font-display text-4xl sm:text-5xl">{copy.title}</h1>
      <p className="max-w-2xl text-sm text-muted">{copy.intro}</p>
    </div>
  );

  if (isPending) return <p className="text-sm text-muted">{copy.loading}</p>;

  if (!allowed || loadState === "forbidden") {
    return (
      <div className="space-y-4">
        {header}
        <p className="rounded-md border border-line bg-panel p-4 text-sm text-cream/70">{copy.noPermission}</p>
      </div>
    );
  }

  if (loadState === "loading") {
    return (
      <div className="space-y-4">
        {header}
        <p className="text-sm text-muted" role="status">{copy.loading}</p>
      </div>
    );
  }

  if (loadState === "error" || !map) {
    return (
      <div className="space-y-4">
        {header}
        <div role="alert" className="space-y-3 rounded-md border border-accent/40 bg-accent/10 p-4 text-sm text-cream">
          <p>{copy.loadError}</p>
          <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>
            {copy.retry}
          </Button>
        </div>
      </div>
    );
  }

  const scopeNote: Partial<Record<AccessScopeKey, string>> = {
    public: `${copy.publicNote} ${copy.publicPending}`,
    EDITOR: copy.editorNote,
    NONE: copy.noneNote,
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-24">
      {header}

      {!map.editable ? (
        <p className="rounded-md border border-line bg-panel p-3 text-sm text-cream/75">{copy.readOnly}</p>
      ) : null}

      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold uppercase tracking-widest text-muted">{copy.scopeLegend}</legend>
        <div className="flex flex-wrap gap-2">
          {map.scopes.map((s) => (
            <Button
              key={s.key}
              type="button"
              size="sm"
              variant={s.key === scopeKey ? "default" : "outline"}
              aria-pressed={s.key === scopeKey}
              onClick={() => chooseScope(s.key)}
            >
              {SCOPE_LABEL[s.key]}
            </Button>
          ))}
        </div>
      </fieldset>

      {scope && scopeNote[scope.key] ? (
        <p className="rounded-md border border-dashed border-line-strong bg-panel/60 p-3 text-sm text-cream/75">
          {scopeNote[scope.key]}
        </p>
      ) : null}

      {scope && scope.key !== "public" && scope.key !== "NONE" ? (
        <p className="text-xs text-muted">{copy.sensitiveHelp}</p>
      ) : null}

      {!scope || scope.views.length === 0 ? (
        <p className="rounded-md border border-dashed border-line-strong bg-panel/60 p-4 text-sm text-muted">
          {copy.emptyScope}
        </p>
      ) : (
        <div className="space-y-3">
          <div className="space-y-3 rounded-md border border-line bg-panel/60 p-3 sm:p-4" data-testid="access-toolbar">
            <div className="flex flex-col gap-3 md:flex-row md:items-end">
              <div className="min-w-0 flex-1 space-y-1.5">
                <FieldLabel htmlFor={SEARCH_ID}>{copy.searchLabel}</FieldLabel>
                <Input
                  id={SEARCH_ID}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={copy.searchPlaceholder}
                  autoComplete="off"
                  className="h-11 text-base sm:text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!visible.length || visible.every((v) => expanded.has(v.name))}
                  onClick={() => setExpanded(new Set([...expanded, ...visible.map((v) => v.name)]))}
                >
                  {copy.expandAll}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!expanded.size}
                  onClick={() => setExpanded(new Set())}
                >
                  {copy.collapseAll}
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label={copy.filterLegend}>
              {ACCESS_VIEW_FILTERS.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:pointer-fine:min-h-9",
                    filter === key
                      ? "border-accent bg-accent/15 text-cream"
                      : "border-line-strong text-cream/80 hover:border-accent/50 hover:text-cream",
                  )}
                >
                  {FILTER_LABEL[key]}
                  <span className="rounded-full bg-ink/60 px-1.5 text-xs tabular-nums text-cream/80">{counts[key]}</span>
                </button>
              ))}
            </div>
            <p className="text-sm text-cream/80" aria-live="polite" data-testid="access-summary">
              {copy.summary
                .replace("{on}", String(summary.viewsOn))
                .replace("{total}", String(summary.views))
                .replace("{columns}", String(summary.columnsOn))}
            </p>
          </div>

          {visible.length === 0 ? (
            <div className="space-y-3 rounded-md border border-dashed border-line-strong bg-panel/60 p-4 text-sm text-muted">
              <p>{copy.emptyFilters}</p>
              {filtering ? (
                <Button type="button" size="sm" variant="secondary" onClick={clearFilters}>
                  {copy.clearFilters}
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2">
              {visible.map((view) => (
                <ViewCard
                  key={view.name}
                  view={view}
                  draft={draft.find((d) => d.name === view.name)}
                  readOnly={readOnly}
                  showModuleNote={scope.hasAccess}
                  expanded={expanded.has(view.name)}
                  onToggleExpanded={() => toggleExpanded(view.name)}
                  onToggleView={(on) => {
                    setStatus(null);
                    setDraft((d) => setViewEnabled(d, view.name, on));
                  }}
                  onToggleColumn={(column, on) => toggleColumn(view.name, column, on)}
                  onAll={(on) => {
                    setStatus(null);
                    setDraft((d) => setAllColumns(d, view, on));
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <section aria-labelledby="acessos-bloqueados" className="space-y-2 rounded-md border border-line bg-panel p-4">
        <h2 id="acessos-bloqueados" className="flex items-center gap-2 font-display text-xl text-cream">
          <Lock className="size-4" aria-hidden="true" />
          {copy.blockedTitle}
        </h2>
        <p className="text-sm text-muted">{copy.blockedIntro}</p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-cream/80">
          {map.alwaysBlocked.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="pt-2 text-xs text-muted">
          {copy.limits
            .replace("{rows}", String(map.limits.defaultRows))
            .replace("{max}", String(map.limits.maxRows))
            .replace("{seconds}", String(map.limits.timeoutSeconds))}
        </p>
      </section>

      {status ? (
        <p
          role={status.tone === "error" ? "alert" : "status"}
          className={
            status.tone === "error"
              ? "rounded-md border border-accent/40 bg-accent/10 p-3 text-sm text-cream"
              : "rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-100"
          }
        >
          {status.text}
        </p>
      ) : null}

      {!readOnly ? (
        <div
          className={cn(
            "sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-3 rounded-md border bg-ink/90 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur",
            changed ? "border-accent/60 shadow-lg shadow-black/40" : "border-line-strong",
          )}
          data-testid="access-save-bar"
        >
          {changed ? <p className="mr-auto text-sm text-cream/85">{copy.unsaved}</p> : null}
          <Button
            type="button"
            variant="outline"
            disabled={!changed || saving}
            onClick={() => scope && setDraft(draftFromScope(scope))}
          >
            {copy.discard}
          </Button>
          <Button type="button" disabled={!changed || saving} onClick={() => setConfirmSave(true)}>
            {saving ? copy.saving : copy.save}
          </Button>
        </div>
      ) : null}

      {pending ? (
        <AdminModal title={copy.sensitiveTitle} size="md" onClose={() => setPending(null)}>
          <p className="text-sm leading-relaxed text-cream/85">
            {copy.sensitiveBody
              .replace("{column}", pending.column.name)
              .replace("{meaning}", pending.column.description)}
          </p>
          <ModalActions>
            <Button type="button" variant="outline" onClick={() => setPending(null)}>
              {copy.cancel}
            </Button>
            <Button
              type="button"
              onClick={() => {
                setDraft((d) => setColumn(d, pending.view, pending.column.name, true));
                setPending(null);
              }}
            >
              {copy.sensitiveConfirm}
            </Button>
          </ModalActions>
        </AdminModal>
      ) : null}

      {confirmSave && scope ? (
        <AdminModal
          title={copy.confirmSaveTitle.replace("{scope}", SCOPE_LABEL[scope.key])}
          size="md"
          onClose={() => setConfirmSave(false)}
        >
          <div className="space-y-2 text-sm leading-relaxed text-cream/85">
            <p>{copy.confirmSaveBody}</p>
            {sensitiveOn.length ? (
              <p className="text-amber-100">{copy.confirmSaveSensitive.replace("{list}", sensitiveOn.join(", "))}</p>
            ) : null}
          </div>
          <ModalActions>
            <Button type="button" variant="outline" disabled={saving} onClick={() => setConfirmSave(false)}>
              {copy.cancel}
            </Button>
            <Button type="button" disabled={saving} onClick={() => void save()}>
              {saving ? copy.saving : copy.confirm}
            </Button>
          </ModalActions>
        </AdminModal>
      ) : null}
    </div>
  );
}
