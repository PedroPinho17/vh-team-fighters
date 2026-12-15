"use client";

import { FormEvent, useEffect, useState } from "react";
import { plural } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { useFieldErrors } from "@/hooks/use-field-errors";
import { useBillingAccess } from "@/components/admin/billing-access";
import { adminDownload, currentPeriodYear, type ChargeRow, type PlanKind } from "@/lib/billing";
import {
  chargesExportDescriptor,
  exportTruncatedMessage,
  generatePeriodError,
  reminderResultMessage,
} from "@/lib/billing-ui";
import type { GenerateResult, ReminderResult } from "./types";
import { useChargesList } from "./use-charges-list";
import { usePaymentActions } from "./use-payment-actions";
import { useChargeEditing } from "./use-charge-editing";

export type FieldErrors = ReturnType<typeof useFieldErrors>;
export type BillingAccess = ReturnType<typeof useBillingAccess>;

/** State and actions of the Pagamentos screen; the parts in this folder render it. */
export function usePagamentos() {
  const access = useBillingAccess({ requireEither: true });
  const [notifyOpen, setNotifyOpen] = useState(false);
  /** «Enviar notificação» opened from one row: that athlete and that charge. */
  const [notifyCharge, setNotifyCharge] = useState<ChargeRow | null>(null);
  const [historyKey, setHistoryKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  /** Error for the open modal, rendered inside it (the page message sits behind the overlay). */
  const [modalError, setModalError] = useState("");
  /** Field errors of the open modal (only one is open at a time). */
  const chargeErrors = useFieldErrors("charges");
  const resetChargeErrors = chargeErrors.reset;
  const list = useChargesList({ access, setMsg });
  const { items, period, status, overdueOnly, queryString, load } = list;
  const payments = usePaymentActions({ items, load, setBusy, setMsg, setModalError, chargeErrors });
  const { payCharge, waiveCharge, editPayment } = payments;
  const editing = useChargeEditing({ load, setBusy, setMsg, setModalError, chargeErrors });
  const { newOpen, editCharge } = editing;

  const [genOpen, setGenOpen] = useState(false);
  const [genPeriod, setGenPeriod] = useState(currentPeriodYear());

  const [remindPreview, setRemindPreview] = useState<ReminderResult | null>(null);

  // A modal that opens (or closes) starts without field errors.
  useEffect(() => {
    resetChargeErrors();
  }, [genOpen, payCharge, waiveCharge, editPayment, editCharge, newOpen, resetChargeErrors]);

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

  return {
    ...list,
    ...payments,
    ...editing,
    access,
    notifyOpen,
    setNotifyOpen,
    notifyCharge,
    setNotifyCharge,
    historyKey,
    setHistoryKey,
    busy,
    setBusy,
    msg,
    setMsg,
    modalError,
    setModalError,
    chargeErrors,
    resetChargeErrors,
    genOpen,
    setGenOpen,
    genPeriod,
    setGenPeriod,
    remindPreview,
    setRemindPreview,
    onGenerate,
    onExport,
    downloadReceipt,
    previewReminders,
    confirmReminders,
  };
}

export type PagamentosState = ReturnType<typeof usePagamentos>;
