"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { type AdminPlan, type MemberListItem, type MemberStatus, currentLisbonMonth } from "@/lib/billing";
import {
  HIGHLIGHT_MS,
  type MembersGridMode,
  type PaymentListFilter,
  initialMemberStatusFromUrl,
  memberListQuery,
  withHighlightedRow,
} from "@/lib/members-list";
import { PAGE_SIZE, type AdminModality, type MembersListResponse, type MemberDetail } from "./types";

/** List of athletes / members: filters, page, pinned row and the plans / modalities they use. */
export function useMembersList({
  mode,
  membershipEnabled,
}: {
  mode: MembersGridMode;
  membershipEnabled: boolean;
}) {
  const listType = mode;
  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [items, setItems] = useState<MemberListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  /** Atletas: default «Ativo» from ?estado= (sócios keep «Todos»). */
  const [statusFilter, setStatusFilter] = useState<"" | MemberStatus>(() =>
    mode === "athlete" ? initialMemberStatusFromUrl() : "",
  );
  const [planFilter, setPlanFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<PaymentListFilter>("all");
  const [period, setPeriod] = useState(() => currentLisbonMonth());
  const [modalityOptions, setModalityOptions] = useState<AdminModality[]>([]);
  const [page, setPage] = useState(1);
  const { loading: listLoading, runLoad } = useListLoading();
  /**
   * Member just created / edited: kept visible (pinned first if it is not on the current
   * page) until the admin changes page or filters, and flashed for a few seconds.
   */
  const [pinned, setPinned] = useState<{ row: MemberListItem; created: boolean } | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);

  /** Quota plans for the filter (athletes have no plan: their fee comes from modalities). */
  const activePlans = useMemo(
    () => plans.filter((p) => p.active && p.kind === "MEMBERSHIP"),
    [plans],
  );

  const loadPlans = useCallback(async () => {
    // Only quota plans matter now: an athlete's fee comes from the modalities.
    if (mode === "athlete" && !membershipEnabled) {
      setPlans([]);
      return;
    }
    setPlans(await adminFetch<AdminPlan[]>(`/api/admin/plans?kind=MEMBERSHIP&active=true`));
  }, [mode, membershipEnabled]);

  const loadMembers = useCallback(async () => {
    const query = memberListQuery({
      type: listType,
      page,
      limit: PAGE_SIZE,
      status: statusFilter,
      planId: planFilter,
      search,
      period,
      paymentStatus: paymentFilter,
    });
    const data = await adminFetch<MembersListResponse>(`/api/admin/members?${query}`);
    setItems(data.items);
    setTotal(data.total);
  }, [listType, statusFilter, planFilter, search, page, period, paymentFilter]);

  // Back to the first page whenever the filters change (and forget the pinned row).
  useEffect(() => {
    setPage(1);
    setPinned(null);
  }, [listType, statusFilter, planFilter, search, period, paymentFilter]);

  useEffect(() => {
    if (!flashId) return;
    const timer = setTimeout(() => setFlashId(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [flashId]);

  const rows = useMemo(() => withHighlightedRow(items, pinned?.row ?? null), [items, pinned]);

  /**
   * Re-fetch the table right after a change. When the target page is already shown the
   * effect would not fire, so load it directly.
   */
  async function refreshList(targetPage = page) {
    if (targetPage !== page) setPage(targetPage);
    else await loadMembers();
  }

  /** Pin + flash a member after a save, using the list-item shape of GET /members/:id. */
  async function highlightMember(id: string, created: boolean) {
    try {
      const fresh = await adminFetch<MemberDetail>(`/api/admin/members/${id}`);
      // A record that no longer has this grid's profile does not belong in its list.
      if (mode === "athlete" ? !fresh.isAthlete : !fresh.isMember) return;
      setPinned({ row: fresh, created });
      setFlashId(id);
    } catch {
      // The save succeeded; a failed highlight only loses the visual cue.
    }
  }

  useEffect(() => {
    loadPlans().catch(console.error);
    adminFetch<AdminModality[]>("/api/admin/modalities")
      .then(setModalityOptions)
      .catch(() => setModalityOptions([]));
  }, [loadPlans]);

  useEffect(() => {
    void runLoad(() => loadMembers().then(() => undefined));
  }, [loadMembers, runLoad]);

  return {
    listType,
    plans,
    items,
    total,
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
    modalityOptions,
    page,
    setPage,
    listLoading,
    pinned,
    setPinned,
    flashId,
    activePlans,
    loadMembers,
    rows,
    refreshList,
    highlightMember,
  };
}
