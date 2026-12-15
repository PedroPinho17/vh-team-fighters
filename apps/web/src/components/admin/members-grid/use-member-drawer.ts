"use client";

import { type FormEvent, useMemo, useState } from "react";
import { formatCentsAsEuros, parseEurosToCents } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { type ChargeRow, type PaymentMethod, PAYMENT_METHOD_LABEL } from "@/lib/billing";
import { buildMemberPaymentBody, formatEuroDisplay } from "@/lib/billing-ui";
import {
  type MemberHistoryEntry,
  type MemberHistoryResponse,
  MEMBER_HISTORY_LIMIT,
} from "@/lib/member-history";
import { type MembersGridMode, asDetailList, asOpenDebtCents } from "@/lib/members-list";
import {
  DRAWER_CHARGES_LIMIT,
  type AdminModality,
  type DrawerTab,
  type ChargesListResponse,
  type MemberDetail,
} from "./types";
import type { FieldErrors } from "./use-members-grid";

/** Detail drawer of one athlete / member: summary, history, payment and charge override. */
export function useMemberDrawer({
  mode,
  modalityOptions,
  loadMembers,
  setMsg,
  setBusy,
  setNotice,
  memberErrors,
}: {
  mode: MembersGridMode;
  modalityOptions: AdminModality[];
  loadMembers: () => Promise<void>;
  setMsg: (msg: string) => void;
  setBusy: (busy: boolean) => void;
  setNotice: (notice: string) => void;
  memberErrors: FieldErrors;
}) {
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

  return {
    detailId,
    detail,
    drawerError,
    payMethod,
    setPayMethod,
    payEuros,
    setPayEuros,
    payRef,
    setPayRef,
    payNotes,
    setPayNotes,
    overrideCharge,
    setOverrideCharge,
    overrideEuros,
    setOverrideEuros,
    overrideReason,
    setOverrideReason,
    drawerTab,
    history,
    historyLoading,
    historyError,
    openDetailCharges,
    detailDebtCents,
    detailMissingPriceGroup,
    loadHistory,
    reloadDrawer,
    selectDrawerTab,
    openDetail,
    closeDetail,
    showError,
    changeRegistration,
    submitMemberPayment,
    openOverride,
    submitOverride,
  };
}
