"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { formatCentsAsEuros } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { useBillingAccess } from "@/components/admin/billing-access";
import { useFieldErrors } from "@/hooks/use-field-errors";
import type { BillingSettings, PriceGroup, AdminModality, PriceGroupForm } from "./types";
import { DEFAULT_REMINDER_SEND_TIME, emptyGroupForm } from "./utils";

/** Billing settings, price groups and modalities, loaded together, and the page messages. */
export function useBillingSettingsData() {
  const access = useBillingAccess({ requirePayments: true });
  /** Field errors of the four forms on this page (keys are distinct per field). */
  const settingsErrors = useFieldErrors("billing-settings");
  const [settings, setSettings] = useState<BillingSettings | null>(null);
  const [registrationEuros, setRegistrationEuros] = useState("");
  const [prorateFirstMonth, setProrateFirstMonth] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [monthlyDueDay, setMonthlyDueDay] = useState(8);
  const [monthlyGenerateDay, setMonthlyGenerateDay] = useState(1);
  const [graceDays, setGraceDays] = useState(0);
  const [daysBeforeDue, setDaysBeforeDue] = useState(3);
  const [daysAfterOverdue, setDaysAfterOverdue] = useState(1);
  const [sendTime, setSendTime] = useState(DEFAULT_REMINDER_SEND_TIME);
  const [paymentInstructions, setPaymentInstructions] = useState("");
  const [modalitiesLoadError, setModalitiesLoadError] = useState("");
  const [simGroupA, setSimGroupA] = useState("");
  const [simGroupB, setSimGroupB] = useState("");

  const [groups, setGroups] = useState<PriceGroup[]>([]);
  const [modalities, setModalities] = useState<AdminModality[]>([]);
  const [modalityBusy, setModalityBusy] = useState<string | null>(null);

  const [editingGroupId, setEditingGroupId] = useState<string | "new" | null>(null);
  const [groupForm, setGroupForm] = useState<PriceGroupForm>(() => emptyGroupForm());

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [ensureResult, setEnsureResult] = useState("");

  const sortedGroups = useMemo(
    () => [...groups].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [groups],
  );

  const activeGroups = useMemo(
    () => sortedGroups.filter((g) => g.active),
    [sortedGroups],
  );

  const modalitiesWithoutGroup = useMemo(
    () => modalities.filter((m) => !m.priceGroupId),
    [modalities],
  );

  const load = useCallback(async () => {
    setModalitiesLoadError("");
    const [billing, priceGroups, modsResult] = await Promise.all([
      adminFetch<BillingSettings>("/api/admin/billing-settings"),
      adminFetch<{ items: PriceGroup[] }>("/api/admin/price-groups"),
      adminFetch<AdminModality[]>("/api/admin/modalities").then(
        (mods) => ({ ok: true as const, mods }),
        (err) => ({
          ok: false as const,
          error: err instanceof Error ? err.message : "Erro ao carregar modalidades.",
        }),
      ),
    ]);
    setSettings(billing);
    setRegistrationEuros(formatCentsAsEuros(billing.registrationFeeCents));
    setProrateFirstMonth(billing.prorateFirstMonth);
    setGroupName(billing.whatsappGroupName ?? "");
    setMonthlyDueDay(billing.monthlyDueDay);
    setMonthlyGenerateDay(billing.monthlyGenerateDay);
    setGraceDays(billing.graceDaysBeforeOverdue);
    setDaysBeforeDue(billing.daysBeforeDueReminder);
    setDaysAfterOverdue(billing.daysAfterOverdueReminder);
    setSendTime(billing.reminderSendTime ?? DEFAULT_REMINDER_SEND_TIME);
    setPaymentInstructions(billing.paymentInstructions ?? "");
    setGroups(priceGroups.items ?? []);
    if (modsResult.ok) {
      setModalities(modsResult.mods);
    } else {
      setModalities([]);
      setModalitiesLoadError(modsResult.error);
    }
    const active = (priceGroups.items ?? []).filter((g) => g.active);
    if (active[0]) setSimGroupA(active[0].id);
    if (active[1]) setSimGroupB(active[1].id);
  }, []);

  useEffect(() => {
    if (!access.ready || !access.roleOk) return;
    load().catch((err) => setMsg(err instanceof Error ? err.message : "Erro ao carregar."));
  }, [access.ready, access.roleOk, load]);

  return {
    access,
    settingsErrors,
    settings,
    setSettings,
    registrationEuros,
    setRegistrationEuros,
    prorateFirstMonth,
    setProrateFirstMonth,
    groupName,
    setGroupName,
    monthlyDueDay,
    setMonthlyDueDay,
    monthlyGenerateDay,
    setMonthlyGenerateDay,
    graceDays,
    setGraceDays,
    daysBeforeDue,
    setDaysBeforeDue,
    daysAfterOverdue,
    setDaysAfterOverdue,
    sendTime,
    setSendTime,
    paymentInstructions,
    setPaymentInstructions,
    modalitiesLoadError,
    setModalitiesLoadError,
    simGroupA,
    setSimGroupA,
    simGroupB,
    setSimGroupB,
    groups,
    setGroups,
    modalities,
    setModalities,
    modalityBusy,
    setModalityBusy,
    editingGroupId,
    setEditingGroupId,
    groupForm,
    setGroupForm,
    busy,
    setBusy,
    msg,
    setMsg,
    ensureResult,
    setEnsureResult,
    sortedGroups,
    activeGroups,
    modalitiesWithoutGroup,
    load,
  };
}

export type BillingSettingsData = ReturnType<typeof useBillingSettingsData>;
