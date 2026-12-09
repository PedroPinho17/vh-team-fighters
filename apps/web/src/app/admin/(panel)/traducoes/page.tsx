"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PUBLIC_LOCALES_NON_PT } from "@vh/shared";
import { authClient } from "@/lib/auth-client";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import { AdminFilters } from "@/components/admin/admin-filters";
import { ResponsiveTable } from "@/components/admin/responsive-table";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import {
  AREA_FILTER_OPTIONS,
  LOCALE_NAMES_PT,
  OVERVIEW_PAGE_SIZE,
  STATUS_FILTER_OPTIONS,
  overviewPageInfo,
  areaLabel,
  attentionCount,
  editHrefForEntity,
  fetchTranslationsOverview,
  fieldLabel,
  statusBadge,
  type NonPtLocale,
  type TranslationArea,
  type TranslationStatus,
  type TranslationsOverview,
} from "@/lib/content-translations";

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

export default function AdminTranslationsPage() {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const [area, setArea] = useState<"" | TranslationArea>("");
  const [locale, setLocale] = useState<"" | NonPtLocale>("");
  const [status, setStatus] = useState<"" | TranslationStatus>("");
  const [overview, setOverview] = useState<TranslationsOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [offset, setOffset] = useState(0);

  // A different filter always starts again from the first page.
  const changeFilter = <T,>(set: (value: T) => void) => (value: T) => {
    setOffset(0);
    set(value);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setOverview(
        await fetchTranslationsOverview({ area, locale, status, limit: OVERVIEW_PAGE_SIZE, offset }),
      );
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível carregar as traduções.");
    } finally {
      setLoading(false);
    }
  }, [area, locale, status, offset]);

  useEffect(() => {
    if (session) void load();
  }, [userId, load]);

  const pageInfo = overview ? overviewPageInfo(overview) : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl sm:text-5xl text-cream">Traduções</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Todos os textos públicos em inglês, espanhol e francês. O português é o original; edita
          cada tradução no ecrã de cada conteúdo (separadores PT, EN, ES, FR).
        </p>
      </div>

      <ul className="grid gap-3 sm:grid-cols-3" aria-label="Resumo por idioma">
        {PUBLIC_LOCALES_NON_PT.map((code) => {
          const counts = overview?.counts[code];
          return (
            <li key={code} className="rounded-md border border-line bg-panel p-4 text-cream">
              <p className="text-xs font-semibold uppercase tracking-widest text-muted">
                {LOCALE_NAMES_PT[code]}
              </p>
              {counts ? (
                <>
                  <p className="mt-1 font-display text-3xl">
                    {attentionCount(counts)}{" "}
                    <span className="font-sans text-sm text-muted">a precisar de atenção</span>
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {counts.missing} em falta · {counts.stale} desatualizadas · {counts.deepl}{" "}
                    automáticas · {counts.manual} manuais
                  </p>
                </>
              ) : (
                <p className="mt-1 text-sm text-muted">A carregar…</p>
              )}
            </li>
          );
        })}
      </ul>

      <AdminFilters
        className="text-cream md:grid-cols-3"
        activeCount={(area ? 1 : 0) + (locale ? 1 : 0) + (status ? 1 : 0)}
      >
        <div className="space-y-1">
          <FieldLabel htmlFor="filter-area" className="text-cream/70">
            Área
          </FieldLabel>
          <select
            id="filter-area"
            className={SELECT_CLASS}
            value={area}
            onChange={(e) => changeFilter(setArea)(e.target.value as "" | TranslationArea)}
          >
            <option value="">Todas</option>
            {AREA_FILTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <FieldLabel htmlFor="filter-locale" className="text-cream/70">
            Idioma
          </FieldLabel>
          <select
            id="filter-locale"
            className={SELECT_CLASS}
            value={locale}
            onChange={(e) => changeFilter(setLocale)(e.target.value as "" | NonPtLocale)}
          >
            <option value="">Todos</option>
            {PUBLIC_LOCALES_NON_PT.map((code) => (
              <option key={code} value={code}>
                {LOCALE_NAMES_PT[code]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <FieldLabel htmlFor="filter-status" className="text-cream/70">
            Estado
          </FieldLabel>
          <select
            id="filter-status"
            className={SELECT_CLASS}
            value={status}
            onChange={(e) => changeFilter(setStatus)(e.target.value as "" | TranslationStatus)}
          >
            <option value="">Todos</option>
            {STATUS_FILTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </AdminFilters>

      {error ? (
        <p role="alert" className="text-sm text-red-200">
          {error}
        </p>
      ) : null}

      {loading && !overview ? (
        <TableSkeleton rows={8} cols={6} />
      ) : overview && overview.items.length === 0 ? (
        <AdminEmptyState
          title="Nada encontrado com estes filtros."
          description="Altera a área, o idioma ou o estado para ver outras traduções."
        />
      ) : (
        <ResponsiveTable
          label="Traduções"
          rows={overview?.items ?? []}
          rowKey={(item) => `${item.entityType}:${item.entityId}:${item.field}:${item.locale}`}
          minTableWidth={820}
          columns={[
            { key: "area", header: "Área", cell: (item) => areaLabel(item.area) },
            { key: "entity", header: "Entidade", card: "title", className: "font-medium", cell: (item) => item.label },
            { key: "field", header: "Campo", cell: (item) => fieldLabel(item.field) },
            { key: "locale", header: "Idioma", cell: (item) => LOCALE_NAMES_PT[item.locale] },
            {
              key: "status",
              header: "Estado",
              card: "badge",
              cell: (item) => {
                const badge = statusBadge(item.status);
                return <span className={badge.className}>{badge.label}</span>;
              },
            },
          ]}
          actionsHeader="Ação"
          actions={(item) => {
            const href = editHrefForEntity(item.entityType);
            return href ? (
              <Link
                href={href}
                className="inline-flex min-h-11 items-center justify-center rounded-md border border-line-strong px-3 text-xs font-semibold uppercase tracking-widest text-accent-bright hover:text-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:pointer-fine:min-h-0 md:border-0 md:px-0"
              >
                Editar
              </Link>
            ) : null;
          }}
        />
      )}
      {pageInfo && pageInfo.total > 0 ? (
        <nav
          aria-label="Paginação das traduções"
          className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted"
        >
          <p aria-live="polite">
            {pageInfo.from}–{pageInfo.to} de {pageInfo.total}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading || !pageInfo.hasPrev}
              onClick={() => setOffset(pageInfo.prevOffset)}
            >
              Anterior
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading || !pageInfo.hasNext}
              onClick={() => setOffset(pageInfo.nextOffset)}
            >
              Seguinte
            </Button>
          </div>
        </nav>
      ) : null}
    </div>
  );
}
