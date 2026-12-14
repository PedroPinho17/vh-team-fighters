"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState, type MouseEvent } from "react";
import Link from "next/link";
import { BellRing } from "lucide-react";
import { MAX_CHARGE_AMOUNT_CENTS, formatCentsAsEuros, plural } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger, toastSuccess } from "@/lib/admin-dialog";
import { lastNotifiedLabel, rowNotifyDisabledReason } from "@/lib/notifications";
import { RowIconAction } from "@/components/admin/row-icon-action";
import { MemberAvatar } from "@/components/admin/member-avatar";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { shouldHandleRowDoubleClick } from "@/lib/admin-row-dblclick";
import { Input } from "@/components/ui/input";
import { EuroInput } from "@/components/ui/euro-input";
import { DateField } from "@/components/ui/date-field";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { useFieldErrors } from "@/hooks/use-field-errors";
import { focusFirstInvalidField } from "@/lib/form-ux";
import {
  BillingAccessGate,
  ChargeStatusBadge,
  useBillingAccess,
} from "@/components/admin/billing-access";
import {
  adminDownload,
  currentLisbonMonth,
  currentPeriodYear,
  formatDatePt,
  type AdminPlan,
  type ChargeKindFilter,
  type ChargeRow,
  type ChargeStatus,
  type MemberListItem,
  type PaymentMethod,
  type PlanKind,
  CHARGE_KIND_LABEL,
  PAYMENT_METHOD_LABEL,
} from "@/lib/billing";
import { paymentsFiltersFromSearch } from "@/lib/payments-filters";
import {
  buildChargeOverrideBody,
  buildChargeUpdateBody,
  buildOneOffBody,
  buildMemberPaymentBody,
  buildPaymentBody,
  buildPaymentUpdateBody,
  canDeleteCharge,
  canDownloadPaymentReceipt,
  canEditChargeAmount,
  chargeNotificationContext,
  chargePeriodLabel,
  chargesExportDescriptor,
  exportTruncatedMessage,
  formatEuroDisplay,
  generatePeriodError,
  oneOffFieldErrors,
  paymentUpdateFieldErrors,
  reminderPreviewCopy,
  reminderQueueCount,
  reminderResultMessage,
} from "@/lib/billing-ui";
import { Pager } from "@/components/admin/pager";
import { SendNotificationModal } from "@/components/admin/send-notification-modal";
import { NotificationHistory } from "@/components/admin/notification-history";
import { MonthField } from "@/components/ui/month-field";
import { AdminFilters } from "@/components/admin/admin-filters";
import { ResponsiveTable, type ResponsiveColumn } from "@/components/admin/responsive-table";

type ChargesList = { items: ChargeRow[]; total: number; page: number; limit: number };
type Summary = {
  period: string | null;
  kind: string | null;
  totals: {
    count: number;
    amountCents: number;
    paidCents: number;
    outstandingCents: number;
    overdueCount: number;
    overdueCents: number;
  };
};
type GenerateResult = { period: string; kind: PlanKind; created: number; skipped: number };
type ReminderResult = {
  dryRun: boolean;
  daysBeforeDue: number;
  beforeDue: number;
  overdue: number;
  enqueued: number;
  skippedAlreadySent: number;
  skippedNoEmail: number;
};
type PaymentRow = {
  id: string;
  amountCents: number;
  method: PaymentMethod;
  paidAt: string;
  reference?: string | null;
  notes?: string | null;
};

const METHODS = Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[];
const PAGE_SIZE = 50;

export default function AdminPagamentosPage() {
  const access = useBillingAccess({ requireEither: true });
  const [period, setPeriod] = useState(currentLisbonMonth());
  const [notifyOpen, setNotifyOpen] = useState(false);
  /** «Enviar notificação» opened from one row: that athlete and that charge. */
  const [notifyCharge, setNotifyCharge] = useState<ChargeRow | null>(null);
  const [historyKey, setHistoryKey] = useState(0);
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
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  /** Error for the open modal, rendered inside it (the page message sits behind the overlay). */
  const [modalError, setModalError] = useState("");
  /** Field errors of the open modal (only one is open at a time). */
  const chargeErrors = useFieldErrors("charges");
  const resetChargeErrors = chargeErrors.reset;
  const [page, setPage] = useState(1);
  const { loading: listLoading, runLoad } = useListLoading();

  const [genOpen, setGenOpen] = useState(false);
  const [genPeriod, setGenPeriod] = useState(currentPeriodYear());

  const [payCharge, setPayCharge] = useState<ChargeRow | null>(null);
  const [payEuros, setPayEuros] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("CASH");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [payIncludeRegistration, setPayIncludeRegistration] = useState(true);

  const [waiveCharge, setWaiveCharge] = useState<ChargeRow | null>(null);
  const [waiveReason, setWaiveReason] = useState("");

  const [voidCharge, setVoidCharge] = useState<ChargeRow | null>(null);
  const [voidPayments, setVoidPayments] = useState<PaymentRow[]>([]);

  const [remindPreview, setRemindPreview] = useState<ReminderResult | null>(null);

  // One-off charge ("Nova cobrança")
  const [newOpen, setNewOpen] = useState(false);
  const [newMemberSearch, setNewMemberSearch] = useState("");
  const [newMembers, setNewMembers] = useState<MemberListItem[]>([]);
  const [newMemberId, setNewMemberId] = useState("");
  const [newPlans, setNewPlans] = useState<AdminPlan[]>([]);
  const [newPlanId, setNewPlanId] = useState("");
  const [newEuros, setNewEuros] = useState("");
  const [newDueDate, setNewDueDate] = useState("");
  const [newDescription, setNewDescription] = useState("");

  // Edit charge
  const [editCharge, setEditCharge] = useState<ChargeRow | null>(null);
  const [editEuros, setEditEuros] = useState("");
  const [editDueDate, setEditDueDate] = useState("");
  const [editReason, setEditReason] = useState("");
  const [editAmountError, setEditAmountError] = useState("");

  // Edit payment
  const [editPayment, setEditPayment] = useState<{ payment: PaymentRow; charge: ChargeRow } | null>(
    null,
  );
  const [editPayEuros, setEditPayEuros] = useState("");
  const [editPayMethod, setEditPayMethod] = useState<PaymentMethod>("CASH");
  const [editPayDate, setEditPayDate] = useState("");

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (period.trim()) params.set("period", period.trim());
    if (kind) params.set("kind", kind);
    if (status) params.set("status", status);
    if (overdueOnly) params.set("overdueOnly", "true");
    if (search.trim()) params.set("search", search.trim());
    return params.toString();
  }, [period, kind, status, overdueOnly, search]);

  // Back to the first page whenever the filters change.
  useEffect(() => {
    setPage(1);
  }, [queryString]);

  const load = useCallback(async () => {
    const [list, sum] = await Promise.all([
      adminFetch<ChargesList>(
        `/api/admin/charges?${queryString}${queryString ? "&" : ""}page=${page}&limit=${PAGE_SIZE}`,
      ),
      adminFetch<Summary>(
        `/api/admin/charges/summary?${new URLSearchParams({
          ...(period.trim() ? { period: period.trim() } : {}),
          ...(kind ? { kind } : {}),
        }).toString()}`,
      ),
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
  }, [access.ready, access.roleOk, load, runLoad]);

  // Member picker of the one-off modal: debounced server-side search.
  useEffect(() => {
    if (!newOpen) return;
    let cancelled = false;
    const handle = setTimeout(() => {
      const qs = new URLSearchParams({ limit: "20" });
      if (newMemberSearch.trim()) qs.set("search", newMemberSearch.trim());
      adminFetch<{ items: MemberListItem[] }>(`/api/admin/members?${qs}`)
        .then((data) => {
          if (!cancelled) setNewMembers(data.items ?? []);
        })
        .catch(() => {
          if (!cancelled) setNewMembers([]);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [newOpen, newMemberSearch]);

  function openNew() {
    setModalError("");
    setNewMemberSearch("");
    setNewMemberId("");
    setNewPlanId("");
    setNewEuros("");
    setNewDueDate(new Date().toISOString().slice(0, 10));
    setNewDescription("");
    setNewOpen(true);
    // Athletes have no plan (their fee comes from the modalities): only quota plans here.
    adminFetch<AdminPlan[]>("/api/admin/plans?kind=MEMBERSHIP&active=true")
      .then((plans) => setNewPlans(plans))
      .catch(() => setNewPlans([]));
  }

  // A modal that opens (or closes) starts without field errors.
  useEffect(() => {
    resetChargeErrors();
  }, [genOpen, payCharge, waiveCharge, editPayment, editCharge, newOpen, resetChargeErrors]);

  async function submitNew(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    setModalError("");
    if (chargeErrors.show(oneOffFieldErrors({ memberId: newMemberId, euros: newEuros, dueDate: newDueDate }), formEl)) {
      return;
    }
    const body = buildOneOffBody({
      memberId: newMemberId,
      euros: newEuros,
      dueDate: newDueDate,
      planId: newPlanId,
      description: newDescription,
    });
    if (!body) {
      setModalError(
        `Escolhe o sócio e indica um valor (até ${formatEuroDisplay(MAX_CHARGE_AMOUNT_CENTS)}) e uma data de vencimento válidos.`,
      );
      return;
    }
    setBusy(true);
    setMsg("");
    setModalError("");
    try {
      await adminFetch("/api/admin/charges/one-off", {
        method: "POST",
        body: JSON.stringify(body),
      });
      setNewOpen(false);
      setMsg("Cobrança avulsa criada.");
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao criar cobrança.");
    } finally {
      setBusy(false);
    }
  }

  function openEdit(c: ChargeRow) {
    setModalError("");
    setEditAmountError("");
    setEditCharge(c);
    setEditEuros(formatCentsAsEuros(c.amountCents));
    setEditDueDate(c.dueDate.slice(0, 10));
    setEditReason("");
  }

  async function submitEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editCharge) return;
    const formEl = e.currentTarget;
    setEditAmountError("");
    setModalError("");
    const dueBody = buildChargeUpdateBody(editCharge, { dueDate: editDueDate });
    if (!dueBody) {
      chargeErrors.show({ editDue: "Indica uma data de vencimento válida." }, formEl);
      return;
    }
    chargeErrors.reset();
    const amountEditable = canEditChargeAmount(editCharge);
    const override = amountEditable
      ? buildChargeOverrideBody(editCharge, { euros: editEuros, reason: editReason })
      : undefined;
    if (override === null) {
      setEditAmountError(
        editReason.trim()
          ? "Valor inválido (0 a 1.000,00 €)."
          : "Indica o motivo da alteração de valor.",
      );
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    if (Object.keys(dueBody).length === 0 && !override) {
      setModalError("Não há alterações para guardar.");
      return;
    }
    if (
      override &&
      !(await confirm({
        text:
          `Alterar o valor desta cobrança de ${formatCentsAsEuros(editCharge.amountCents)} € para ${formatCentsAsEuros(override.amountCents)} €? ` +
          "O motivo fica registado e a cobrança passa a ter valor manual.",
      }))
    ) {
      return;
    }
    setBusy(true);
    setMsg("");
    setModalError("");
    try {
      if (Object.keys(dueBody).length > 0) {
        await adminFetch(`/api/admin/charges/${editCharge.id}`, {
          method: "PATCH",
          body: JSON.stringify(dueBody),
        });
      }
      if (override) {
        await adminFetch(`/api/admin/charges/${editCharge.id}/override`, {
          method: "PATCH",
          body: JSON.stringify(override),
        });
      }
      setEditCharge(null);
      setMsg("Cobrança atualizada.");
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao atualizar cobrança.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteCharge(c: ChargeRow) {
    if (
      !(await confirmDanger({
        text:
          `Eliminar a cobrança de ${c.member?.fullName ?? "—"} (${chargePeriodLabel(c.period)}, ${formatCentsAsEuros(c.amountCents)} €)? ` +
          "Só é possível se não tiver pagamentos e não estiver paga — nesse caso usa «Isentar». " +
          "A cobrança desaparece da lista e dos totais; a ação fica registada na auditoria.",
      }))
    ) {
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      await adminFetch(`/api/admin/charges/${c.id}`, { method: "DELETE" });
      setMsg("Cobrança eliminada.");
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro ao eliminar cobrança.");
    } finally {
      setBusy(false);
    }
  }

  function openEditPayment(payment: PaymentRow, charge: ChargeRow) {
    setModalError("");
    setEditPayment({ payment, charge });
    setEditPayEuros(formatCentsAsEuros(payment.amountCents));
    setEditPayMethod(payment.method);
    setEditPayDate(payment.paidAt.slice(0, 10));
  }

  async function submitEditPayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editPayment) return;
    const formEl = e.currentTarget;
    setModalError("");
    if (chargeErrors.show(paymentUpdateFieldErrors({ euros: editPayEuros, paidAt: editPayDate }), formEl)) return;
    const { payment, charge } = editPayment;
    const body = buildPaymentUpdateBody(payment, {
      euros: editPayEuros,
      method: editPayMethod,
      paidAt: editPayDate,
    });
    if (!body) {
      setModalError("Valor ou data de pagamento inválidos.");
      return;
    }
    if (Object.keys(body).length === 0) {
      setModalError("Não há alterações para guardar.");
      return;
    }
    if (
      body.amountCents !== undefined &&
      !(await confirm({
        text:
          `Alterar o valor do pagamento de ${formatCentsAsEuros(payment.amountCents)} € para ${formatCentsAsEuros(body.amountCents)} €? ` +
          `O estado da cobrança será recalculado (pendente / parcial / paga) e o total pago não pode ultrapassar ${formatCentsAsEuros(charge.amountCents)} €. ` +
          "A ação fica registada na auditoria.",
      }))
    ) {
      return;
    }
    setBusy(true);
    setMsg("");
    setModalError("");
    try {
      await adminFetch(`/api/admin/payments/${payment.id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      setEditPayment(null);
      setVoidCharge(null);
      setMsg("Pagamento atualizado.");
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao atualizar pagamento.");
    } finally {
      setBusy(false);
    }
  }

  async function onGenerate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    setModalError("");
    const periodError = generatePeriodError(genPeriod);
    if (chargeErrors.show(periodError ? { genPeriod: periodError } : {}, formEl)) return;
    setBusy(true);
    setMsg("");
    setModalError("");
    try {
      const result = await adminFetch<GenerateResult>("/api/admin/charges/generate", {
        method: "POST",
        body: JSON.stringify({ period: genPeriod.trim(), kind: "MEMBERSHIP" as PlanKind }),
      });
      setMsg(
        `Período ${result.period}: ${plural(result.created, "quota criada", "quotas criadas")}, ${plural(result.skipped, "ignorada", "ignoradas")} (já existiam ou plano incompatível).`,
      );
      setGenOpen(false);
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao gerar.");
    } finally {
      setBusy(false);
    }
  }

  async function onExport(format: "csv" | "pdf") {
    setBusy(true);
    setMsg("");
    const descriptor = chargesExportDescriptor({ period, status, overdueOnly, format });
    try {
      const params = new URLSearchParams(queryString);
      params.set("format", format);
      if (!status && !overdueOnly) params.set("status", "all");
      const { truncated } = await adminDownload(
        `/api/admin/charges/export?${params}`,
        descriptor.filename,
      );
      const warn = exportTruncatedMessage(truncated);
      setMsg(warn ?? `Exportação ${format.toUpperCase()} descarregada.`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro na exportação.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadReceipt(charge: ChargeRow) {
    setBusy(true);
    setMsg("");
    try {
      await adminDownload(
        `/api/admin/payments/charges/${encodeURIComponent(charge.id)}/receipt.pdf`,
        "comprovativo-pagamento.pdf",
      );
      setMsg("Comprovativo de pagamento descarregado.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Não foi possível descarregar o comprovativo.");
    } finally {
      setBusy(false);
    }
  }

  async function previewReminders() {
    setBusy(true);
    setMsg("");
    try {
      const preview = await adminFetch<ReminderResult>("/api/admin/reminders/run", {
        method: "POST",
        body: JSON.stringify({ dryRun: true }),
      });
      setModalError("");
      setRemindPreview(preview);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro ao pré-visualizar lembretes.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmReminders() {
    setBusy(true);
    setMsg("");
    setModalError("");
    try {
      const result = await adminFetch<ReminderResult>("/api/admin/reminders/run", {
        method: "POST",
        body: JSON.stringify({ dryRun: false }),
      });
      setRemindPreview(null);
      setMsg(reminderResultMessage(result));
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao enviar lembretes.");
    } finally {
      setBusy(false);
    }
  }

  const unpaidRegistrationForPay = useMemo(() => {
    if (!payCharge) return null;
    return (
      items.find(
        (row) =>
          row.memberId === payCharge.memberId &&
          row.kind === "REGISTRATION" &&
          row.remainingCents > 0 &&
          row.id !== payCharge.id,
      ) ?? null
    );
  }, [payCharge, items]);

  const payCombinedTotalCents = useMemo(() => {
    if (!payCharge) return 0;
    let total = payCharge.remainingCents;
    if (payIncludeRegistration && unpaidRegistrationForPay) {
      total += unpaidRegistrationForPay.remainingCents;
    }
    return total;
  }, [payCharge, payIncludeRegistration, unpaidRegistrationForPay]);

  function openPay(c: ChargeRow) {
    setModalError("");
    setPayCharge(c);
    const reg =
      items.find(
        (row) =>
          row.memberId === c.memberId &&
          row.kind === "REGISTRATION" &&
          row.remainingCents > 0 &&
          row.id !== c.id,
      ) ?? null;
    const combined = c.remainingCents + (reg?.remainingCents ?? 0);
    setPayIncludeRegistration(Boolean(reg && c.kind === "MONTHLY"));
    setPayEuros(formatCentsAsEuros(reg && c.kind === "MONTHLY" ? combined : c.remainingCents));
    setPayMethod("CASH");
    setPayRef("");
    setPayNotes("");
  }

  async function submitPay(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!payCharge) return;
    const formEl = e.currentTarget;
    setModalError("");
    chargeErrors.reset();
    const useMemberPay =
      payIncludeRegistration &&
      unpaidRegistrationForPay &&
      payCharge.kind === "MONTHLY";
    const body = useMemberPay
      ? buildMemberPaymentBody({
          memberId: payCharge.memberId,
          euros: payEuros,
          method: payMethod,
          reference: payRef,
          notes: payNotes,
        })
      : buildPaymentBody({
          euros: payEuros,
          method: payMethod,
          remainingCents: payCharge.remainingCents,
          reference: payRef,
          notes: payNotes,
        });
    if (!body || (!useMemberPay && "amountCents" in body && body.amountCents > payCharge.remainingCents)) {
      chargeErrors.show({ payAmount: "Valor inválido. Indica um montante até ao em falta." }, formEl);
      return;
    }
    if (useMemberPay && "amountCents" in body && body.amountCents > payCombinedTotalCents) {
      chargeErrors.show(
        { payAmount: `Valor inválido. O total em falta é ${formatCentsAsEuros(payCombinedTotalCents)} €.` },
        formEl,
      );
      return;
    }
    setBusy(true);
    setMsg("");
    setModalError("");
    try {
      if (useMemberPay) {
        await adminFetch("/api/admin/charges/pay-member", {
          method: "POST",
          body: JSON.stringify(body),
        });
      } else {
        await adminFetch(`/api/admin/charges/${payCharge.id}/payments`, {
          method: "POST",
          body: JSON.stringify(body),
        });
      }
      setPayCharge(null);
      setMsg("Pagamento registado.");
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao registar pagamento.");
    } finally {
      setBusy(false);
    }
  }

  async function submitWaive(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!waiveCharge) return;
    const formEl = e.currentTarget;
    setModalError("");
    const reason = waiveReason.trim();
    if (chargeErrors.show(reason ? {} : { waiveReason: "Indica o motivo da isenção." }, formEl)) return;
    setBusy(true);
    setMsg("");
    setModalError("");
    try {
      await adminFetch(`/api/admin/charges/${waiveCharge.id}/waive`, {
        method: "PATCH",
        body: JSON.stringify({ waivedReason: reason }),
      });
      setWaiveCharge(null);
      setWaiveReason("");
      setMsg("Cobrança isenta.");
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao isentar.");
    } finally {
      setBusy(false);
    }
  }

  async function openVoid(c: ChargeRow) {
    setBusy(true);
    setMsg("");
    try {
      const data = await adminFetch<{ items: PaymentRow[] }>(
        `/api/admin/payments?chargeId=${c.id}&limit=50`,
      );
      setModalError("");
      setVoidCharge(c);
      setVoidPayments(data.items ?? []);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro ao carregar pagamentos.");
    } finally {
      setBusy(false);
    }
  }

  async function voidPayment(id: string) {
    if (
      !(await confirmDanger({
        text: "Anular este pagamento? A ação fica registada na auditoria.",
        confirmText: "Anular",
      }))
    ) {
      return;
    }
    setBusy(true);
    setMsg("");
    setModalError("");
    try {
      await adminFetch(`/api/admin/payments/${id}`, { method: "DELETE" });
      setMsg("Pagamento anulado.");
      setVoidCharge(null);
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao anular.");
    } finally {
      setBusy(false);
    }
  }

  const chargeColumns: ResponsiveColumn<ChargeRow>[] = [
    {
      key: "name",
      header: "Nome",
      card: "title",
      cell: (c) => (
        <div className="flex items-center gap-3">
          <MemberAvatar fullName={c.member?.fullName ?? "—"} photoKey={c.member?.photoKey} />
          <div className="min-w-0">
            <p className="font-medium">{c.member?.fullName ?? "—"}</p>
            {c.kind === "MEMBERSHIP" && c.member?.memberNumber && (
              <p className="text-xs font-normal text-muted">N.º {c.member.memberNumber}</p>
            )}
            {c.kind !== "MEMBERSHIP" && !!c.member?.modalities?.length && (
              <p className="mt-0.5 text-xs font-normal text-muted">{c.member.modalities.join(", ")}</p>
            )}
          </div>
        </div>
      ),
    },
    { key: "kind", header: "Tipo", cell: (c) => CHARGE_KIND_LABEL[c.kind] },
    { key: "period", header: "Período", className: "whitespace-nowrap", cell: (c) => chargePeriodLabel(c.period) },
    { key: "due", header: "Vencimento", className: "whitespace-nowrap", cell: (c) => formatDatePt(c.dueDate) },
    {
      key: "amounts",
      header: "Valor / Pago / Em falta",
      cardLabel: "Valor / pago / em falta",
      className: "whitespace-nowrap text-xs",
      cell: (c) => (
        <>
          {formatCentsAsEuros(c.amountCents)} € / {formatCentsAsEuros(c.paidCents)} € /{" "}
          <span className="font-semibold">{formatCentsAsEuros(c.remainingCents)} €</span>
        </>
      ),
    },
    {
      key: "status",
      header: "Estado",
      card: "badge",
      cell: (c) => {
        const last = lastNotifiedLabel(c.lastNotifiedAt);
        return (
          <>
            <ChargeStatusBadge status={c.status} isOverdue={c.isOverdue} />
            {last && <p className="mt-1 whitespace-nowrap text-xs font-normal text-muted">{last}</p>}
          </>
        );
      },
    },
  ];

  return (
    <BillingAccessGate access={access} title="Pagamentos">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-4xl sm:text-5xl">Pagamentos</h1>
            <p className="mt-2 text-sm text-muted">
              Cobranças, registo manual em 2 cliques, exportações e lembretes.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
            <Button type="button" size="sm" onClick={openNew}>
              Nova cobrança
            </Button>
            {access.membership && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setModalError("");
                  setGenPeriod(currentPeriodYear());
                  setGenOpen(true);
                }}
              >
                Gerar quotas
              </Button>
            )}
            <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => onExport("csv")}>
              {chargesExportDescriptor({ period, status, overdueOnly, format: "csv" }).label}
            </Button>
            <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => onExport("pdf")}>
              {chargesExportDescriptor({ period, status, overdueOnly, format: "pdf" }).label}
            </Button>
            {access.emailReminders && (
              <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={previewReminders}>
                Enviar lembretes por email
              </Button>
            )}
            <Button type="button" size="sm" variant="secondary" onClick={() => setNotifyOpen(true)}>
              Enviar notificação
            </Button>
            {access.payments && (
              <Link
                href="/admin/definicoes/pagamentos"
                className="inline-flex h-11 items-center justify-center rounded-md border border-line-strong bg-field px-3 text-xs font-semibold text-cream transition hover:bg-white/5 sm:pointer-fine:h-8"
              >
                Regras e preços
              </Link>
            )}
          </div>
        </div>

        {msg && <p className="text-sm text-cream/70">{msg}</p>}

        {summary && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Total previsto", value: formatEuroDisplay(summary.totals.amountCents), hint: plural(summary.totals.count, "cobrança", "cobranças") },
              { label: "Pago", value: formatEuroDisplay(summary.totals.paidCents) },
              { label: "Pendente", value: formatEuroDisplay(summary.totals.outstandingCents) },
              {
                label: "Em atraso",
                value: formatEuroDisplay(summary.totals.overdueCents),
                hint: plural(summary.totals.overdueCount, "cobrança", "cobranças"),
                accent: true,
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className={`rounded-md border p-4 ${kpi.accent ? "border-accent/40 bg-accent/10" : "border-line bg-panel"}`}
              >
                <p className="text-xs uppercase tracking-widest text-muted">{kpi.label}</p>
                <p className="mt-2 font-display text-3xl text-cream">{kpi.value}</p>
                {kpi.hint && <p className="mt-1 text-xs text-muted">{kpi.hint}</p>}
              </div>
            ))}
          </div>
        )}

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

        <AdminListBody
          loading={listLoading}
          empty={!listLoading && !items.length}
          emptyTitle="Sem cobranças para estes filtros."
          emptyDescription={total > 0 ? `${total} no total com outros filtros.` : undefined}
          skeletonRows={8}
          skeletonCols={7}
        >
        <ResponsiveTable
          breakpoint="xl"
          label="Cobranças"
          rows={items}
          rowKey={(c) => c.id}
          columns={chargeColumns}
          minTableWidth={960}
          rowClassName={() => "cursor-pointer"}
          rowProps={(c) => ({
            onDoubleClick: (e: MouseEvent) => {
              if (shouldHandleRowDoubleClick(e)) openEdit(c);
            },
            title: "Duplo clique para editar",
          })}
          actions={(c) => (
            <>
              {(c.status === "PENDING" || c.status === "PARTIAL") && (
                <Button type="button" size="sm" onClick={() => openPay(c)}>
                  Pagar
                </Button>
              )}
              <RowIconAction
                label={`Enviar notificação a ${c.member?.fullName?.trim() || "atleta"}`}
                visibleLabel="Avisar"
                icon={<BellRing className="h-4 w-4" aria-hidden />}
                disabledReason={rowNotifyDisabledReason(c.member, access.emailReminders)}
                onClick={() => setNotifyCharge(c)}
              />
              <details className="relative" data-no-row-dblclick>
                <summary className="flex h-9 cursor-pointer list-none items-center rounded-md border border-line-strong bg-field px-2 text-xs font-semibold text-cream/90 marker:content-none hover:bg-white/5 [&::-webkit-details-marker]:hidden">
                  Mais
                </summary>
                <div className="absolute right-0 z-20 mt-1 flex min-w-[9.5rem] flex-col gap-1 rounded-md border border-line bg-panel p-1.5 shadow-lg">
                  {c.paidCents === 0 && c.status !== "WAIVED" && c.status !== "PAID" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="justify-start"
                      onClick={() => {
                        setModalError("");
                        setWaiveCharge(c);
                        setWaiveReason("");
                      }}
                    >
                      Isentar
                    </Button>
                  )}
                  {(c.status === "PAID" || c.status === "PARTIAL") && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="justify-start"
                      onClick={() => openVoid(c)}
                      aria-label="Editar ou anular pagamentos"
                      title="Editar ou anular pagamentos"
                    >
                      Pagamentos
                    </Button>
                  )}
                  {canDownloadPaymentReceipt({
                    moduleEnabled: access.paymentReceipts,
                    paidCents: c.paidCents,
                  }) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="justify-start"
                      disabled={busy}
                      onClick={() => void downloadReceipt(c)}
                    >
                      Descarregar comprovativo (PDF)
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="justify-start"
                    onClick={() => openEdit(c)}
                    aria-label="Editar cobrança"
                    title="Editar cobrança"
                  >
                    Editar
                  </Button>
                  {canDeleteCharge(c) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      className="justify-start"
                      disabled={busy}
                      onClick={() => deleteCharge(c)}
                      aria-label="Eliminar cobrança"
                      title="Eliminar cobrança"
                    >
                      Eliminar
                    </Button>
                  )}
                </div>
              </details>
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
          onPageChange={setPage}
        />

        <NotificationHistory refreshKey={historyKey} />
      </div>

      {notifyOpen && (
        <SendNotificationModal
          emailAvailable={access.emailReminders}
          defaultPeriod={period.trim().length === 7 ? period.trim() : ""}
          onClose={() => setNotifyOpen(false)}
          onCreated={() => setHistoryKey((k) => k + 1)}
        />
      )}

      {notifyCharge?.member && (
        <SendNotificationModal
          key={notifyCharge.id}
          emailAvailable={access.emailReminders}
          preselected={[{ id: notifyCharge.member.id, fullName: notifyCharge.member.fullName }]}
          initialTemplateKey="payment_reminder"
          contacts={{
            hasEmail: Boolean(notifyCharge.member.hasEmail),
            hasPhone: Boolean(notifyCharge.member.hasPhone),
          }}
          charge={chargeNotificationContext(notifyCharge)}
          onClose={() => setNotifyCharge(null)}
          onCreated={() => {
            void toastSuccess(`Notificação criada para ${notifyCharge.member?.fullName ?? "o atleta"}.`, {
              link: false,
            });
            setHistoryKey((k) => k + 1);
            void load().catch(() => undefined);
          }}
        />
      )}

      {genOpen && access.membership && (
        <AdminModal title="Gerar quotas" error={modalError} onClose={() => setGenOpen(false)} size="md">
          <form className="space-y-3" onSubmit={onGenerate} noValidate>
            <p className="text-sm text-muted">
              Quotas de sócio. Use YYYY para planos anuais ou YYYY-MM para mensais.
            </p>
            <div className="space-y-1">
              <FieldLabel htmlFor="gen-period" required>
                Período
              </FieldLabel>
              <Input
                id="gen-period"
                value={genPeriod}
                onChange={(e) => {
                  chargeErrors.clear("genPeriod");
                  setGenPeriod(e.target.value);
                }}
                placeholder="YYYY ou YYYY-MM"
                required
                {...chargeErrors.field("genPeriod")}
              />
              <FieldError id={chargeErrors.errorId("genPeriod")}>{chargeErrors.errors.genPeriod}</FieldError>
            </div>
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => setGenOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Gerar
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      )}

      {payCharge && (
        <AdminModal title="Registar pagamento" error={modalError} onClose={() => setPayCharge(null)} size="lg">
          <form className="space-y-3" onSubmit={submitPay} noValidate>
            <p className="text-sm text-muted">
              {payCharge.member?.fullName} · {chargePeriodLabel(payCharge.period)} · em falta{" "}
              <strong>{formatCentsAsEuros(payCharge.remainingCents)} €</strong>
            </p>
            {unpaidRegistrationForPay && payCharge.kind === "MONTHLY" && (
              <label className="flex cursor-pointer items-start gap-2 rounded-md border border-line bg-ink/40 p-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={payIncludeRegistration}
                  onChange={(e) => {
                    setPayIncludeRegistration(e.target.checked);
                    const total =
                      payCharge.remainingCents +
                      (e.target.checked ? unpaidRegistrationForPay.remainingCents : 0);
                    setPayEuros(formatCentsAsEuros(total));
                  }}
                />
                <span>
                  Incluir inscrição em falta ({formatCentsAsEuros(unpaidRegistrationForPay.remainingCents)} €).
                  O valor será aplicado com{" "}
                  <span className="text-cream/90">pagamento por atleta</span> (mais antigo primeiro).
                </span>
              </label>
            )}
            <div className="space-y-1">
              <FieldLabel htmlFor="pay-amount" required>
                Valor
              </FieldLabel>
              <EuroInput
                id="pay-amount"
                value={payEuros}
                onChange={(value) => {
                  chargeErrors.clear("payAmount");
                  setPayEuros(value);
                }}
                required
                {...chargeErrors.field("payAmount")}
              />
              <FieldError id={chargeErrors.errorId("payAmount")}>{chargeErrors.errors.payAmount}</FieldError>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="pay-method" required>
                Método
              </FieldLabel>
              <select
                id="pay-method"
                className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                value={payMethod}
                required
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABEL[m]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="pay-ref">Referência (opcional)</FieldLabel>
              <Input id="pay-ref" value={payRef} onChange={(e) => setPayRef(e.target.value)} />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="pay-notes">Notas (opcional)</FieldLabel>
              <Textarea id="pay-notes" value={payNotes} onChange={(e) => setPayNotes(e.target.value)} rows={2} />
            </div>
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => setPayCharge(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Confirmar pagamento
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      )}

      {waiveCharge && (
        <AdminModal title="Isentar cobrança" error={modalError} onClose={() => setWaiveCharge(null)} size="md">
          <form className="space-y-3" onSubmit={submitWaive} noValidate>
            <div className="space-y-1">
              <FieldLabel htmlFor="waive-reason" required>
                Motivo
              </FieldLabel>
              <Textarea
                id="waive-reason"
                value={waiveReason}
                onChange={(e) => {
                  chargeErrors.clear("waiveReason");
                  setWaiveReason(e.target.value);
                }}
                required
                rows={3}
                {...chargeErrors.field("waiveReason")}
              />
              <FieldError id={chargeErrors.errorId("waiveReason")}>{chargeErrors.errors.waiveReason}</FieldError>
            </div>
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => setWaiveCharge(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Confirmar isenção
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      )}

      {voidCharge && (
        <AdminModal title="Pagamentos da cobrança" error={modalError} onClose={() => setVoidCharge(null)} size="lg">
          <div className="space-y-3">
            {!voidPayments.length && (
              <p className="text-sm text-muted">Sem pagamentos nesta cobrança.</p>
            )}
            {voidPayments.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 border border-line p-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    {formatCentsAsEuros(p.amountCents)} € · {PAYMENT_METHOD_LABEL[p.method]}
                  </p>
                  <p className="text-xs text-muted">{formatDatePt(p.paidAt)}</p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => openEditPayment(p, voidCharge)}
                  >
                    Editar
                  </Button>
                  <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={() => voidPayment(p.id)}>
                    Anular
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </AdminModal>
      )}

      {editPayment && (
        <AdminModal title="Editar pagamento" error={modalError} onClose={() => setEditPayment(null)} size="lg">
          <form className="space-y-3" onSubmit={submitEditPayment} noValidate>
            <p className="text-sm text-muted">
              {editPayment.charge.member?.fullName} · {chargePeriodLabel(editPayment.charge.period)} ·
              valor da cobrança <strong>{formatCentsAsEuros(editPayment.charge.amountCents)} €</strong>
            </p>
            <div className="space-y-1">
              <FieldLabel htmlFor="edit-pay-amount" required>
                Valor
              </FieldLabel>
              <EuroInput
                id="edit-pay-amount"
                value={editPayEuros}
                onChange={(value) => {
                  chargeErrors.clear("editPayAmount");
                  setEditPayEuros(value);
                }}
                required
                {...chargeErrors.field("editPayAmount", "edit-pay-amount-hint")}
              />
              <FieldError id={chargeErrors.errorId("editPayAmount")}>{chargeErrors.errors.editPayAmount}</FieldError>
              <p className="text-xs text-muted" id="edit-pay-amount-hint">
                Alterar o valor recalcula o estado da cobrança (pendente / parcial / paga).
              </p>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="edit-pay-method" required>
                Método
              </FieldLabel>
              <select
                id="edit-pay-method"
                className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                value={editPayMethod}
                required
                onChange={(e) => setEditPayMethod(e.target.value as PaymentMethod)}
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABEL[m]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="edit-pay-date" required>
                Data do pagamento
              </FieldLabel>
              <DateField
                id="edit-pay-date"
                value={editPayDate || null}
                onChange={(iso) => {
                  chargeErrors.clear("editPayDate");
                  setEditPayDate(iso ?? "");
                }}
                required
                invalid={Boolean(chargeErrors.errors.editPayDate)}
                aria-describedby={chargeErrors.field("editPayDate")["aria-describedby"]}
              />
              <FieldError id={chargeErrors.errorId("editPayDate")}>{chargeErrors.errors.editPayDate}</FieldError>
            </div>
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => setEditPayment(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Guardar
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      )}

      {editCharge && (
        <AdminModal title="Editar cobrança" error={modalError} onClose={() => setEditCharge(null)} size="lg">
          <form className="space-y-3" onSubmit={submitEdit} noValidate>
            <p className="text-sm text-muted">
              {editCharge.member?.fullName} · {chargePeriodLabel(editCharge.period)} ·{" "}
              {editCharge.plan?.name ?? "—"}
            </p>
            <div className="space-y-1">
              <FieldLabel htmlFor="edit-charge-amount" required>
                Valor
              </FieldLabel>
              <EuroInput
                id="edit-charge-amount"
                value={editEuros}
                onChange={(value) => {
                  setEditEuros(value);
                  setEditAmountError("");
                }}
                disabled={!canEditChargeAmount(editCharge)}
                required
                aria-invalid={editAmountError ? true : undefined}
                aria-describedby={editAmountError ? "edit-charge-amount-err" : undefined}
              />
              <FieldError id="edit-charge-amount-err">{editAmountError}</FieldError>
              {canEditChargeAmount(editCharge) ? (
                <p className="text-xs text-muted">
                  Alterar o valor exige um motivo. Não pode ficar abaixo do que já foi pago, nem
                  acima de 1.000,00 €. Zero euros liquida a cobrança.
                </p>
              ) : (
                <p className="text-xs text-muted">
                  O valor de uma cobrança paga ou isenta não se altera.
                </p>
              )}
            </div>
            {canEditChargeAmount(editCharge) && (
              <div className="space-y-1">
                <FieldLabel htmlFor="edit-charge-reason">
                  Motivo da alteração de valor
                </FieldLabel>
                <Input
                  id="edit-charge-reason"
                  value={editReason}
                  onChange={(ev) => {
                    setEditReason(ev.target.value);
                    setEditAmountError("");
                  }}
                  maxLength={500}
                  aria-invalid={editAmountError && !editReason.trim() ? true : undefined}
                  aria-describedby={
                    editAmountError && !editReason.trim() ? "edit-charge-amount-err" : undefined
                  }
                  className="border-line-strong bg-ink text-cream"
                />
              </div>
            )}
            <div className="space-y-1">
              <FieldLabel htmlFor="edit-charge-due" required>
                Vencimento
              </FieldLabel>
              <DateField
                id="edit-charge-due"
                value={editDueDate || null}
                onChange={(iso) => {
                  chargeErrors.clear("editDue");
                  setEditDueDate(iso ?? "");
                }}
                required
                invalid={Boolean(chargeErrors.errors.editDue)}
                aria-describedby={chargeErrors.field("editDue")["aria-describedby"]}
              />
              <FieldError id={chargeErrors.errorId("editDue")}>{chargeErrors.errors.editDue}</FieldError>
            </div>
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => setEditCharge(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Guardar
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      )}

      {newOpen && (
        <AdminModal title="Nova cobrança" error={modalError} onClose={() => setNewOpen(false)} size="lg">
          <form className="space-y-3" onSubmit={submitNew} noValidate>
            <p className="text-xs text-muted">
              Cobrança avulsa (equipamento, evento, …). Fica pendente e aparece como «Avulsa» no período.
            </p>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-member-search">Sócio / atleta</FieldLabel>
              <Input
                id="new-member-search"
                value={newMemberSearch}
                onChange={(e) => setNewMemberSearch(e.target.value)}
                placeholder="Pesquisar por nome, email, n.º sócio"
                className="border-line-strong bg-ink text-cream"
              />
              <FieldLabel htmlFor="new-member-id" required>
                Escolher sócio
              </FieldLabel>
              <select
                id="new-member-id"
                className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                value={newMemberId}
                onChange={(e) => {
                  chargeErrors.clear("newMember");
                  setNewMemberId(e.target.value);
                }}
                required
                {...chargeErrors.field("newMember")}
              >
                <option value="">Escolher…</option>
                {newMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName}
                    {m.memberNumber ? ` (N.º ${m.memberNumber})` : ""}
                  </option>
                ))}
              </select>
              <FieldError id={chargeErrors.errorId("newMember")}>{chargeErrors.errors.newMember}</FieldError>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <FieldLabel htmlFor="new-charge-amount" required>
                  Valor
                </FieldLabel>
                <EuroInput
                  id="new-charge-amount"
                  value={newEuros}
                  onChange={(value) => {
                    chargeErrors.clear("newAmount");
                    setNewEuros(value);
                  }}
                  required
                  {...chargeErrors.field("newAmount")}
                />
                <FieldError id={chargeErrors.errorId("newAmount")}>{chargeErrors.errors.newAmount}</FieldError>
              </div>
              <div className="space-y-1">
                <FieldLabel htmlFor="new-charge-due" required>
                  Vencimento
                </FieldLabel>
                <DateField
                  id="new-charge-due"
                  value={newDueDate || null}
                  onChange={(iso) => {
                    chargeErrors.clear("newDue");
                    setNewDueDate(iso ?? "");
                  }}
                  required
                  invalid={Boolean(chargeErrors.errors.newDue)}
                  aria-describedby={chargeErrors.field("newDue")["aria-describedby"]}
                />
                <FieldError id={chargeErrors.errorId("newDue")}>{chargeErrors.errors.newDue}</FieldError>
              </div>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-charge-plan">Plano de quota (opcional)</FieldLabel>
              <select
                id="new-charge-plan"
                className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                value={newPlanId}
                onChange={(e) => setNewPlanId(e.target.value)}
              >
                <option value="">Sem plano / plano atual do sócio</option>
                {newPlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted">
                Sem escolha, a cobrança de um atleta fica sem plano e a de um sócio usa o plano de quota
                atual.
              </p>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-charge-desc">Descrição (opcional)</FieldLabel>
              <Textarea
                id="new-charge-desc"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                rows={2}
                maxLength={500}
              />
              <p className="text-xs text-muted">Guardada apenas na auditoria (a cobrança não tem campo de notas).</p>
            </div>
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => setNewOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Criar cobrança
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      )}

      {remindPreview && (
        <AdminModal
          title="Confirmar lembretes"
          description="Cada cobrança recebe no máximo um lembrete de cada tipo."
          error={modalError}
          onClose={() => setRemindPreview(null)}
          size="md"
        >
          <div className="space-y-3 text-sm text-cream/85">
            {(() => {
              const copy = reminderPreviewCopy(remindPreview);
              return (
                <>
                  <p>{copy.headline}</p>
                  {copy.details.length > 0 && (
                    <ul className="list-disc space-y-1 pl-5">
                      {copy.details.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  )}
                  {copy.skipped && <p className="text-muted">{copy.skipped}</p>}
                </>
              );
            })()}
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => setRemindPreview(null)}>
                Cancelar
              </Button>
              <Button
                type="button"
                disabled={busy || reminderQueueCount(remindPreview) === 0}
                onClick={confirmReminders}
              >
                Enviar agora
              </Button>
            </ModalActions>
          </div>
        </AdminModal>
      )}
    </BillingAccessGate>
  );
}
