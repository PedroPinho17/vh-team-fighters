"use client";

import { Input } from "@/components/ui/input";
import { FieldLabel } from "@/components/ui/field";
import type { ChargeKindFilter, ChargeStatus } from "@/lib/billing";
import { MonthField } from "@/components/ui/month-field";
import { AdminFilters } from "@/components/admin/admin-filters";
import type { PagamentosState } from "./use-pagamentos";

/** Filters of the charges list. */
export function PaymentsFilters({ screen }: { screen: PagamentosState }) {
  const {
    period,
    setPeriod,
    kind,
    setKind,
    status,
    setStatus,
    overdueOnly,
    setOverdueOnly,
    search,
    setSearch,
    access,
  } = screen;
  return (
    <>
      <AdminFilters
        className="items-end md:grid-cols-2 lg:grid-cols-6"
        activeCount={(period ? 1 : 0) + (kind ? 1 : 0) + (status ? 1 : 0) + (overdueOnly ? 1 : 0)}
        primary={
          <div className="space-y-1 md:order-last lg:col-span-2">
            <FieldLabel htmlFor="charges-search" className="text-cream/70">
              Pesquisar
            </FieldLabel>
            <Input
              id="charges-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nome, email, telefone, n.º sócio"
              className="h-11 border-line-strong bg-ink text-cream sm:pointer-fine:h-9"
            />
          </div>
        }
      >
        <MonthField
          id="charges-period"
          value={period}
          onChange={setPeriod}
          className="lg:col-span-2"
        />
        <div className="space-y-1">
          <FieldLabel htmlFor="charges-kind" className="text-cream/70">
            Tipo
          </FieldLabel>
          <select
            id="charges-kind"
            className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 sm:pointer-fine:h-9"
            value={kind}
            onChange={(e) => setKind(e.target.value as "" | ChargeKindFilter)}
          >
            <option value="">Todos</option>
            {access.payments && <option value="MONTHLY">Mensalidades</option>}
            {access.payments && <option value="REGISTRATION">Inscrições</option>}
            {access.membership && <option value="MEMBERSHIP">Quotas</option>}
          </select>
        </div>
        <div className="space-y-1">
          <FieldLabel htmlFor="charges-status" className="text-cream/70">
            Estado
          </FieldLabel>
          <select
            id="charges-status"
            className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 sm:pointer-fine:h-9"
            value={status}
            onChange={(e) => setStatus(e.target.value as "" | ChargeStatus)}
          >
            <option value="">Todos</option>
            <option value="PENDING">Pendente</option>
            <option value="PARTIAL">Parcial</option>
            <option value="PAID">Pago</option>
            <option value="WAIVED">Isento</option>
          </select>
        </div>
        <div className="space-y-1">
          <span className="block text-sm font-medium text-cream/70" id="charges-overdue-label">
            Atraso
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={overdueOnly}
            aria-labelledby="charges-overdue-label"
            onClick={() => setOverdueOnly((v) => !v)}
            className={`inline-flex h-11 w-full items-center justify-center rounded-md border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:pointer-fine:h-9 ${
              overdueOnly
                ? "border-accent bg-accent/20 text-cream"
                : "border-line-strong bg-field text-cream/80 hover:bg-white/5"
            }`}
          >
            Só em atraso
          </button>
        </div>
      </AdminFilters>
    </>
  );
}
