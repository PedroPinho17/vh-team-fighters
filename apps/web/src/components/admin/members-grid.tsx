"use client";

import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  formatCentsAsEuros,
  INVALID_NIF_MESSAGE,
  INVALID_PHONE_MESSAGE,
  isValidPhone,
  isValidPtNif,
  normalizePhone,
  normalizePtNif,
  parseEurosToCents,
  plural,
} from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { authClient } from "@/lib/auth-client";
import { isSuperAdmin } from "@/lib/roles";
import { SelectAllNone } from "@/components/admin/select-all-none";
import { allOptionsSelected, selectAllKeepingUnlisted } from "@/lib/bulk-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { AdminDrawer } from "@/components/admin/admin-drawer";
import { MemberAvatar } from "@/components/admin/member-avatar";
import { TrainingPlanSelect, useTrainingPlans } from "@/components/admin/training-plan-select";
import { SendNotificationModal } from "@/components/admin/send-notification-modal";
import {
  PermanentDeleteMemberDialog,
  type PermanentDeleteTarget,
} from "@/components/admin/permanent-delete-member-dialog";
import { AnonymiseMemberDialog, type AnonymiseTarget } from "@/components/admin/anonymise-member-dialog";
import { MemberPrivacyPanel } from "@/components/admin/member-privacy-panel";
import type { PersonRef } from "@/lib/notifications";
import { AdminFilters } from "@/components/admin/admin-filters";
import { ResponsiveTable, type ResponsiveColumn } from "@/components/admin/responsive-table";
import { EuroInput } from "@/components/ui/euro-input";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { DateField } from "@/components/ui/date-field";
import { MonthField } from "@/components/ui/month-field";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { clearAdminFormDraft, useAdminFormDraft } from "@/hooks/use-admin-form-draft";
import { ADMIN_DISCARD_CONFIRM } from "@/lib/admin-feedback";
import { shouldHandleRowDoubleClick } from "@/lib/admin-row-dblclick";
import { focusFirstInvalidField, isPlausibleEmail, normalizeTextInput } from "@/lib/form-ux";
import { routeApiErrors, useFieldErrors, type ApiFieldRule } from "@/hooks/use-field-errors";
import { Textarea } from "@/components/ui/textarea";
import { KrajeeFileInput } from "@/components/krajee-file-input";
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
  generatePeriodError,
} from "@/lib/billing-ui";
import { ANTI_AUTOFILL_FORM, ANTI_AUTOFILL_INPUT } from "@/lib/anti-autofill";
import { Pager } from "@/components/admin/pager";
import { ImportAthletesModal } from "@/components/admin/import-athletes-modal";
import { NewAthleteModal, type NewAthleteOutcome } from "@/components/admin/new-athlete-modal";
import { RegistrationBadge, RegistrationDebtBadge } from "@/components/admin/registration-badge";
import {
  MODALITY_CHANGE_HINT,
  REACTIVATE_CONFIRM_TEXT,
  monthlyOverrideCents,
} from "@/lib/new-athlete";
import {
  type MemberRegistration,
  canMarkLegacy,
  canUndoLegacy,
} from "@/lib/registrations";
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
  initialMemberStatusFromUrl,
  memberEstadoEmptyTitle,
  memberExportFallbackName,
  memberExportPath,
  memberListQuery,
  pageAfterRemoval,
  removalOutcome,
  savedMessage,
  syncMemberEstadoInUrl,
  toggleModalityId,
  withHighlightedRow,
} from "@/lib/members-list";

const PAGE_SIZE = 50;
/** Charges loaded for the detail drawer (API returns newest due date first). */
const DRAWER_CHARGES_LIMIT = 50;

type AdminModality = Modality & { priceGroupId?: string | null };

type DrawerTab = "summary" | "history" | "privacy";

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
  /** Publication consent (RGPD): date, who gave it and as what. */
  publicationConsentAt?: string | null;
  publicationConsentBy?: string | null;
  publicationConsentRole?: "SELF" | "GUARDIAN" | null;
  /** Set once the athlete was anonymised (no personal data left). */
  anonymisedAt?: string | null;
  /** Monthly fee typed by hand; null = from the modalities. */
  monthlyFeeCents?: number | null;
  /** Module «plans» only (absent while the module is off). */
  trainingPlanId?: string | null;
  /** Registration (inscrição) status, for athletes while payments is on. */
  registration?: MemberRegistration | null;
  recentCharges?: unknown;
  recentPayments?: unknown;
};

/** Leaving / pausing stops future fees; coming back charges only this month. */
export function statusChangeConfirmText(
  from: MemberStatus,
  to: MemberStatus,
  isAthlete: boolean,
): string | null {
  if (!isAthlete || from === to) return null;
  if (to === "ACTIVE") return REACTIVATE_CONFIRM_TEXT;
  if (from === "ACTIVE") {
    return "Deixam de ser criadas mensalidades a partir do próximo mês. As cobranças em dívida mantêm-se.";
  }
  return null;
}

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
  /** Athletes: monthly fee typed by hand (empty = from the modalities). */
  monthlyFeeEuros: string;
  /** Athletes, module «plans» only: optional training plan ("" = none). */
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

const MEMBER_EMAIL_MESSAGE = "Email inválido. Exemplo: nome@clube.pt.";

/** API messages shown under a field of the athlete / member form. */
const MEMBER_API_FIELDS: readonly ApiFieldRule[] = [
  ["nif", /NIF/],
  ["memberNumber", /número de sócio/i],
  ["modalityIds", /modalidade/i],
];

/**
 * Athlete / member form: checks before sending, one pt-PT message per field
 * (docs/ux-checklist.md §2). The API validates again.
 */
export function validateMemberForm(
  form: Pick<
    MemberForm,
    | "fullName" | "email" | "phone" | "nif" | "isAthlete" | "isMember" | "modalityIds"
    | "monthlyFeeEuros" | "memberNumber" | "membershipPlanId" | "showGuardian"
    | "guardianPhone" | "guardianEmail"
  >,
  opts: { mode: MembersGridMode; membershipEnabled: boolean },
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.fullName.trim()) errors.fullName = "Indica o nome completo.";
  if (form.email.trim() && !isPlausibleEmail(form.email)) errors.email = MEMBER_EMAIL_MESSAGE;
  if (form.phone.trim() && !isValidPhone(form.phone)) errors.phone = INVALID_PHONE_MESSAGE;
  if (form.nif.trim() && !isValidPtNif(form.nif)) errors.nif = INVALID_NIF_MESSAGE;
  if (form.isAthlete && !form.modalityIds.length) errors.modalityIds = "Escolhe pelo menos uma modalidade.";
  if (form.isAthlete && form.monthlyFeeEuros.trim()) {
    const cents = monthlyOverrideCents(form.monthlyFeeEuros);
    if (cents == null || cents < 1) errors.monthlyFee = "Indica uma mensalidade válida ou deixa o campo vazio.";
  }
  // Only required where the field is shown (the API itself accepts no number).
  const memberNumberShown = opts.mode === "member" || opts.membershipEnabled;
  if (form.isMember && memberNumberShown && !form.memberNumber.trim()) {
    errors.memberNumber = "Indica o número de sócio.";
  }
  if (opts.mode === "member" && form.isMember && !form.membershipPlanId) {
    errors.membershipPlanId = "Seleciona um plano de quota.";
  }
  if (form.showGuardian && form.guardianPhone.trim() && !isValidPhone(form.guardianPhone)) {
    errors.guardianPhone = INVALID_PHONE_MESSAGE;
  }
  if (form.showGuardian && form.guardianEmail.trim() && !isPlausibleEmail(form.guardianEmail)) {
    errors.guardianEmail = MEMBER_EMAIL_MESSAGE;
  }
  return errors;
}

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
    monthlyFeeEuros: "",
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
    monthlyFeeEuros: m.monthlyFeeCents != null ? formatCentsAsEuros(m.monthlyFeeCents) : "",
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
  emailRemindersEnabled = false,
  plansEnabled = false,
}: {
  mode: MembersGridMode;
  title: string;
  subtitle: string;
  paymentsEnabled: boolean;
  membershipEnabled: boolean;
  /** Module «Lembretes por email»: the email channel of «Enviar notificação» needs it. */
  emailRemindersEnabled?: boolean;
  /** Module «plans»: athletes get an optional training plan. */
  plansEnabled?: boolean;
}) {
  const planKind: PlanKind = mode === "athlete" ? "TRAINING" : "MEMBERSHIP";
  const listType = mode;
  const { data: session } = authClient.useSession();
  const canPermanentDelete =
    mode === "athlete" && isSuperAdmin((session?.user as { role?: string } | undefined)?.role);
  const [permanentDelete, setPermanentDelete] = useState<PermanentDeleteTarget | null>(null);
  const [anonymise, setAnonymise] = useState<AnonymiseTarget | null>(null);
  const [newAthleteOpen, setNewAthleteOpen] = useState(false);
  const [importAthletesOpen, setImportAthletesOpen] = useState(false);
  /** «Enviar notificação» (athletes only); a person when opened from the drawer. */
  const [notify, setNotify] = useState<{ preselected?: PersonRef[] } | null>(null);
  const canNotify = mode === "athlete" && paymentsEnabled;
  /** Training plans exist only with «plans» (and «payments») on. */
  const withPlans = plansEnabled && paymentsEnabled;
  const trainingPlans = useTrainingPlans(withPlans && mode === "athlete");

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
  const memberErrors = useFieldErrors("member");
  const formRef = useRef<HTMLFormElement>(null);
  /** Change one field and drop its error. */
  const setField = (name: string, patch: Partial<MemberForm>) => {
    memberErrors.clear(name);
    setForm((f) => ({ ...f, ...patch }));
  };
  /** Member being edited (for its current plans, which may since have been deactivated). */
  const [editingDetail, setEditingDetail] = useState<MemberDetail | null>(null);
  const { dirty: memberFormDirty, markClean: markMemberFormClean } = useDirtyState(form);
  useUnsavedChangesWarning(memberFormDirty && formOpen, busy);
  useAdminFormDraft({
    screen: mode === "athlete" ? "members-athlete" : "members-member",
    draftId: formOpen ? (editingId ?? "new") : null,
    value: form,
    dirty: memberFormDirty,
    onRestore: (draft) => setForm(draft),
  });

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

  /** Quota plans for the filter (athletes have no plan: their fee comes from modalities). */
  const activePlans = useMemo(
    () => plans.filter((p) => p.active && p.kind === "MEMBERSHIP"),
    [plans],
  );

  /** Active quota plans, plus the edited member's current plan if it is now inactive. */
  function planOptions() {
    return planSelectOptions(
      plans.filter((p) => p.kind === "MEMBERSHIP" && p.active),
      editingDetail?.membershipPlan,
    ).map((o) => (
      <option key={o.id} value={o.id} disabled={o.disabled}>
        {o.label}
      </option>
    ));
  }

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

  // «Ver atleta» links from other pages: /admin/atletas?registo=<id> opens the detail.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("registo");
    if (id) openDetail(id);
    // Only on the first render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep ?estado= in sync for Atletas (refresh / shared links).
  useEffect(() => {
    if (mode !== "athlete") return;
    syncMemberEstadoInUrl(statusFilter);
  }, [mode, statusFilter]);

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

  /** Errors go inside the drawer while it is open, otherwise to the page message. */
  function showError(message: string) {
    if (detailId) setDrawerError(message);
    else setMsg(message);
  }

  async function closeMemberForm() {
    if (memberFormDirty && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    const screen = mode === "athlete" ? "members-athlete" : "members-member";
    clearAdminFormDraft(screen, editingId ?? "new");
    setFormOpen(false);
    setEditingId(null);
    setEditingDetail(null);
  }

  function openCreate() {
    if (mode === "athlete") {
      setMsg("");
      setNewAthleteOpen(true);
      return;
    }
    const next = emptyForm(mode);
    setEditingId(null);
    setEditingDetail(null);
    setForm(next);
    markMemberFormClean(next);
    memberErrors.reset();
    setFormOpen(true);
    setMsg("");
  }

  async function openEdit(m: MemberListItem) {
    if (formOpen && memberFormDirty && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    setEditingId(m.id);
    adminFetch<MemberDetail>(`/api/admin/members/${m.id}`)
      .then((d) => {
        const next = memberToForm(d);
        setEditingDetail(d);
        setForm(next);
        markMemberFormClean(next);
        memberErrors.reset();
        setFormOpen(true);
        setMsg("");
      })
      .catch((err) => showError(err instanceof Error ? err.message : "Erro"));
  }

  function buildMemberBody() {
    const body: Record<string, unknown> = {
      fullName: form.fullName.trim(),
      email: normalizeTextInput(form.email, "email") || null,
      phone: normalizePhone(form.phone) ?? (form.phone.trim() || null),
      nif: normalizePtNif(form.nif),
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
      guardianPhone: form.showGuardian
        ? normalizePhone(form.guardianPhone) ?? (form.guardianPhone.trim() || null)
        : null,
      guardianEmail: form.showGuardian
        ? normalizeTextInput(form.guardianEmail, "email") || null
        : null,
    };
    if (form.isAthlete && paymentsEnabled) {
      body.monthlyFeeCents = monthlyOverrideCents(form.monthlyFeeEuros);
    }
    // Plan fields only with the module on: the API refuses them otherwise (stored plans stay).
    if (form.isAthlete && withPlans) body.trainingPlanId = form.trainingPlanId || null;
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
    setMsg("");
    if (memberErrors.show(validateMemberForm(form, { mode, membershipEnabled }), formEl)) return;
    if (!formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    if (editingId && editingDetail) {
      const warning = statusChangeConfirmText(editingDetail.status, form.status, form.isAthlete);
      if (warning && !(await confirm({ title: "Alterar o estado?", text: warning, confirmText: "Confirmar" }))) {
        return;
      }
    }
    setBusy(true);
    setMsg("");
    setNotice("");
    try {
      const body = buildMemberBody();
      const fullName = String(body.fullName);
      const draftScreen = mode === "athlete" ? "members-athlete" : "members-member";
      if (editingId) {
        const id = editingId;
        await adminFetch(`/api/admin/members/${id}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        setNotice(savedMessage(mode, "updated", fullName));
        clearAdminFormDraft(draftScreen, id);
        markMemberFormClean(form);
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
        clearAdminFormDraft(draftScreen, "new");
        markMemberFormClean(form);
        setFormOpen(false);
        setEditingId(null);
        setEditingDetail(null);
        // Back to the first page; the new record is pinned there even if, sorted by
        // name or filtered, it would live elsewhere.
        await Promise.all([refreshList(1), highlightMember(created.id, true)]);
      }
      if (detailId) await reloadDrawer(detailId);
    } catch (err) {
      const routed = routeApiErrors(err, MEMBER_API_FIELDS, "Erro ao guardar.");
      memberErrors.show(routed.fields, formRef.current);
      setMsg(routed.form);
    } finally {
      setBusy(false);
    }
  }

  async function onNewAthleteDone(outcome: NewAthleteOutcome) {
    setNewAthleteOpen(false);
    setMsg("");
    if (outcome.kind === "reactivated") {
      setNotice(`${outcome.fullName} voltou a estar ativo. Foi cobrada apenas a mensalidade deste mês.`);
      await Promise.all([refreshList(), highlightMember(outcome.memberId, false)]);
      return;
    }
    setNotice(savedMessage(mode, "created", outcome.fullName));
    await Promise.all([refreshList(1), highlightMember(outcome.memberId, true)]);
  }

  /** «Marcar como anterior à app» / «Anular» on the registration of the open athlete. */
  async function changeRegistration(action: "legacy" | "undo") {
    if (!detail) return;
    const legacy = action === "legacy";
    const ok = legacy
      ? await confirm({
          title: "Marcar como anterior à app?",
          text: `A inscrição de ${detail.fullName} passa a não ser cobrada. Não é registado nenhum pagamento.`,
          confirmText: "Marcar",
        })
      : await confirmDanger({
          title: "Anular «anterior à app»?",
          text: `A inscrição de ${detail.fullName} volta a ficar por pagar, com o valor definido nas Definições.`,
          confirmText: "Anular",
        });
    if (!ok) return;
    setBusy(true);
    setDrawerError("");
    try {
      await adminFetch(`/api/admin/registrations/${encodeURIComponent(detail.id)}/legacy`, {
        method: legacy ? "POST" : "DELETE",
      });
      await reloadDrawer(detail.id);
      await loadMembers();
      setNotice(legacy ? "Inscrição marcada como anterior à app." : "Inscrição volta a estar por pagar.");
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : "Não foi possível alterar a inscrição.");
    } finally {
      setBusy(false);
    }
  }

  async function onAnonymised(fullName: string) {
    setAnonymise(null);
    setNotice(`«${fullName}» foi anonimizado.`);
    if (detailId) await reloadDrawer(detailId);
    await refreshList(page);
  }

  async function onPermanentDeleted(fullName: string) {
    setPermanentDelete(null);
    closeDetail();
    setNotice(savedMessage(mode, "permanentlyDeleted", fullName));
    const nextPage = pageAfterRemoval(page, items.length - 1);
    await refreshList(nextPage);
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
    setDrawerError("");
    memberErrors.reset();
    const body = buildMemberPaymentBody({
      memberId: detailId,
      euros: payEuros,
      method: payMethod,
      reference: payRef,
      notes: payNotes,
    });
    if (!body) {
      memberErrors.show({ drawerPayAmount: "Indica um valor válido em euros." }, formEl);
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
    memberErrors.reset();
    setOverrideCharge(c);
    setOverrideEuros(formatCentsAsEuros(c.amountCents));
    setOverrideReason("");
    setDrawerError("");
  }

  async function submitOverride(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!overrideCharge) return;
    const formEl = e.currentTarget;
    setDrawerError("");
    const parsed = parseEurosToCents(overrideEuros.trim());
    const reason = overrideReason.trim();
    const overrideErrors: Record<string, string> = {};
    if (!parsed.ok || parsed.value == null || parsed.value < 1) {
      overrideErrors.overrideAmount = "Valor inválido. Indica euros (por exemplo, 30,00).";
    }
    if (!reason) overrideErrors.overrideReason = "Indica o motivo da alteração.";
    if (memberErrors.show(overrideErrors, formEl) || !parsed.ok || parsed.value == null) return;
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
    const periodError = generatePeriodError(genPeriod);
    if (memberErrors.show(periodError ? { genPeriod: periodError } : {}, formEl)) return;
    setBusy(true);
    setGenResult("");
    try {
      const result = await adminFetch<GenerateResult>("/api/admin/charges/generate", {
        method: "POST",
        body: JSON.stringify({ period: genPeriod.trim(), kind: planKind }),
      });
      setGenResult(
        `Período ${result.period}: ${plural(result.created, "criada", "criadas")}, ${plural(result.skipped, "ignorada", "ignoradas")} (já existentes ou sem plano compatível).`,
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

  const listColumns: ResponsiveColumn<MemberListItem>[] = [
    ...(mode === "member"
      ? [
          {
            key: "number",
            header: "N.º Sócio",
            className: "font-mono text-xs",
            cell: (m: MemberListItem) => m.memberNumber ?? "—",
          },
        ]
      : []),
    {
      key: "name",
      header: "Nome",
      card: "title",
      className: "font-medium",
      cell: (m) => (
        <div className="flex items-center gap-3">
          <MemberAvatar fullName={m.fullName} photoKey={m.photoKey} />
          <div className="min-w-0">
            {m.fullName}
            <RegistrationDebtBadge
              registrationDebt={m.registrationDebt}
              registrationDebtCents={m.registrationDebtCents}
            />
            {pinned?.created && pinned.row.id === m.id && (
              <span className="ml-2 rounded-sm bg-accent/25 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-cream/85">
                Novo
              </span>
            )}
            {!!m.modalities?.length && (
              <p className="mt-0.5 text-xs font-normal text-muted">
                {m.modalities.map((mod) => mod.name).join(", ")}
              </p>
            )}
          </div>
        </div>
      ),
    },
    { key: "status", header: "Estado", card: "badge", cell: (m) => <MemberStatusBadge status={m.status} /> },
    ...(mode === "member"
      ? [
          {
            key: "plan",
            header: "Plano de quota",
            cell: (m: MemberListItem) => m.membershipPlan?.name ?? "—",
          },
        ]
      : []),
    {
      key: "payment",
      header: "Pagamento",
      className: "text-xs",
      cell: (m) => (m.periodPaymentStatus ? paymentLabel[m.periodPaymentStatus] : "—"),
    },
    { key: "overdue", header: "Em atraso", cell: (m) => <OverdueBadge count={m.overdueCount} /> },
    { key: "contact", header: "Contacto", cell: (m) => contactCell(m) },
  ];

  const genLabel = "Gerar quotas do período";
  const genHint = "YYYY-MM para planos mensais ou YYYY para anuais";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl">{title}</h1>
          <p className="mt-2 text-sm text-muted">{subtitle}</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">
          {mode === "member" && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                memberErrors.reset();
                setGenOpen(true);
              }}
            >
              {genLabel}
            </Button>
          )}
          {canNotify && (
            <Button type="button" variant="secondary" onClick={() => setNotify({})}>
              Enviar notificação
            </Button>
          )}
          {mode === "athlete" && paymentsEnabled && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setImportAthletesOpen(true)}
            >
              Importar Excel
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

      <AdminListBody
        loading={listLoading}
        empty={!listLoading && !rows.length}
        emptyTitle={
          mode === "athlete" ? memberEstadoEmptyTitle(statusFilter, "atletas") : "Sem registos."
        }
        skeletonRows={8}
        skeletonCols={mode === "member" ? 8 : 6}
      >
      <ResponsiveTable
        breakpoint="xl"
        label={title}
        rows={rows}
        rowKey={(m) => m.id}
        columns={listColumns}
        minTableWidth={720}
        rowProps={(m) => ({
          "data-highlighted": flashId === m.id || undefined,
          title: "Duplo clique para editar",
          onDoubleClick: (e: { target: EventTarget | null; currentTarget: EventTarget }) => {
            if (shouldHandleRowDoubleClick(e)) void openEdit(m);
          },
        })}
        // duration-700 on every row (as before) so the highlight also fades out slowly.
        rowClassName={(m) =>
          flashId === m.id
            ? "cursor-pointer bg-amber-400/15 duration-700"
            : "cursor-pointer duration-700"
        }
        actions={(m) => (
          <>
            <Button size="sm" variant="outline" onClick={() => openDetail(m.id)}>
              Detalhe
            </Button>
            <Button size="sm" variant="outline" onClick={() => openEdit(m)}>
              Editar
            </Button>
            {m.status !== "LEFT" && (
              <Button size="sm" variant="destructive" onClick={() => archiveMember(m)}>
                Arquivar
              </Button>
            )}
            {canPermanentDelete && m.status === "LEFT" && (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setPermanentDelete({ id: m.id, fullName: m.fullName })}
              >
                Eliminar definitivamente
              </Button>
            )}
          </>
        )}
      />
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
          onClose={() => void closeMemberForm()}
          size="lg"
        >
            <form
              ref={formRef}
              onSubmit={submitForm}
              className="space-y-3 text-cream"
              noValidate
              {...ANTI_AUTOFILL_FORM}
            >
              <FieldLabel htmlFor="member-full-name" required>
                Nome completo
              </FieldLabel>
              <Input
                id="member-full-name"
                value={form.fullName}
                onChange={(e) => setField("fullName", { fullName: e.target.value })}
                {...ANTI_AUTOFILL_INPUT}
                required
                {...memberErrors.field("fullName")}
              />
              <FieldError id={memberErrors.errorId("fullName")}>{memberErrors.errors.fullName}</FieldError>
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="member-email">Email</FieldLabel>
                  <Input
                    id="member-email"
                    type="email"
                    inputMode="email"
                    {...ANTI_AUTOFILL_INPUT}
                    value={form.email}
                    onChange={(e) => setField("email", { email: e.target.value })}
                    {...memberErrors.field("email")}
                  />
                  <FieldError id={memberErrors.errorId("email")}>{memberErrors.errors.email}</FieldError>
                </div>
                <div>
                  <FieldLabel htmlFor="member-phone">Telefone</FieldLabel>
                  <Input
                    id="member-phone"
                    type="tel"
                    inputMode="tel"
                    {...ANTI_AUTOFILL_INPUT}
                    value={form.phone}
                    onChange={(e) => setField("phone", { phone: e.target.value })}
                    {...memberErrors.field("phone")}
                  />
                  <FieldError id={memberErrors.errorId("phone")}>{memberErrors.errors.phone}</FieldError>
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="member-nif">NIF</FieldLabel>
                  <Input
                    id="member-nif"
                    inputMode="numeric"
                    autoComplete="off"
                    value={form.nif}
                    onChange={(e) => setField("nif", { nif: e.target.value })}
                    {...memberErrors.field("nif")}
                  />
                  <FieldError id={memberErrors.errorId("nif")}>{memberErrors.errors.nif}</FieldError>
                </div>
                <div>
                  <FieldLabel htmlFor="member-birth">Data de nascimento</FieldLabel>
                  <DateField
                    id="member-birth"
                    value={form.birthDate || null}
                    onChange={(iso) => setForm((f) => ({ ...f, birthDate: iso ?? "" }))}
                    birthDate
                    clearable
                  />
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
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
                  <DateField
                    id="member-joined"
                    value={form.joinedAt || null}
                    onChange={(iso) => setForm((f) => ({ ...f, joinedAt: iso ?? "" }))}
                    clearable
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
                <FieldLabel id="member-modalities-label" required={form.isAthlete}>
                  Modalidades
                </FieldLabel>
                {form.isAthlete && (
                  <p className="mt-1 text-xs text-muted" id="member-modalities-hint">
                    {MODALITY_CHANGE_HINT}
                  </p>
                )}
                {modalityOptions.length > 0 ? (
                  <SelectAllNone
                    className="mt-2 flex flex-wrap gap-2"
                    noun="modalidades"
                    allSelected={allOptionsSelected(modalityOptions, form.modalityIds)}
                    noneSelected={form.modalityIds.length === 0}
                    onSelectAll={() =>
                      setForm((f) => ({
                        ...f,
                        modalityIds: selectAllKeepingUnlisted(modalityOptions, f.modalityIds),
                      }))
                    }
                    onSelectNone={() => setForm((f) => ({ ...f, modalityIds: [] }))}
                  />
                ) : null}
                <div className="mt-2 flex flex-wrap gap-2">
                  {modalityOptions.map((mod) => {
                    const checked = form.modalityIds.includes(mod.id);
                    return (
                      <label
                        key={mod.id}
                        className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-xs sm:pointer-fine:min-h-0 ${
                          checked
                            ? "border-accent bg-accent/20 text-cream"
                            : "border-line-strong text-cream/75"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="accent-accent"
                          checked={checked}
                          onChange={() => {
                            memberErrors.clear("modalityIds");
                            setForm((f) => ({
                              ...f,
                              modalityIds: toggleModalityId(f.modalityIds, mod.id),
                            }));
                          }}
                          {...memberErrors.field("modalityIds", form.isAthlete && "member-modalities-hint")}
                        />
                        {mod.name}
                      </label>
                    );
                  })}
                  {!modalityOptions.length && (
                    <p className="text-xs text-muted">Sem modalidades publicadas.</p>
                  )}
                </div>
                <FieldError id={memberErrors.errorId("modalityIds")} className="mt-1">
                  {memberErrors.errors.modalityIds}
                </FieldError>
              </div>

              {form.isAthlete && paymentsEnabled && (
                <div>
                  <FieldLabel htmlFor="member-monthly-fee">Mensalidade definida à mão</FieldLabel>
                  <p className="mb-1 text-xs text-muted" id="member-monthly-fee-hint">
                    Deixa vazio para usar o preço das modalidades. Um valor aqui substitui esse cálculo a
                    partir do próximo mês.
                  </p>
                  <EuroInput
                    id="member-monthly-fee"
                    value={form.monthlyFeeEuros}
                    onChange={(v) => setField("monthlyFee", { monthlyFeeEuros: v })}
                    className="border-line-strong bg-field text-cream sm:max-w-40"
                    {...memberErrors.field("monthlyFee", "member-monthly-fee-hint")}
                  />
                  <FieldError id={memberErrors.errorId("monthlyFee")}>{memberErrors.errors.monthlyFee}</FieldError>
                </div>
              )}

              {form.isAthlete && withPlans && (
                <TrainingPlanSelect
                  id="member-training-plan"
                  value={form.trainingPlanId}
                  onChange={(v) => setForm((f) => ({ ...f, trainingPlanId: v }))}
                  plans={trainingPlans}
                />
              )}

              {mode === "athlete" && (
                <>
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
                            onChange={(e) => setField("memberNumber", { memberNumber: e.target.value })}
                            required
                            {...memberErrors.field("memberNumber")}
                          />
                          <FieldError id={memberErrors.errorId("memberNumber")}>
                            {memberErrors.errors.memberNumber}
                          </FieldError>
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
                            {planOptions()}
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
                    onChange={(e) => setField("memberNumber", { memberNumber: e.target.value })}
                    required
                    {...memberErrors.field("memberNumber")}
                  />
                  <FieldError id={memberErrors.errorId("memberNumber")}>
                    {memberErrors.errors.memberNumber}
                  </FieldError>
                  <FieldLabel htmlFor="member-quota-plan" required>
                    Plano de quota
                  </FieldLabel>
                  <select
                    id="member-quota-plan"
                    className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                    value={form.membershipPlanId}
                    onChange={(e) => setField("membershipPlanId", { membershipPlanId: e.target.value })}
                    required
                    {...memberErrors.field("membershipPlanId")}
                  >
                    <option value="">Selecionar</option>
                    {planOptions()}
                  </select>
                  <FieldError id={memberErrors.errorId("membershipPlanId")}>
                    {memberErrors.errors.membershipPlanId}
                  </FieldError>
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
                        <p className="text-xs text-muted">
                          Escolhe as modalidades acima: a mensalidade é calculada por elas e a taxa de
                          inscrição é cobrada.
                        </p>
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
                      {...ANTI_AUTOFILL_INPUT}
                      value={form.guardianName}
                      onChange={(e) => setForm((f) => ({ ...f, guardianName: e.target.value }))}
                    />
                    <FieldLabel htmlFor="guardian-phone">Telefone</FieldLabel>
                    <Input
                      id="guardian-phone"
                      type="tel"
                      inputMode="tel"
                      {...ANTI_AUTOFILL_INPUT}
                      value={form.guardianPhone}
                      onChange={(e) => setField("guardianPhone", { guardianPhone: e.target.value })}
                      {...memberErrors.field("guardianPhone")}
                    />
                    <FieldError id={memberErrors.errorId("guardianPhone")}>
                      {memberErrors.errors.guardianPhone}
                    </FieldError>
                    <FieldLabel htmlFor="guardian-email">Email</FieldLabel>
                    <Input
                      id="guardian-email"
                      type="email"
                      inputMode="email"
                      {...ANTI_AUTOFILL_INPUT}
                      value={form.guardianEmail}
                      onChange={(e) => setField("guardianEmail", { guardianEmail: e.target.value })}
                      {...memberErrors.field("guardianEmail")}
                    />
                    <FieldError id={memberErrors.errorId("guardianEmail")}>
                      {memberErrors.errors.guardianEmail}
                    </FieldError>
                  </div>
                )}
              </div>

              {msg && formOpen && (
                <p role="alert" className="text-sm text-cream/85">
                  {msg}
                </p>
              )}
              <FormFooter busy={busy} editing={Boolean(editingId)} onCancel={() => void closeMemberForm()} />
            </form>
        </AdminModal>
      )}

      {detailId && detail && (
        <AdminDrawer
          title={detail.fullName}
          onClose={closeDetail}
          active={!formOpen && !overrideCharge && !genOpen && !notify && !permanentDelete && !anonymise}
          footer={
            <>
              {canNotify && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setNotify({ preselected: [{ id: detail.id, fullName: detail.fullName }] })}
                >
                  Enviar notificação
                </Button>
              )}
              {!detail.anonymisedAt && (
                <Button size="sm" variant="secondary" onClick={() => openEdit(detail)}>
                  Editar
                </Button>
              )}
              {detail.status !== "LEFT" && (
                <Button size="sm" variant="destructive" onClick={() => archiveMember(detail)}>
                  Arquivar
                </Button>
              )}
              {canPermanentDelete && detail.status === "LEFT" && (
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => setPermanentDelete({ id: detail.id, fullName: detail.fullName })}
                >
                  Eliminar definitivamente
                </Button>
              )}
            </>
          }
        >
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
                    ["privacy", "Privacidade"],
                  ] as const
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={drawerTab === tab}
                    className={`min-h-11 flex-1 rounded px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition sm:pointer-fine:min-h-0 ${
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
              {drawerTab === "privacy" ? (
                <MemberPrivacyPanel
                  key={`${detail.id}:${detail.publicationConsentAt ?? ""}`}
                  member={detail}
                  onChanged={() => reloadDrawer(detail.id)}
                  onAnonymise={() => setAnonymise({ id: detail.id, fullName: detail.fullName })}
                />
              ) : drawerTab === "history" ? (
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
              {detail.isAthlete && detail.registration && (
                <DetailRegistration
                  registration={detail.registration}
                  busy={busy}
                  onMarkLegacy={() => changeRegistration("legacy")}
                  onUndo={() => changeRegistration("undo")}
                />
              )}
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
                            <span className="rounded-sm border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-100">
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
                <form onSubmit={submitMemberPayment} noValidate className="space-y-2 rounded-md border border-line bg-ink p-3">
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
                      {...memberErrors.field("drawerPayAmount", "member-pay-amount-hint")}
                    />
                    <FieldError id={memberErrors.errorId("drawerPayAmount")}>
                      {memberErrors.errors.drawerPayAmount}
                    </FieldError>
                    <p className="mt-1 text-xs text-muted" id="member-pay-amount-hint">
                      Total em dívida: {formatEuroDisplay(detailDebtCents)}. Máximo{" "}
                      {formatEuroDisplay(detailDebtCents)}. Pagamentos parciais são permitidos.
                    </p>
                  </div>
                  <div>
                    <FieldLabel>Método</FieldLabel>
                    <select
                      className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 sm:pointer-fine:h-9"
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
        </AdminDrawer>
      )}

      {newAthleteOpen && (
        <NewAthleteModal
          modalities={modalityOptions}
          paymentsEnabled={paymentsEnabled}
          plansEnabled={withPlans}
          onClose={() => setNewAthleteOpen(false)}
          onDone={onNewAthleteDone}
        />
      )}

      <ImportAthletesModal
        open={importAthletesOpen}
        modalities={modalityOptions}
        onClose={() => setImportAthletesOpen(false)}
        onCompleted={() => void refreshList(1)}
      />

      {anonymise && (
        <AnonymiseMemberDialog
          target={anonymise}
          onClose={() => setAnonymise(null)}
          onAnonymised={(name) => void onAnonymised(name)}
        />
      )}

      {permanentDelete && (
        <PermanentDeleteMemberDialog
          target={permanentDelete}
          onClose={() => setPermanentDelete(null)}
          onDeleted={onPermanentDeleted}
        />
      )}

      {overrideCharge && (
        <AdminModal
          title="Editar valor"
          error={drawerError || undefined}
          onClose={() => setOverrideCharge(null)}
          size="md"
        >
            <form onSubmit={submitOverride} noValidate className="space-y-3 text-cream">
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
                onChange={(value) => {
                  memberErrors.clear("overrideAmount");
                  setOverrideEuros(value);
                }}
                required
                {...memberErrors.field("overrideAmount")}
              />
              <FieldError id={memberErrors.errorId("overrideAmount")}>{memberErrors.errors.overrideAmount}</FieldError>
              <FieldLabel htmlFor="override-reason" required>
                Motivo
              </FieldLabel>
              <Textarea
                id="override-reason"
                value={overrideReason}
                onChange={(e) => {
                  memberErrors.clear("overrideReason");
                  setOverrideReason(e.target.value);
                }}
                rows={3}
                required
                {...memberErrors.field("overrideReason")}
              />
              <FieldError id={memberErrors.errorId("overrideReason")}>{memberErrors.errors.overrideReason}</FieldError>
              <ModalActions>
                <Button type="button" variant="outline" onClick={() => setOverrideCharge(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={busy}>
                  Guardar
                </Button>
              </ModalActions>
            </form>
        </AdminModal>
      )}

      {notify && (
        <SendNotificationModal
          emailAvailable={emailRemindersEnabled}
          preselected={notify.preselected}
          onClose={() => setNotify(null)}
        />
      )}

      {genOpen && mode === "member" && (
        <AdminModal title={genLabel} onClose={() => setGenOpen(false)} size="md">
            <form onSubmit={runGenerate} noValidate className="space-y-3 text-cream">
              <p className="text-sm text-muted">{genHint}</p>
              <FieldLabel htmlFor="member-gen-period" required>
                Período
              </FieldLabel>
              <Input
                id="member-gen-period"
                value={genPeriod}
                onChange={(e) => {
                  memberErrors.clear("genPeriod");
                  setGenPeriod(e.target.value);
                }}
                required
                placeholder="2026 ou 2026-03"
                {...memberErrors.field("genPeriod")}
              />
              <FieldError id={memberErrors.errorId("genPeriod")}>{memberErrors.errors.genPeriod}</FieldError>
              {genResult && <p className="text-sm text-cream/85">{genResult}</p>}
              <ModalActions>
                <Button type="button" variant="outline" onClick={() => setGenOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? "A gerar..." : "Gerar"}
                </Button>
              </ModalActions>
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
    <ModalActions>
      <Button type="button" variant="outline" onClick={onCancel}>
        Cancelar
      </Button>
      <Button type="submit" disabled={busy}>
        {busy ? "A guardar..." : editing ? "Guardar" : "Criar"}
      </Button>
    </ModalActions>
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
      {(mode === "athlete" || detail.photoKey) && (
        <MemberAvatar fullName={detail.fullName} photoKey={detail.photoKey} size={96} />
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
      {mode === "athlete" && detail.monthlyFeeCents != null && (
        <p className="text-cream/70">
          Mensalidade definida à mão: {formatEuroDisplay(detail.monthlyFeeCents)}
        </p>
      )}
      {detail.isMember && (
        <p className="text-cream/70">Quota: {detail.membershipPlan?.name ?? "—"}</p>
      )}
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

/** Registration (inscrição) block of the detail drawer: badge plus its actions. */
function DetailRegistration({
  registration,
  busy,
  onMarkLegacy,
  onUndo,
}: {
  registration: MemberRegistration;
  busy: boolean;
  onMarkLegacy: () => void;
  onUndo: () => void;
}) {
  const markable = canMarkLegacy(registration.status, registration.owedCents, registration.amountCents);
  return (
    <div className="space-y-2 rounded-md border border-line bg-ink p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">Inscrição</p>
        <RegistrationBadge
          status={registration.status}
          owedCents={registration.owedCents}
          note={registration.waiverNote}
        />
      </div>
      {registration.status === "PAID" && registration.paidAt && (
        <p className="text-xs text-muted">Paga a {formatDatePt(registration.paidAt.slice(0, 10))}.</p>
      )}
      {registration.status === "EXEMPT" && registration.waiverNote && (
        <p className="text-xs text-muted">Motivo: {registration.waiverNote}</p>
      )}
      {(markable || canUndoLegacy(registration.status)) && (
        <div className="flex flex-wrap gap-2">
          {markable && (
            <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={onMarkLegacy}>
              Marcar como anterior à app
            </Button>
          )}
          {canUndoLegacy(registration.status) && (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onUndo}>
              Anular
            </Button>
          )}
        </div>
      )}
    </div>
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