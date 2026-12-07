"use client";

import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { X } from "lucide-react";
import { formatCentsAsEuros, parseEurosToCents } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { AdminModal } from "@/components/admin/admin-modal";
import { EuroInput } from "@/components/ui/euro-input";
import { FieldLabel } from "@/components/ui/field";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import { Textarea } from "@/components/ui/textarea";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { mediaUrl } from "@/lib/utils";
import type { Modality } from "@/lib/site-content";
import {
  ChargeStatusBadge,
  MemberStatusBadge,
  OverdueBadge,
} from "@/components/admin/billing-access";
import {
  type AdminPlan,
  type ChargeRow,
  type MemberListItem,
  type MemberStatus,
  type PaymentMethod,
  type PlanKind,
  MEMBER_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  chargeRowLabel,
  currentLisbonMonth,
  currentPeriodMonth,
  currentPeriodYear,
  adminDownload,
  formatDatePt,
} from "@/lib/billing";
import {
  buildMemberPaymentBody,
  exportTruncatedMessage,
  formatEuroDisplay,
  planSelectOptions,
} from "@/lib/billing-ui";
import { Pager } from "@/components/admin/pager";
import {
  type MemberHistoryEntry,
  type MemberHistoryResponse,
  MEMBER_HISTORY_LIMIT,
  formatHistoryDateTime,
  historyAmountLabel,
  historyBadgeClass,
  historyTypeLabel,
} from "@/lib/member-history";
import {
  HIGHLIGHT_MS,
  type MembersGridMode,
  PAYMENT_FILTERS,
  type PaymentListFilter,
  asDetailList,
  asOpenDebtCents,
  memberExportFallbackName,
  memberExportPath,
  memberListQuery,
  pageAfterRemoval,
  removalOutcome,
  savedMessage,
  toggleModalityId,
  withHighlightedRow,
} from "@/lib/members-list";

const PAGE_SIZE = 50;
/** Charges loaded for the detail drawer (API returns newest due date first). */
const DRAWER_CHARGES_LIMIT = 50;

type AdminModality = Modality & { priceGroupId?: string | null };

type DrawerTab = "summary" | "history";

type MembersListResponse = {
  items: MemberListItem[];
  total: number;
  page: number;
  limit: number;
};

type ChargesListResponse = { items: ChargeRow[]; total: number };

type RawPayment = {
  id: string;
  amountCents: number;
  method: PaymentMethod;
  paidAt: string;
  reference?: string | null;
};

type MemberDetail = MemberListItem & {
  /** Sum of every open charge, computed on the server (not the first page of rows). */
  openDebtCents?: number;
  nif?: string | null;
  birthDate?: string | null;
  guardianName?: string | null;
  guardianPhone?: string | null;
  guardianEmail?: string | null;
  notes?: string | null;
  photoKey?: string | null;
  address?: string | null;
  citizenCardNumber?: string | null;
  joinedAt?: string | null;
  recentCharges?: unknown;
  recentPayments?: unknown;
};

type GenerateResult = {
  period: string;
  kind: PlanKind;
  created: number;
  skipped: number;
};

type MemberForm = {
  fullName: string;
  email: string;
  phone: string;
  nif: string;
  birthDate: string;
  status: MemberStatus;
  joinedAt: string;
  notes: string;
  photoKey: string;
  address: string;
  citizenCardNumber: string;
  modalityIds: string[];
  trainingPlanId: string;
  membershipPlanId: string;
  memberNumber: string;
  isAthlete: boolean;
  isMember: boolean;
  guardianName: string;
  guardianPhone: string;
  guardianEmail: string;
  showGuardian: boolean;
};

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function emptyForm(mode: MembersGridMode): MemberForm {
  const today = todayUtc();
  return {
    fullName: "",
    email: "",
    phone: "",
    nif: "",
    birthDate: "",
    status: "ACTIVE",
    joinedAt: today,
    notes: "",
    photoKey: "",
    address: "",
    citizenCardNumber: "",
    modalityIds: [],
    trainingPlanId: "",
    membershipPlanId: "",
    memberNumber: "",
    isAthlete: mode === "athlete",
    isMember: mode === "member",
    guardianName: "",
    guardianPhone: "",
    guardianEmail: "",
    showGuardian: false,
  };
}

function memberToForm(m: MemberDetail): MemberForm {
  return {
    fullName: m.fullName,
    email: m.email ?? "",
    phone: m.phone ?? "",
    nif: m.nif ?? "",
    birthDate: m.birthDate?.slice(0, 10) ?? "",
    status: m.status,
    joinedAt: m.joinedAt?.slice(0, 10) ?? todayUtc(),
    notes: m.notes ?? "",
    photoKey: m.photoKey ?? "",
    address: m.address ?? "",
    citizenCardNumber: m.citizenCardNumber ?? "",
    modalityIds: m.modalityIds ?? m.modalities?.map((mod) => mod.id) ?? [],
    trainingPlanId: m.trainingPlanId ?? "",
    membershipPlanId: m.membershipPlanId ?? "",
    memberNumber: m.memberNumber ?? "",
    isAthlete: m.isAthlete,
    isMember: m.isMember,
    guardianName: m.guardianName ?? "",
    guardianPhone: m.guardianPhone ?? "",
    guardianEmail: m.guardianEmail ?? "",
    showGuardian: Boolean(m.guardianName || m.guardianPhone || m.guardianEmail),
  };
}

function contactCell(m: MemberListItem) {
  const parts = [m.phone, m.email].filter(Boolean);
  if (!parts.length) return <span className="text-muted">—</span>;
  return (
    <div className="space-y-0.5 text-xs">
      {m.phone && <p>{m.phone}</p>}
      {m.email && (
        <p>
          <a className="text-accent-bright underline" href={`mailto:${m.email}`}>
            {m.email}
          </a>
        </p>
      )}
    </div>
  );
}

export function MembersGrid({
  mode,
  title,
  subtitle,
  paymentsEnabled,
  membershipEnabled,
}: {
  mode: MembersGridMode;
  title: string;
  subtitle: string;
  paymentsEnabled: boolean;
  membershipEnabled: boolean;
}) {
  const planKind: PlanKind = mode === "athlete" ? "TRAINING" : "MEMBERSHIP";
  const listType = mode;

  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [items, setItems] = useState<MemberListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | MemberStatus>("");
  const [planFilter, setPlanFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<PaymentListFilter>("all");
  const [period, setPeriod] = useState(() => currentLisbonMonth());
  const [modalityOptions, setModalityOptions] = useState<AdminModality[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  /** Success confirmation (pt-PT), shown as a banner above the table. */
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(1);
  const { loading: listLoading, runLoad } = useListLoading();
  /**
   * Member just created / edited: kept visible (pinned first if it is not on the current
   * page) until the admin changes page or filters, and flashed for a few seconds.
   */
  const [pinned, setPinned] = useState<{ row: MemberListItem; created: boolean } | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MemberForm>(() => emptyForm(mode));
  /** Member being edited (for its current plans, which may since have been deactivated). */
  const [editingDetail, setEditingDetail] = useState<MemberDetail | null>(null);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<MemberDetail | null>(null);
  const [detailCharges, setDetailCharges] = useState<ChargeRow[]>([]);
  /** Error for the detail drawer, rendered inside it (the page message sits behind it). */
  const [drawerError, setDrawerError] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("CASH");
  const [payEuros, setPayEuros] = useState("");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [overrideCharge, setOverrideCharge] = useState<ChargeRow | null>(null);
  const [overrideEuros, setOverrideEuros] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("summary");
  const [history, setHistory] = useState<MemberHistoryEntry[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  const [genOpen, setGenOpen] = useState(false);
  const [genPeriod, setGenPeriod] = useState(
    mode === "athlete" ? currentPeriodMonth() : currentPeriodYear(),
  );
  const [genResult, setGenResult] = useState<string>("");

  const activePlans = useMemo(
    () => plans.filter((p) => p.active && p.kind === planKind),
    [plans, planKind],
  );

  /** Active plans of a kind, plus the edited member's current plan if it is now inactive. */
  function planOptions(kind: PlanKind) {
    const current =
      kind === "TRAINING" ? editingDetail?.trainingPlan : editingDetail?.membershipPlan;
    return planSelectOptions(
      plans.filter((p) => p.kind === kind && p.active),
      current,
    ).map((o) => (
      <option key={o.id} value={o.id} disabled={o.disabled}>
        {o.label}
      </option>
    ));
  }

  const loadPlans = useCallback(async () => {
    const primary = await adminFetch<AdminPlan[]>(
      `/api/admin/plans?kind=${planKind}&active=true`,
    );
    const merged = new Map(primary.map((p) => [p.id, p]));
    if (mode === "athlete" && membershipEnabled) {
      const extra = await adminFetch<AdminPlan[]>(`/api/admin/plans?kind=MEMBERSHIP&active=true`);
      for (const p of extra) merged.set(p.id, p);
    }
    if (mode === "member" && paymentsEnabled) {
      const extra = await adminFetch<AdminPlan[]>(`/api/admin/plans?kind=TRAINING&active=true`);
      for (const p of extra) merged.set(p.id, p);
    }
    setPlans([...merged.values()]);
  }, [planKind, mode, membershipEnabled, paymentsEnabled]);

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

  async function loadDetail(id: string) {
    // Charges come from the charges API so each row has paid / remaining amounts.
    const [data, charges] = await Promise.all([
      adminFetch<MemberDetail>(`/api/admin/members/${id}`),
      adminFetch<ChargesListResponse>(
        `/api/admin/charges?memberId=${encodeURIComponent(id)}&limit=${DRAWER_CHARGES_LIMIT}`,
      ),
    ]);
    const safeDebt = asOpenDebtCents(data.openDebtCents);
    setDetail({
      ...data,
      openDebtCents: safeDebt,
      recentCharges: asDetailList(data.recentCharges),
      recentPayments: asDetailList(data.recentPayments),
    });
    setDetailCharges(Array.isArray(charges.items) ? charges.items : []);
    setDetailId(id);
    setPayEuros(formatCentsAsEuros(safeDebt));
    setPayRef("");
    setPayNotes("");
  }

  const openDetailCharges = useMemo(
    () =>
      detailCharges.filter(
        (c) => (c.status === "PENDING" || c.status === "PARTIAL") && c.remainingCents > 0,
      ),
    [detailCharges],
  );

  const detailDebtCents = asOpenDebtCents(detail?.openDebtCents);

  const detailMissingPriceGroup = useMemo(() => {
    if (mode !== "athlete" || !detail) return false;
    const ids = detail.modalityIds ?? detail.modalities?.map((m) => m.id) ?? [];
    if (!ids.length) return false;
    return ids.some((id) => {
      const mod = modalityOptions.find((m) => m.id === id);
      return mod ? !mod.priceGroupId : false;
    });
  }, [mode, detail, modalityOptions]);

  async function loadHistory(id: string) {
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const data = await adminFetch<MemberHistoryResponse>(
        `/api/admin/members/${encodeURIComponent(id)}/history?limit=${MEMBER_HISTORY_LIMIT}`,
      );
      setHistory(data.items);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Erro ao carregar o histórico.");
    } finally {
      setHistoryLoading(false);
    }
  }

  /** Reload whatever the open drawer shows (summary always, history when it was loaded). */
  async function reloadDrawer(id: string) {
    await loadDetail(id);
    if (drawerTab === "history" || history) await loadHistory(id);
  }

  function selectDrawerTab(tab: DrawerTab) {
    setDrawerTab(tab);
    if (tab === "history" && detailId && !history && !historyLoading) void loadHistory(detailId);
  }

  function openDetail(id: string) {
    setDrawerError("");
    setDrawerTab("summary");
    setHistory(null);
    setHistoryError("");
    loadDetail(id).catch((err) =>
      setMsg(err instanceof Error ? err.message : "Erro ao carregar o detalhe."),
    );
  }

  function closeDetail() {
    setDetailId(null);
    setDetail(null);
    setDetailCharges([]);
    setOverrideCharge(null);
    setDrawerError("");
    setDrawerTab("summary");
    setHistory(null);
    setHistoryError("");
  }

  useEffect(() => {
    if (!detailId || formOpen || overrideCharge || genOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") closeDetail();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detailId, formOpen, overrideCharge, genOpen]);

  /** Errors go inside the drawer while it is open, otherwise to the page message. */
  function showError(message: string) {
    if (detailId) setDrawerError(message);
    else setMsg(message);
  }

  function openCreate() {
    setEditingId(null);
    setEditingDetail(null);
    setForm(emptyForm(mode));
    setFormOpen(true);
    setMsg("");
  }

  function openEdit(m: MemberListItem) {
    setEditingId(m.id);
    adminFetch<MemberDetail>(`/api/admin/members/${m.id}`)
      .then((d) => {
        setEditingDetail(d);
        setForm(memberToForm(d));
        setFormOpen(true);
        setMsg("");
      })
      .catch((err) => showError(err instanceof Error ? err.message : "Erro"));
  }

  function buildMemberBody() {
    const body: Record<string, unknown> = {
      fullName: form.fullName.trim(),
      email: normalizeTextInput(form.email, "email") || null,
      phone: form.phone.trim() || null,
      nif: form.nif.trim() || null,
      birthDate: form.birthDate || null,
      status: form.status,
      joinedAt: form.joinedAt || null,
      notes: form.notes.trim() || null,
      photoKey: form.photoKey || null,
      address: form.address.trim() || null,
      citizenCardNumber: form.citizenCardNumber.trim() || null,
      modalityIds: form.modalityIds,
      isAthlete: form.isAthlete,
      isMember: form.isMember,
      guardianName: form.showGuardian ? form.guardianName.trim() || null : null,
      guardianPhone: form.showGuardian ? form.guardianPhone.trim() || null : null,
      guardianEmail: form.showGuardian
        ? normalizeTextInput(form.guardianEmail, "email") || null
        : null,
    };
    if (form.isAthlete) {
      body.trainingPlanId = form.trainingPlanId || null;
    } else {
      body.trainingPlanId = null;
    }
    if (form.isMember) {
      body.membershipPlanId = form.membershipPlanId || null;
      body.memberNumber = form.memberNumber.trim() || null;
    } else {
      body.membershipPlanId = null;
      body.memberNumber = null;
    }
    return body;
  }

  async function submitForm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    if (!formEl.checkValidity()) {
      formEl.reportValidity();
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    if (mode === "athlete" && form.isAthlete && !form.trainingPlanId) {
      setMsg("Selecciona um plano de treino.");
      return;
    }
    if (mode === "member" && form.isMember && !form.membershipPlanId) {
      setMsg("Selecciona um plano de quota.");
      return;
    }
    // Only required where the field is shown (the API itself accepts no number).
    const memberNumberShown = mode === "member" || membershipEnabled;
    if (form.isMember && memberNumberShown && !form.memberNumber.trim()) {
      setMsg("Indica o número de sócio.");
      return;
    }
    setBusy(true);
    setMsg("");
    setNotice("");
    try {
      const body = buildMemberBody();
      const fullName = String(body.fullName);
      if (editingId) {
        const id = editingId;
        await adminFetch(`/api/admin/members/${id}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        setNotice(savedMessage(mode, "updated", fullName));
        setFormOpen(false);
        setEditingId(null);
        setEditingDetail(null);
        await Promise.all([refreshList(), highlightMember(id, false)]);
      } else {
        const created = await adminFetch<{ id: string }>("/api/admin/members", {
          method: "POST",
          body: JSON.stringify(body),
        });
        setNotice(savedMessage(mode, "created", fullName));
        setFormOpen(false);
        setEditingId(null);
        setEditingDetail(null);
        // Back to the first page; the new record is pinned there even if, sorted by
        // name or filtered, it would live elsewhere.
        await Promise.all([refreshList(1), highlightMember(created.id, true)]);
      }
      if (detailId) await reloadDrawer(detailId);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro ao guardar.");
    } finally {
      setBusy(false);
    }
  }

  async function archiveMember(m: MemberListItem) {
    if (
      !(await confirmDanger({
        text: `Arquivar ou remover «${m.fullName}»? Se houver histórico financeiro, o estado passará a «Saiu».`,
        confirmText: "Arquivar",
      }))
    ) {
      return;
    }
    setBusy(true);
    setMsg("");
    setNotice("");
    try {
      const response = await adminFetch<unknown>(`/api/admin/members/${m.id}`, {
        method: "DELETE",
      });
      const outcome = removalOutcome(response);
      if (detailId === m.id) closeDetail();
      if (pinned?.row.id === m.id) setPinned(null);
      setNotice(savedMessage(mode, outcome, m.fullName));
      const rowsLeft = outcome === "deleted" ? items.filter((r) => r.id !== m.id).length : items.length;
      await refreshList(pageAfterRemoval(page, rowsLeft));
    } catch (err) {
      showError(err instanceof Error ? err.message : "Erro.");
    } finally {
      setBusy(false);
    }
  }

  async function submitMemberPayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!detailId) return;
    const formEl = e.currentTarget;
    if (!formEl.checkValidity()) {
      formEl.reportValidity();
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const body = buildMemberPaymentBody({
      memberId: detailId,
      euros: payEuros,
      method: payMethod,
      reference: payRef,
      notes: payNotes,
    });
    if (!body) {
      setDrawerError("Indique um valor válido em euros.");
      return;
    }
    if (
      !(await confirm({
        text: `Registar pagamento de ${formatEuroDisplay(body.amountCents)} (${PAYMENT_METHOD_LABEL[payMethod]})? O valor será aplicado às cobranças mais antigas em primeiro lugar.`,
      }))
    ) {
      return;
    }
    setBusy(true);
    setDrawerError("");
    try {
      await adminFetch("/api/admin/charges/pay-member", {
        method: "POST",
        body: JSON.stringify(body),
      });
      await reloadDrawer(detailId);
      await loadMembers();
      setNotice("Pagamento registado.");
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : "Erro no pagamento.");
    } finally {
      setBusy(false);
    }
  }

  function openOverride(c: ChargeRow) {
    setOverrideCharge(c);
    setOverrideEuros(formatCentsAsEuros(c.amountCents));
    setOverrideReason("");
    setDrawerError("");
  }

  async function submitOverride(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!overrideCharge) return;
    const formEl = e.currentTarget;
    if (!formEl.checkValidity()) {
      formEl.reportValidity();
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const parsed = parseEurosToCents(overrideEuros.trim());
    const reason = overrideReason.trim();
    if (!parsed.ok || parsed.value == null || parsed.value < 1) {
      setDrawerError("Valor inválido.");
      return;
    }
    if (!reason) {
      setDrawerError("Indique o motivo da alteração.");
      return;
    }
    setBusy(true);
    setDrawerError("");
    try {
      await adminFetch(`/api/admin/charges/${overrideCharge.id}/override`, {
        method: "PATCH",
        body: JSON.stringify({ amountCents: parsed.value, reason }),
      });
      setOverrideCharge(null);
      if (detailId) await reloadDrawer(detailId);
      setNotice("Valor da cobrança atualizado.");
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : "Erro ao alterar o valor.");
    } finally {
      setBusy(false);
    }
  }

  async function runGenerate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    if (!formEl.checkValidity()) {
      formEl.reportValidity();
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    setBusy(true);
    setGenResult("");
    try {
      const result = await adminFetch<GenerateResult>("/api/admin/charges/generate", {
        method: "POST",
        body: JSON.stringify({ period: genPeriod.trim(), kind: planKind }),
      });
      setGenResult(
        `Período ${result.period}: ${result.created} criada(s), ${result.skipped} ignorada(s) (já existentes ou sem plano compatível).`,
      );
      await loadMembers();
      if (detailId) await reloadDrawer(detailId);
    } catch (err) {
      setGenResult(err instanceof Error ? err.message : "Erro ao gerar.");
    } finally {
      setBusy(false);
    }
  }

  async function onExport(format: "csv" | "pdf") {
    setBusy(true);
    setMsg("");
    try {
      const { truncated } = await adminDownload(
        memberExportPath({
          format,
          type: listType,
          status: statusFilter,
          planId: planFilter,
          search,
          period,
          paymentStatus: paymentFilter,
        }),
        memberExportFallbackName(listType, paymentFilter, period, format),
      );
      const warn = exportTruncatedMessage(truncated);
      setNotice(warn ?? `Exportação ${format.toUpperCase()} descarregada.`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro na exportação.");
    } finally {
      setBusy(false);
    }
  }

  const paymentLabel: Record<NonNullable<MemberListItem["periodPaymentStatus"]>, string> = {
    PAID: "Pago",
    UNPAID: "Em falta",
    PARTIAL: "Parcial",
    WAIVED: "Isento",
    NONE: "Sem cobrança",
  };

  const genLabel = "Gerar quotas do período";
  const genHint = "YYYY-MM para planos mensais ou YYYY para anuais";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-5xl">{title}</h1>
          <p className="mt-2 text-sm text-muted">{subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {mode === "member" && (
            <Button type="button" variant="secondary" onClick={() => setGenOpen(true)}>
              {genLabel}
            </Button>
          )}
          <Button type="button" onClick={openCreate}>
            Novo
          </Button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-md border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-100"
        >
          <span>{notice}</span>
          <button
            type="button"
            className="text-xs text-emerald-100/70 underline hover:text-emerald-50"
            onClick={() => setNotice("")}
          >
            Fechar
          </button>
        </div>
      )}
      {msg && !formOpen && (
        <p role="alert" className="text-sm text-red-200">
          {msg}
        </p>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3 rounded-md border border-line bg-panel p-4">
        <div>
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
                className={`rounded px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition ${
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
        <div>
          <FieldLabel className="text-cream/70" htmlFor="member-period">
            Período
          </FieldLabel>
          <Input
            id="member-period"
            type="month"
            className="mt-1 w-44 border-line-strong bg-ink text-cream"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => onExport("csv")}>
            Exportar CSV
          </Button>
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => onExport("pdf")}>
            Exportar PDF
          </Button>
        </div>
      </div>

      <div className="grid gap-3 rounded-md border border-line bg-panel p-4 md:grid-cols-2 lg:grid-cols-4">
        <div>
          <FieldLabel className="text-cream/70">Pesquisar</FieldLabel>
          <Input
            className="mt-1 border-line-strong bg-ink text-cream"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Nome, email, telefone…"
          />
        </div>
        <div>
          <FieldLabel className="text-cream/70">Estado</FieldLabel>
          <select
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
        <div>
          <FieldLabel className="text-cream/70">Plano</FieldLabel>
          <select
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
        <div className="flex items-end">
          <Button type="button" variant="outline" className="w-full border-line-strong text-cream" onClick={() => loadMembers()}>
            Atualizar lista
          </Button>
        </div>
      </div>

      <AdminListBody
        loading={listLoading}
        empty={!listLoading && !rows.length}
        emptyTitle="Sem registos."
        skeletonRows={8}
        skeletonCols={mode === "member" ? 8 : 7}
      >
      <div className="overflow-x-auto rounded-lg border border-line bg-panel text-cream">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-panel-2 text-xs uppercase tracking-wider text-muted">
            <tr>
              {mode === "member" && <th className="px-3 py-2">N.º Sócio</th>}
              <th className="px-3 py-2">Nome</th>
              <th className="px-3 py-2">Estado</th>
              <th className="px-3 py-2">
                {mode === "athlete" ? "Plano de treino" : "Plano de quota"}
              </th>
              <th className="px-3 py-2">Pagamento</th>
              <th className="px-3 py-2">Em atraso</th>
              <th className="px-3 py-2">Contacto</th>
              <th className="px-3 py-2 text-right">Acções</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr
                key={m.id}
                data-highlighted={flashId === m.id || undefined}
                className={`border-t border-line transition-colors duration-700 hover:bg-row-hover ${
                  flashId === m.id ? "bg-amber-400/15" : ""
                }`}
              >
                {mode === "member" && (
                  <td className="px-3 py-3 font-mono text-xs">{m.memberNumber ?? "—"}</td>
                )}
                <td className="px-3 py-3 font-medium">
                  {m.fullName}
                  {m.registrationDebt && (
                    <span className="ml-2 inline-block rounded-sm border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-100">
                      Inscrição em dívida
                    </span>
                  )}
                  {!!m.modalities?.length && (
                    <p className="mt-0.5 text-xs font-normal text-muted">
                      {m.modalities.map((mod) => mod.name).join(", ")}
                    </p>
                  )}
                  {pinned?.created && pinned.row.id === m.id && (
                    <span className="ml-2 rounded-sm bg-accent/25 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cream/85">
                      Novo
                    </span>
                  )}
                </td>
                <td className="px-3 py-3">
                  <MemberStatusBadge status={m.status} />
                </td>
                <td className="px-3 py-3">
                  {mode === "athlete"
                    ? (m.trainingPlan?.name ?? "—")
                    : (m.membershipPlan?.name ?? "—")}
                </td>
                <td className="px-3 py-3 text-xs">
                  {m.periodPaymentStatus ? paymentLabel[m.periodPaymentStatus] : "—"}
                </td>
                <td className="px-3 py-3">
                  <OverdueBadge count={m.overdueCount} />
                </td>
                <td className="px-3 py-3">{contactCell(m)}</td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap justify-end gap-1">
                    <Button size="sm" variant="outline" onClick={() => openDetail(m.id)}>
                      Detalhe
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => openEdit(m)}>
                      Editar
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => archiveMember(m)}>
                      Arquivar
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </AdminListBody>

      <Pager
        page={page}
        limit={PAGE_SIZE}
        total={total}
        shown={items.length}
        busy={busy}
        onPageChange={(next) => {
          setPinned(null);
          setPage(next);
        }}
      />

      {formOpen && (
        <AdminModal
          title={editingId ? "Editar registo" : "Novo registo"}
          onClose={() => setFormOpen(false)}
          size="xl"
        >
            <form onSubmit={submitForm} className="space-y-3 text-cream" noValidate>
              <FieldLabel htmlFor="member-full-name" required>
                Nome completo
              </FieldLabel>
              <Input
                id="member-full-name"
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                autoComplete="name"
                required
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="member-email">Email</FieldLabel>
                  <Input
                    id="member-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="member-phone">Telefone</FieldLabel>
                  <Input
                    id="member-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="member-nif">NIF</FieldLabel>
                  <Input
                    id="member-nif"
                    inputMode="numeric"
                    autoComplete="off"
                    value={form.nif}
                    onChange={(e) => setForm((f) => ({ ...f, nif: e.target.value }))}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="member-birth">Data de nascimento</FieldLabel>
                  <Input
                    id="member-birth"
                    type="date"
                    value={form.birthDate}
                    onChange={(e) => setForm((f) => ({ ...f, birthDate: e.target.value }))}
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="member-status">Estado</FieldLabel>
                  <select
                    id="member-status"
                    className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                    value={form.status}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, status: e.target.value as MemberStatus }))
                    }
                  >
                    {(Object.keys(MEMBER_STATUS_LABEL) as MemberStatus[]).map((s) => (
                      <option key={s} value={s}>
                        {MEMBER_STATUS_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <FieldLabel htmlFor="member-joined">Data de entrada</FieldLabel>
                  <Input
                    id="member-joined"
                    type="date"
                    value={form.joinedAt}
                    onChange={(e) => setForm((f) => ({ ...f, joinedAt: e.target.value }))}
                  />
                </div>
              </div>

              <KrajeeFileInput
                label="Foto"
                folder="members"
                value={form.photoKey || null}
                onChange={(key) => setForm((f) => ({ ...f, photoKey: key ?? "" }))}
                preview="square"
                hint="JPEG, PNG, WebP ou AVIF. Máximo 10 MB."
              />
              <FieldLabel htmlFor="member-address">Morada</FieldLabel>
              <Textarea
                id="member-address"
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                rows={2}
              />
              <div>
                <FieldLabel htmlFor="member-cc">N.º Cartão de Cidadão</FieldLabel>
                <p className="mb-1 text-xs text-muted">Opcional</p>
                <Input
                  id="member-cc"
                  value={form.citizenCardNumber}
                  onChange={(e) => setForm((f) => ({ ...f, citizenCardNumber: e.target.value }))}
                  autoComplete="off"
                />
              </div>
              <div>
                <FieldLabel>Modalidades</FieldLabel>
                <div className="mt-2 flex flex-wrap gap-2">
                  {modalityOptions.map((mod) => {
                    const checked = form.modalityIds.includes(mod.id);
                    return (
                      <label
                        key={mod.id}
                        className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-xs ${
                          checked
                            ? "border-accent bg-accent/20 text-cream"
                            : "border-line-strong text-cream/75"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="accent-accent"
                          checked={checked}
                          onChange={() =>
                            setForm((f) => ({
                              ...f,
                              modalityIds: toggleModalityId(f.modalityIds, mod.id),
                            }))
                          }
                        />
                        {mod.name}
                      </label>
                    );
                  })}
                  {!modalityOptions.length && (
                    <p className="text-xs text-muted">Sem modalidades publicadas.</p>
                  )}
                </div>
              </div>

              {mode === "athlete" && (
                <>
                  <FieldLabel htmlFor="member-training-plan" required={form.isAthlete}>
                    Plano de treino
                  </FieldLabel>
                  <select
                    id="member-training-plan"
                    className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                    value={form.trainingPlanId}
                    onChange={(e) => setForm((f) => ({ ...f, trainingPlanId: e.target.value }))}
                    required={form.isAthlete}
                  >
                    <option value="">Selecionar</option>
                    {planOptions("TRAINING")}
                  </select>
                  {membershipEnabled && (
                    <div className="space-y-2 rounded-md border border-line p-3">
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={form.isMember}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, isMember: e.target.checked }))
                          }
                        />
                        Também é sócio do clube
                      </label>
                      {form.isMember && (
                        <>
                          <FieldLabel htmlFor="member-number-athlete" required>
                            Número de sócio
                          </FieldLabel>
                          <Input
                            id="member-number-athlete"
                            value={form.memberNumber}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, memberNumber: e.target.value }))
                            }
                            required
                          />
                          <FieldLabel htmlFor="member-quota-athlete">Plano de quota</FieldLabel>
                          <select
                            id="member-quota-athlete"
                            className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                            value={form.membershipPlanId}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, membershipPlanId: e.target.value }))
                            }
                          >
                            <option value="">Selecionar</option>
                            {planOptions("MEMBERSHIP")}
                          </select>
                        </>
                      )}
                    </div>
                  )}
                </>
              )}

              {mode === "member" && (
                <>
                  <FieldLabel htmlFor="member-number" required>
                    Número de sócio
                  </FieldLabel>
                  <Input
                    id="member-number"
                    value={form.memberNumber}
                    onChange={(e) => setForm((f) => ({ ...f, memberNumber: e.target.value }))}
                    required
                  />
                  <FieldLabel htmlFor="member-quota-plan" required>
                    Plano de quota
                  </FieldLabel>
                  <select
                    id="member-quota-plan"
                    className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                    value={form.membershipPlanId}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, membershipPlanId: e.target.value }))
                    }
                    required
                  >
                    <option value="">Selecionar</option>
                    {planOptions("MEMBERSHIP")}
                  </select>
                  {paymentsEnabled && (
                    <div className="space-y-2 rounded-md border border-line p-3">
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={form.isAthlete}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, isAthlete: e.target.checked }))
                          }
                        />
                        Também é atleta (mensalidades)
                      </label>
                      {form.isAthlete && (
                        <>
                          <FieldLabel htmlFor="member-training-as-athlete">Plano de treino</FieldLabel>
                          <select
                            id="member-training-as-athlete"
                            className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                            value={form.trainingPlanId}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, trainingPlanId: e.target.value }))
                            }
                          >
                            <option value="">Selecionar</option>
                            {planOptions("TRAINING")}
                          </select>
                        </>
                      )}
                    </div>
                  )}
                </>
              )}

              <FieldLabel htmlFor="member-notes">Notas internas</FieldLabel>
              <Textarea
                id="member-notes"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                rows={2}
              />

              <div className="rounded-md border border-line">
                <button
                  type="button"
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-sm font-medium"
                  onClick={() => setForm((f) => ({ ...f, showGuardian: !f.showGuardian }))}
                >
                  Encarregado de educação
                  <span className="text-muted">{form.showGuardian ? "−" : "+"}</span>
                </button>
                {form.showGuardian && (
                  <div className="space-y-2 border-t border-line p-3">
                    <FieldLabel htmlFor="guardian-name">Nome</FieldLabel>
                    <Input
                      id="guardian-name"
                      autoComplete="name"
                      value={form.guardianName}
                      onChange={(e) => setForm((f) => ({ ...f, guardianName: e.target.value }))}
                    />
                    <FieldLabel htmlFor="guardian-phone">Telefone</FieldLabel>
                    <Input
                      id="guardian-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={form.guardianPhone}
                      onChange={(e) => setForm((f) => ({ ...f, guardianPhone: e.target.value }))}
                    />
                    <FieldLabel htmlFor="guardian-email">Email</FieldLabel>
                    <Input
                      id="guardian-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={form.guardianEmail}
                      onChange={(e) => setForm((f) => ({ ...f, guardianEmail: e.target.value }))}
                    />
                  </div>
                )}
              </div>

              <FormFooter busy={busy} editing={Boolean(editingId)} onCancel={() => setFormOpen(false)} />
              {msg && formOpen && (
                <p role="alert" className="text-sm text-cream/85">
                  {msg}
                </p>
              )}
            </form>
        </AdminModal>
      )}

      {detailId && detail && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/50">
          <aside className="flex h-full w-full max-w-md flex-col border-l border-line bg-panel text-cream shadow-xl">
            <div className="flex items-center justify-between border-b border-line p-4">
              <h2 className="font-display text-2xl">{detail.fullName}</h2>
              <button
                type="button"
                aria-label="Fechar"
                title="Fechar"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-white/5 hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                onClick={closeDetail}
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
              {drawerError && (
                <p
                  role="alert"
                  className="rounded-md border border-red-400/40 bg-red-500/10 p-2 text-sm text-red-200"
                >
                  {drawerError}
                </p>
              )}
              <div
                role="tablist"
                aria-label="Secções do registo"
                className="flex gap-1 rounded-md border border-line bg-ink p-1"
              >
                {(
                  [
                    ["summary", "Resumo"],
                    ["history", "Histórico completo"],
                  ] as const
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={drawerTab === tab}
                    className={`flex-1 rounded px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition ${
                      drawerTab === tab
                        ? "bg-accent text-white"
                        : "text-muted hover:bg-white/5 hover:text-cream"
                    }`}
                    onClick={() => selectDrawerTab(tab)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {drawerTab === "history" ? (
                <HistoryTimeline
                  entries={history}
                  loading={historyLoading}
                  error={historyError}
                  onRetry={() => detailId && void loadHistory(detailId)}
                />
              ) : (
              <>
              <DetailMeta
                detail={detail}
                mode={mode}
                debtCents={detailDebtCents}
                missingPriceGroup={detailMissingPriceGroup}
              />
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted">
                  Cobranças em dívida
                </p>
                <ul className="space-y-2">
                  {openDetailCharges.map((c) => (
                    <li
                      key={c.id}
                      className="rounded-md border border-line bg-ink p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">{chargeRowLabel(c.kind, c.period)}</span>
                        <div className="flex flex-wrap items-center gap-2">
                          {c.amountOverridden && (
                            <span className="rounded-sm border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-100">
                              Valor ajustado
                            </span>
                          )}
                          <ChargeStatusBadge status={c.status} isOverdue={c.isOverdue} />
                        </div>
                      </div>
                      <p className="text-xs text-muted">
                        Sugerido {formatEuroDisplay(c.suggestedAmountCents)} · em dívida{" "}
                        <strong className="text-cream/80">
                          {formatEuroDisplay(c.remainingCents)}
                        </strong>
                        {c.amountCents !== c.suggestedAmountCents && (
                          <>
                            {" "}
                            (cobrança {formatEuroDisplay(c.amountCents)})
                          </>
                        )}
                      </p>
                      {c.amountPendingConfirmation && (
                        <p className="text-xs text-amber-200/90">
                          Valor a confirmar com o treinador
                        </p>
                      )}
                      <p className="text-xs text-muted">Vence a {formatDatePt(c.dueDate)}</p>
                      {c.overrideReason && (
                        <p className="mt-1 text-xs text-cream/70">{c.overrideReason}</p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(c.status === "PENDING" || c.status === "PARTIAL") &&
                          c.remainingCents > 0 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() =>
                                setPayEuros(formatCentsAsEuros(c.remainingCents))
                              }
                            >
                              Usar {formatEuroDisplay(c.remainingCents)}
                            </Button>
                          )}
                        {c.status !== "PAID" && c.status !== "WAIVED" && c.paidCents === 0 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={busy}
                            onClick={() => openOverride(c)}
                          >
                            Editar valor
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                  {!openDetailCharges.length && (
                    <li className="text-muted">Sem cobranças pendentes.</li>
                  )}
                </ul>
              </div>
              {detailDebtCents > 0 && (
                <form onSubmit={submitMemberPayment} className="space-y-2 rounded-md border border-line bg-ink p-3">
                  <p className="text-xs font-semibold uppercase tracking-widest text-muted">
                    Registar pagamento
                  </p>
                  <div>
                    <FieldLabel htmlFor="member-pay-amount" required>
                      Valor
                    </FieldLabel>
                    <EuroInput
                      id="member-pay-amount"
                      value={payEuros}
                      onChange={(next) => {
                        const parsed = parseEurosToCents(next);
                        if (
                          parsed.ok &&
                          parsed.value != null &&
                          detailDebtCents > 0 &&
                          parsed.value > detailDebtCents
                        ) {
                          setPayEuros(formatCentsAsEuros(detailDebtCents));
                          return;
                        }
                        setPayEuros(next);
                      }}
                      required
                      className="border-line-strong bg-field text-cream"
                    />
                    <p className="mt-1 text-xs text-muted">
                      Total em dívida: {formatEuroDisplay(detailDebtCents)}. Máximo{" "}
                      {formatEuroDisplay(detailDebtCents)}. Pagamentos parciais são permitidos.
                    </p>
                  </div>
                  <div>
                    <FieldLabel>Método</FieldLabel>
                    <select
                      className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 sm:h-9"
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                    >
                      {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((m) => (
                        <option key={m} value={m}>
                          {PAYMENT_METHOD_LABEL[m]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <FieldLabel>Referência (opcional)</FieldLabel>
                    <Input
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      className="border-line-strong bg-field text-cream"
                    />
                  </div>
                  <div>
                    <FieldLabel>Notas (opcional)</FieldLabel>
                    <Textarea
                      value={payNotes}
                      onChange={(e) => setPayNotes(e.target.value)}
                      rows={2}
                      className="border-line-strong bg-field text-cream"
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={busy}>
                    Registar pagamento
                  </Button>
                </form>
              )}
              <MemberDetailRecentPayments recentPayments={detail.recentPayments} />
              </>
              )}
              <div className="flex flex-wrap gap-2 pt-2">
                <Button size="sm" variant="secondary" onClick={() => openEdit(detail)}>
                  Editar
                </Button>
                <Button size="sm" variant="destructive" onClick={() => archiveMember(detail)}>
                  Arquivar
                </Button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {overrideCharge && (
        <AdminModal
          title="Editar valor"
          error={drawerError || undefined}
          onClose={() => setOverrideCharge(null)}
        >
            <form onSubmit={submitOverride} className="space-y-3 text-cream">
              <p className="text-sm text-muted">
                {chargeRowLabel(overrideCharge.kind, overrideCharge.period)} · sugerido{" "}
                {formatEuroDisplay(overrideCharge.suggestedAmountCents)}
              </p>
              <FieldLabel htmlFor="override-amount" required>
                Novo valor
              </FieldLabel>
              <EuroInput
                id="override-amount"
                value={overrideEuros}
                onChange={setOverrideEuros}
                required
              />
              <FieldLabel htmlFor="override-reason" required>
                Motivo
              </FieldLabel>
              <Textarea
                id="override-reason"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                rows={3}
                required
              />
              <div className="flex gap-2">
                <Button type="submit" disabled={busy}>
                  Guardar
                </Button>
                <Button type="button" variant="outline" onClick={() => setOverrideCharge(null)}>
                  Cancelar
                </Button>
              </div>
            </form>
        </AdminModal>
      )}

      {genOpen && mode === "member" && (
        <AdminModal title={genLabel} onClose={() => setGenOpen(false)}>
            <form onSubmit={runGenerate} className="space-y-3 text-cream">
              <p className="text-sm text-muted">{genHint}</p>
              <FieldLabel htmlFor="member-gen-period" required>
                Período
              </FieldLabel>
              <Input
                id="member-gen-period"
                value={genPeriod}
                onChange={(e) => setGenPeriod(e.target.value)}
                required
                placeholder="2026 ou 2026-03"
              />
              <div className="flex gap-2">
                <Button type="submit" disabled={busy}>
                  {busy ? "A gerar..." : "Gerar"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setGenOpen(false)}>
                  Cancelar
                </Button>
              </div>
              {genResult && <p className="text-sm text-cream/85">{genResult}</p>}
            </form>
        </AdminModal>
      )}
    </div>
  );
}

function FormFooter({
  busy,
  editing,
  onCancel,
}: {
  busy: boolean;
  editing: boolean;
  onCancel: () => void;
}) {
  return (
    <div className="flex gap-2 pt-2">
      <Button type="submit" disabled={busy}>
        {busy ? "A guardar..." : editing ? "Guardar" : "Criar"}
      </Button>
      <Button type="button" variant="outline" onClick={onCancel}>
        Cancelar
      </Button>
    </div>
  );
}

/** Exported for tests: drawer must tolerate a non-array recentPayments payload. */
export function MemberDetailRecentPayments({ recentPayments }: { recentPayments?: unknown }) {
  const payments = asDetailList<RawPayment>(recentPayments);
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted">
        Pagamentos recentes
      </p>
      <ul className="space-y-2">
        {payments.map((p) => (
          <li key={p.id} className="rounded-md border border-line bg-ink p-3">
            <p className="font-medium">
              {formatCentsAsEuros(p.amountCents)} € · {PAYMENT_METHOD_LABEL[p.method]}
            </p>
            <p className="text-xs text-muted">
              {formatDatePt(p.paidAt.slice(0, 10))}
              {p.reference ? ` · ref. ${p.reference}` : ""}
            </p>
          </li>
        ))}
        {!payments.length && <li className="text-muted">Sem pagamentos.</li>}
      </ul>
    </div>
  );
}

function DetailMeta({
  detail,
  mode,
  debtCents,
  missingPriceGroup,
}: {
  detail: MemberDetail;
  mode: MembersGridMode;
  debtCents: number;
  missingPriceGroup: boolean;
}) {
  return (
    <DetailBlock>
      {detail.photoKey && mediaUrl(detail.photoKey) && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={mediaUrl(detail.photoKey) ?? ""}
          alt=""
          className="h-24 w-24 rounded-md border border-line object-cover"
        />
      )}
      <MemberStatusBadge status={detail.status} />
      {!!detail.modalities?.length && (
        <p className="text-cream/70">
          Modalidades: {detail.modalities.map((mod) => mod.name).join(", ")}
        </p>
      )}
      {missingPriceGroup && (
        <p className="text-sm text-amber-200/90">
          Uma ou mais modalidades deste atleta não têm grupo de preços definido. As mensalidades
          automáticas podem ficar incorrectas até configurar em Definições → Pagamentos.
        </p>
      )}
      {debtCents > 0 && (
        <p className="text-cream">
          Em dívida: <strong>{formatEuroDisplay(debtCents)}</strong>
        </p>
      )}
      {detail.periodPaymentStatus && (
        <p className="text-cream/70">
          Pagamento {detail.period ?? ""}:{" "}
          {{
            PAID: "Pago",
            UNPAID: "Em falta",
            PARTIAL: "Parcial",
            WAIVED: "Isento",
            NONE: "Sem cobrança",
          }[detail.periodPaymentStatus]}
        </p>
      )}
      {mode === "member" && detail.memberNumber && (
        <p className="text-cream/70">N.º sócio: {detail.memberNumber}</p>
      )}
      <p className="text-cream/70">
        {mode === "athlete"
          ? `Plano: ${detail.trainingPlan?.name ?? "—"}`
          : `Quota: ${detail.membershipPlan?.name ?? "—"}`}
      </p>
      <OverdueBadge count={detail.overdueCount} />
      {detail.email && (
        <p>
          <a className="text-accent-bright underline" href={`mailto:${detail.email}`}>
            {detail.email}
          </a>
        </p>
      )}
      {detail.phone && <p>{detail.phone}</p>}
      {detail.nif && <p className="text-muted">NIF: {detail.nif}</p>}
      {detail.address && <p className="text-muted">Morada: {detail.address}</p>}
      {detail.citizenCardNumber && (
        <p className="text-muted">
          N.º Cartão de Cidadão: {detail.citizenCardNumber}{" "}
          <span className="text-xs">(Opcional)</span>
        </p>
      )}
      {detail.joinedAt && (
        <p className="text-muted">Entrada: {formatDatePt(detail.joinedAt.slice(0, 10))}</p>
      )}
      {detail.notes && (
        <p className="whitespace-pre-wrap rounded-md border border-line bg-ink p-2 text-cream/80">
          {detail.notes}
        </p>
      )}
    </DetailBlock>
  );
}

function HistoryTimeline({
  entries,
  loading,
  error,
  onRetry,
}: {
  entries: MemberHistoryEntry[] | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
}) {
  if (error) {
    return (
      <div role="alert" className="space-y-2 rounded-md border border-red-400/40 bg-red-500/10 p-3 text-red-200">
        <p>{error}</p>
        <Button size="sm" variant="outline" className="border-line-strong text-cream" onClick={onRetry}>
          Tentar novamente
        </Button>
      </div>
    );
  }
  if (loading && !entries) {
    return <p className="text-muted">A carregar o histórico…</p>;
  }
  if (!entries || entries.length === 0) {
    return <p className="text-muted">Sem eventos registados para este registo.</p>;
  }
  return (
    <ol aria-label="Histórico completo" className="relative space-y-3 border-l border-line pl-4">
      {entries.map((e) => {
        const amount = historyAmountLabel(e);
        return (
          <li key={e.id} className="relative">
            <span
              aria-hidden
              className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border border-cream/30 bg-panel"
            />
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
              <time dateTime={e.timestamp}>{formatHistoryDateTime(e.timestamp)}</time>
              <span
                className={`rounded-sm border px-1.5 py-0.5 font-semibold uppercase tracking-wider ${historyBadgeClass(e.type)}`}
              >
                {historyTypeLabel(e.type)}
              </span>
            </div>
            <div className="mt-1 flex items-start justify-between gap-3">
              <p className="font-medium text-cream/90">{e.title}</p>
              {amount && (
                <span
                  className={`shrink-0 font-mono text-xs ${
                    e.type === "PAYMENT_VOIDED" ? "text-red-300" : "text-cream/80"
                  }`}
                >
                  {amount}
                </span>
              )}
            </div>
            {e.detail && <p className="text-xs text-muted">{e.detail}</p>}
          </li>
        );
      })}
    </ol>
  );
}

function DetailBlock({ children }: { children: ReactNode }) {
  return <div className="space-y-1">{children}</div>;
}