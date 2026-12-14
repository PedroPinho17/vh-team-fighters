import { CHARGE_STATUS_LABEL, type ChargeStatus } from "@/lib/billing";

const CHARGE_STATUS_VALUES = Object.keys(CHARGE_STATUS_LABEL) as ChargeStatus[];

export type PaymentsUrlFilters = {
  period?: string;
  status?: ChargeStatus;
  overdueOnly?: boolean;
  search?: string;
};

/**
 * Initial filters of /admin/pagamentos read from its URL (links such as the assistant's
 * «Abrir em Pagamentos»): ?atraso=1 shows every overdue charge (all months), ?estado=PENDING,
 * ?periodo=2026-12 and ?procurar=nome. Unknown values are ignored.
 */
export function paymentsFiltersFromSearch(search: string): PaymentsUrlFilters {
  const params = new URLSearchParams(search);
  const out: PaymentsUrlFilters = {};
  if (params.get("atraso") === "1") {
    out.overdueOnly = true;
    out.period = "";
  }
  const period = params.get("periodo");
  if (period && /^\d{4}-\d{2}$/.test(period)) out.period = period;
  const status = params.get("estado");
  if (status && (CHARGE_STATUS_VALUES as string[]).includes(status)) out.status = status as ChargeStatus;
  const query = params.get("procurar")?.trim();
  if (query) out.search = query.slice(0, 100);
  return out;
}
