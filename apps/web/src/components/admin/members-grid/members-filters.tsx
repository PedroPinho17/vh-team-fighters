"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminFilters } from "@/components/admin/admin-filters";
import { FieldLabel } from "@/components/ui/field";
import { MonthField } from "@/components/ui/month-field";
import { type MemberStatus, MEMBER_STATUS_LABEL } from "@/lib/billing";
import { PAYMENT_FILTERS } from "@/lib/members-list";
import type { MembersGridState } from "./use-members-grid";

/** Payment / month bar with the exports, and the list filters. */
export function MembersFilters({ grid }: { grid: MembersGridState }) {
  const {
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    planFilter,
    setPlanFilter,
    paymentFilter,
    setPaymentFilter,
    period,
    setPeriod,
    activePlans,
    loadMembers,
    mode,
    busy,
    onExport,
  } = grid;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-md border border-line bg-panel p-4">
        <div className="w-full sm:w-auto">
          <FieldLabel className="text-cream/70">Pagamento</FieldLabel>
          <div
            role="group"
            aria-label="Estado de pagamento"
            className="mt-1 flex rounded-md border border-line bg-ink p-1"
          >
            {PAYMENT_FILTERS.map((filter) => (
              <button
                key={filter.id}
                type="button"
                aria-pressed={paymentFilter === filter.id}
                className={`min-h-11 flex-1 rounded px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition sm:pointer-fine:min-h-0 sm:flex-none ${
                  paymentFilter === filter.id
                    ? "bg-accent text-white"
                    : "text-muted hover:bg-white/5 hover:text-cream"
                }`}
                onClick={() => setPaymentFilter(filter.id)}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>
        <MonthField
          id="member-period"
          value={period}
          onChange={setPeriod}
          allowYearAndAll={false}
          className="w-full sm:w-auto sm:min-w-[16rem]"
        />
        <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => onExport("csv")}>
            Exportar CSV
          </Button>
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => onExport("pdf")}>
            Exportar PDF
          </Button>
        </div>
      </div>

      <AdminFilters
        className="md:grid-cols-2 lg:grid-cols-4"
        activeCount={(statusFilter ? 1 : 0) + (mode === "member" && planFilter ? 1 : 0)}
        primary={
          <div>
            <FieldLabel className="text-cream/70" htmlFor="member-search">
              Pesquisar
            </FieldLabel>
            <Input
              id="member-search"
              type="search"
              className="mt-1 border-line-strong bg-ink text-cream"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nome, email, telefone…"
            />
          </div>
        }
      >
        <div>
          <FieldLabel className="text-cream/70" htmlFor="member-status-filter">
            Estado
          </FieldLabel>
          <select
            id="member-status-filter"
            className="mt-1 h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "" | MemberStatus)}
          >
            <option value="">Todos</option>
            {(Object.keys(MEMBER_STATUS_LABEL) as MemberStatus[]).map((s) => (
              <option key={s} value={s}>
                {MEMBER_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        {mode === "member" && (
          <div>
            <FieldLabel className="text-cream/70" htmlFor="member-plan-filter">
              Plano de quota
            </FieldLabel>
            <select
              id="member-plan-filter"
              className="mt-1 h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
            >
              <option value="">Todos</option>
              {activePlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="flex items-end">
          <Button type="button" variant="outline" className="w-full border-line-strong text-cream" onClick={() => loadMembers()}>
            Atualizar lista
          </Button>
        </div>
      </AdminFilters>
    </>
  );
}
