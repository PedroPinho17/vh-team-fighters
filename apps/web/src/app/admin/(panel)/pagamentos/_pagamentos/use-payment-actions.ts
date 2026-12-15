"use client";

import { FormEvent, useMemo, useState } from "react";
import { formatCentsAsEuros } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import type { ChargeRow, PaymentMethod } from "@/lib/billing";
import {
  buildMemberPaymentBody,
  buildPaymentBody,
  buildPaymentUpdateBody,
  paymentUpdateFieldErrors,
} from "@/lib/billing-ui";
import type { PaymentRow } from "./types";
import { findUnpaidRegistration, payTotalCents } from "./utils";
import type { FieldErrors } from "./use-pagamentos";

/** Payments of a charge: register, waive, list / void and edit a payment. */
export function usePaymentActions({
  items,
  load,
  setBusy,
  setMsg,
  setModalError,
  chargeErrors,
}: {
  items: ChargeRow[];
  load: () => Promise<void>;
  setBusy: (busy: boolean) => void;
  setMsg: (msg: string) => void;
  setModalError: (message: string) => void;
  chargeErrors: FieldErrors;
}) {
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

  // Edit payment
  const [editPayment, setEditPayment] = useState<{ payment: PaymentRow; charge: ChargeRow } | null>(
    null,
  );
  const [editPayEuros, setEditPayEuros] = useState("");
  const [editPayMethod, setEditPayMethod] = useState<PaymentMethod>("CASH");
  const [editPayDate, setEditPayDate] = useState("");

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

  const unpaidRegistrationForPay = useMemo(
    () => (payCharge ? findUnpaidRegistration(items, payCharge) : null),
    [payCharge, items],
  );

  const payCombinedTotalCents = useMemo(
    () => payTotalCents(payCharge, payIncludeRegistration, unpaidRegistrationForPay),
    [payCharge, payIncludeRegistration, unpaidRegistrationForPay],
  );

  function openPay(c: ChargeRow) {
    setModalError("");
    setPayCharge(c);
    const reg = findUnpaidRegistration(items, c);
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

  return {
    payCharge,
    setPayCharge,
    payEuros,
    setPayEuros,
    payMethod,
    setPayMethod,
    payRef,
    setPayRef,
    payNotes,
    setPayNotes,
    payIncludeRegistration,
    setPayIncludeRegistration,
    waiveCharge,
    setWaiveCharge,
    waiveReason,
    setWaiveReason,
    voidCharge,
    setVoidCharge,
    voidPayments,
    setVoidPayments,
    editPayment,
    setEditPayment,
    editPayEuros,
    setEditPayEuros,
    editPayMethod,
    setEditPayMethod,
    editPayDate,
    setEditPayDate,
    openEditPayment,
    submitEditPayment,
    unpaidRegistrationForPay,
    payCombinedTotalCents,
    openPay,
    submitPay,
    submitWaive,
    openVoid,
    voidPayment,
  };
}
