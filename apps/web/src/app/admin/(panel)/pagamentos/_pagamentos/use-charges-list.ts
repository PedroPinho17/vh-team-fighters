"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { currentLisbonMonth, type ChargeKindFilter, type ChargeRow, type ChargeStatus } from "@/lib/billing";
import { paymentsFiltersFromSearch } from "@/lib/payments-filters";
import { type ChargesList, type Summary, PAGE_SIZE } from "./types";
import { chargesQueryString, chargesSummaryQuery } from "./utils";
import type { BillingAccess } from "./use-pagamentos";

/** Charges list of Pagamentos: filters (also from the link), page, rows and the summary cards. */
export function useChargesList({
  access,
  setMsg,
}: {
  access: BillingAccess;
  setMsg: (msg: string) => void;
}) {
  const [period, setPeriod] = useState(currentLisbonMonth());
  const [kind, setKind] = useState<"" | ChargeKindFilter>("");
  const [status, setStatus] = useState<"" | ChargeStatus>("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [search, setSearch] = useState("");

  // Filters from the link (e.g. the assistant's «Abrir em Pagamentos»).
  useEffect(() => {
    const filters = paymentsFiltersFromSearch(window.location.search);
    if (filters.period !== undefined) setPeriod(filters.period);
    if (filters.status) setStatus(filters.status);
    if (filters.overdueOnly) setOverdueOnly(true);
    if (filters.search) setSearch(filters.search);
  }, []);
  const [items, setItems] = useState<ChargeRow[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [page, setPage] = useState(1);
  const { loading: listLoading, runLoad } = useListLoading();

  const queryString = useMemo(
    () => chargesQueryString({ period, kind, status, overdueOnly, search }),
    [period, kind, status, overdueOnly, search],
  );

  // Back to the first page whenever the filters change.
  useEffect(() => {
    setPage(1);
  }, [queryString]);

  const load = useCallback(async () => {
    const [list, sum] = await Promise.all([
      adminFetch<ChargesList>(
        `/api/admin/charges?${queryString}${queryString ? "&" : ""}page=${page}&limit=${PAGE_SIZE}`,
      ),
      adminFetch<Summary>(`/api/admin/charges/summary?${chargesSummaryQuery(period, kind)}`),
    ]);
    setItems(list.items);
    setTotal(list.total);
    setSummary(sum);
  }, [queryString, page, period, kind]);

  useEffect(() => {
    if (!access.ready || !access.roleOk) return;
    void runLoad(async () => {
      try {
        await load();
      } catch (err) {
        setMsg(err instanceof Error ? err.message : "Erro ao carregar.");
      }
    });
  }, [access.ready, access.roleOk, load, runLoad, setMsg]);

  return {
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
    items,
    setItems,
    total,
    setTotal,
    summary,
    setSummary,
    page,
    setPage,
    listLoading,
    queryString,
    load,
  };
}
