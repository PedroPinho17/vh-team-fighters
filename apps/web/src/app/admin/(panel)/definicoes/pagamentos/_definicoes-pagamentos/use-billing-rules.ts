"use client";

import { FormEvent, useMemo } from "react";
import { formatCentsAsEuros, parseEurosToCents, plural } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { confirm } from "@/lib/admin-dialog";
import { billingRulesErrors, noticesErrors, registrationFeeErrors } from "@/lib/billing-settings-form";
import type { BillingSettings } from "./types";
import { billingPutBody, billingExampleText, DEFAULT_REMINDER_SEND_TIME, remindersExampleText } from "./utils";
import type { BillingSettingsData } from "./use-billing-settings-data";

/** Registration, billing rules and notices forms, and the monthly check. */
export function useBillingRules(base: BillingSettingsData) {
  const {
    settingsErrors,
    settings,
    setSettings,
    registrationEuros,
    setRegistrationEuros,
    prorateFirstMonth,
    groupName,
    setGroupName,
    monthlyDueDay,
    setMonthlyDueDay,
    monthlyGenerateDay,
    setMonthlyGenerateDay,
    graceDays,
    daysBeforeDue,
    daysAfterOverdue,
    sendTime,
    setSendTime,
    paymentInstructions,
    setPaymentInstructions,
    setBusy,
    setMsg,
    setEnsureResult,
  } = base;
  async function saveNotices(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!settings) return;
    if (settingsErrors.show(noticesErrors({ graceDays, daysBeforeDue, daysAfterOverdue, sendTime }), e.currentTarget)) return;
    const body = billingPutBody(settings, {
      graceDaysBeforeOverdue: graceDays,
      daysBeforeDueReminder: daysBeforeDue,
      daysAfterOverdueReminder: daysAfterOverdue,
      reminderSendTime: sendTime.trim(),
      whatsappGroupName: groupName.trim(),
      paymentInstructions: paymentInstructions.trim() || null,
    });
    if (!body) return;
    setBusy(true);
    setMsg("");
    try {
      const saved = await adminFetch<BillingSettings>("/api/admin/billing-settings", {
        method: "PUT",
        body: JSON.stringify(body),
      });
      setSettings(saved);
      setGroupName(saved.whatsappGroupName ?? "");
      setSendTime(saved.reminderSendTime ?? DEFAULT_REMINDER_SEND_TIME);
      setPaymentInstructions(saved.paymentInstructions ?? "");
      setMsg("Avisos e lembretes guardados.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Não foi possível guardar.");
    } finally {
      setBusy(false);
    }
  }

  async function saveBillingRules(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!settings) return;
    if (settingsErrors.show(billingRulesErrors({ monthlyDueDay, monthlyGenerateDay }), e.currentTarget)) return;
    const body = billingPutBody(settings, {
      monthlyDueDay,
      monthlyGenerateDay,
    });
    if (!body) return;
    setBusy(true);
    setMsg("");
    try {
      const saved = await adminFetch<BillingSettings>("/api/admin/billing-settings", {
        method: "PUT",
        body: JSON.stringify(body),
      });
      setSettings(saved);
      setMonthlyDueDay(saved.monthlyDueDay);
      setMonthlyGenerateDay(saved.monthlyGenerateDay);
      setMsg("Regras de cobrança guardadas.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Não foi possível guardar.");
    } finally {
      setBusy(false);
    }
  }

  async function saveSettings(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    if (settingsErrors.show(registrationFeeErrors(registrationEuros), formEl)) return;
    const parsed = parseEurosToCents(registrationEuros.trim());
    if (!parsed.ok || parsed.value == null) return;
    setBusy(true);
    setMsg("");
    try {
      const body = billingPutBody(settings, {
        registrationFeeCents: parsed.value,
        prorateFirstMonth,
      });
      if (!body) return;
      const saved = await adminFetch<BillingSettings>("/api/admin/billing-settings", {
        method: "PUT",
        body: JSON.stringify(body),
      });
      setSettings(saved);
      setRegistrationEuros(formatCentsAsEuros(saved.registrationFeeCents));
      setMsg("Definições de inscrição guardadas.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro ao guardar.");
    } finally {
      setBusy(false);
    }
  }

  const billingExample = useMemo(
    () => billingExampleText(monthlyDueDay, monthlyGenerateDay, graceDays),
    [monthlyDueDay, monthlyGenerateDay, graceDays],
  );

  const remindersExample = useMemo(
    () =>
      remindersExampleText({
        monthlyDueDay: settings?.monthlyDueDay ?? monthlyDueDay,
        daysBeforeDue,
        graceDays,
        daysAfterOverdue,
        sendTime,
      }),
    [settings?.monthlyDueDay, monthlyDueDay, daysBeforeDue, graceDays, daysAfterOverdue, sendTime],
  );

  async function runEnsureMonthly() {
    if (
      !(await confirm({
        text: "Verificar e criar mensalidades em falta para todos os atletas ativos no mês atual?",
      }))
    ) {
      return;
    }
    setBusy(true);
    setEnsureResult("");
    setMsg("");
    try {
      const result = await adminFetch<{ period: string; created: number; skipped: number }>(
        "/api/admin/charges/ensure-monthly",
        { method: "POST", body: JSON.stringify({}) },
      );
      setEnsureResult(
        `Período ${result.period}: ${plural(result.created, "criada", "criadas")}, ${plural(result.skipped, "ignorada", "ignoradas")}.`,
      );
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro na verificação.");
    } finally {
      setBusy(false);
    }
  }

  return {
    saveNotices,
    saveBillingRules,
    saveSettings,
    billingExample,
    remindersExample,
    runEnsureMonthly,
  };
}
