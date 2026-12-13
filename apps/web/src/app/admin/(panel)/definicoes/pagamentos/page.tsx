"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { calculateMonthlyFeeCents, formatCentsAsEuros, parseEurosToCents, plural } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import {
  BillingAccessGate,
  useBillingAccess,
} from "@/components/admin/billing-access";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { ResponsiveTable } from "@/components/admin/responsive-table";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EuroInput } from "@/components/ui/euro-input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { useFieldErrors } from "@/hooks/use-field-errors";
import {
  billingRulesErrors,
  noticesErrors,
  priceGroupErrors,
  registrationFeeErrors,
} from "@/lib/billing-settings-form";
import { nextListOrder, ORDER_FIELD_HINT } from "@/lib/next-list-order";
import { focusFirstInvalidField } from "@/lib/form-ux";
import { publishSite } from "@/hooks/use-admin-save";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";

/** The public price list shows the price groups while «plans» is off: refresh it. */
function refreshPublicPrices() {
  void publishSite(ADMIN_AREA_TAGS.plans);
}

type BillingSettings = {
  id: string;
  registrationFeeCents: number;
  chargeRegistrationOnReactivate: boolean;
  prorateFirstMonth: boolean;
  /** Name of the club WhatsApp group, shown when sending a group notice. */
  whatsappGroupName?: string | null;
  monthlyDueDay: number;
  monthlyGenerateDay: number;
  graceDaysBeforeOverdue: number;
  daysBeforeDueReminder: number;
  daysAfterOverdueReminder: number;
  paymentInstructions?: string | null;
  updatedAt: string;
};

type PriceGroup = {
  id: string;
  name: string;
  monthlyPriceCents: number;
  addOnPriceCents: number | null;
  sortOrder: number;
  active: boolean;
  amountPendingConfirmation: boolean;
};

type AdminModality = {
  id: string;
  name: string;
  slug: string;
  priceGroupId?: string | null;
};

type PriceGroupForm = {
  name: string;
  monthlyEuros: string;
  addOnEuros: string;
  sortOrder: string;
  active: boolean;
  amountPendingConfirmation: boolean;
};

const emptyGroupForm = (nextOrder = 1): PriceGroupForm => ({
  name: "",
  monthlyEuros: "",
  addOnEuros: "",
  sortOrder: String(nextOrder),
  active: true,
  amountPendingConfirmation: false,
});

function groupToForm(g: PriceGroup): PriceGroupForm {
  return {
    name: g.name,
    monthlyEuros: formatCentsAsEuros(g.monthlyPriceCents),
    addOnEuros: g.addOnPriceCents != null ? formatCentsAsEuros(g.addOnPriceCents) : "",
    sortOrder: String(g.sortOrder),
    active: g.active,
    amountPendingConfirmation: g.amountPendingConfirmation,
  };
}

function parseGroupPayload(form: PriceGroupForm): {
  name: string;
  monthlyPriceCents: number;
  addOnPriceCents: number | null;
  sortOrder: number;
  active: boolean;
  amountPendingConfirmation: boolean;
} | null {
  const monthly = parseEurosToCents(form.monthlyEuros.trim());
  if (!form.name.trim() || !monthly.ok || monthly.value == null) return null;
  let addOnPriceCents: number | null = null;
  const addOnTrim = form.addOnEuros.trim();
  if (addOnTrim) {
    const addOn = parseEurosToCents(addOnTrim);
    if (!addOn.ok || addOn.value == null) return null;
    addOnPriceCents = addOn.value;
  }
  const sortOrder = Number.parseInt(form.sortOrder, 10);
  return {
    name: form.name.trim(),
    monthlyPriceCents: monthly.value,
    addOnPriceCents,
    sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
    active: form.active,
    amountPendingConfirmation: form.amountPendingConfirmation,
  };
}

export default function AdminDefinicoesPagamentosPage() {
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

  function billingPutBody(
    patch: Partial<{
      registrationFeeCents: number;
      prorateFirstMonth: boolean;
      whatsappGroupName: string | null;
      monthlyDueDay: number;
      monthlyGenerateDay: number;
      graceDaysBeforeOverdue: number;
      daysBeforeDueReminder: number;
      daysAfterOverdueReminder: number;
      paymentInstructions: string | null;
    }>,
  ) {
    if (!settings) return null;
    return {
      registrationFeeCents: settings.registrationFeeCents,
      chargeRegistrationOnReactivate: settings.chargeRegistrationOnReactivate,
      prorateFirstMonth: settings.prorateFirstMonth,
      monthlyDueDay: settings.monthlyDueDay,
      monthlyGenerateDay: settings.monthlyGenerateDay,
      graceDaysBeforeOverdue: settings.graceDaysBeforeOverdue,
      daysBeforeDueReminder: settings.daysBeforeDueReminder,
      daysAfterOverdueReminder: settings.daysAfterOverdueReminder,
      whatsappGroupName: settings.whatsappGroupName ?? null,
      paymentInstructions: settings.paymentInstructions ?? null,
      ...patch,
    };
  }

  async function saveNotices(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!settings) return;
    if (settingsErrors.show(noticesErrors({ graceDays, daysBeforeDue, daysAfterOverdue }), e.currentTarget)) return;
    const body = billingPutBody({
      graceDaysBeforeOverdue: graceDays,
      daysBeforeDueReminder: daysBeforeDue,
      daysAfterOverdueReminder: daysAfterOverdue,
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
    const body = billingPutBody({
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
      const body = billingPutBody({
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

  function openNewGroup() {
    settingsErrors.reset();
    setEditingGroupId("new");
    setGroupForm(emptyGroupForm(nextListOrder(groups.map((g) => g.sortOrder))));
  }

  function openEditGroup(g: PriceGroup) {
    settingsErrors.reset();
    setEditingGroupId(g.id);
    setGroupForm(groupToForm(g));
  }

  function closeGroupEditor() {
    setEditingGroupId(null);
    setGroupForm(emptyGroupForm(nextListOrder(groups.map((g) => g.sortOrder))));
  }

  async function saveGroup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    if (settingsErrors.show(priceGroupErrors(groupForm), formEl)) return;
    if (!formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const payload = parseGroupPayload(groupForm);
    if (!payload) return;
    setBusy(true);
    setMsg("");
    try {
      if (editingGroupId === "new") {
        await adminFetch("/api/admin/price-groups", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setMsg("Grupo de preços criado.");
      } else if (editingGroupId) {
        await adminFetch(`/api/admin/price-groups/${editingGroupId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setMsg("Grupo de preços atualizado.");
      }
      refreshPublicPrices();
      await load();
      closeGroupEditor();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro ao guardar o grupo.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteGroup(g: PriceGroup) {
    if (
      !(await confirmDanger({
        text: `Eliminar o grupo «${g.name}»? Só é possível se não estiver associado a modalidades.`,
      }))
    ) {
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      await adminFetch(`/api/admin/price-groups/${g.id}`, { method: "DELETE" });
      setMsg("Grupo eliminado.");
      refreshPublicPrices();
      await load();
      if (editingGroupId === g.id) closeGroupEditor();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro ao eliminar.");
    } finally {
      setBusy(false);
    }
  }

  async function setModalityGroup(modalityId: string, priceGroupId: string | null) {
    setModalityBusy(modalityId);
    setMsg("");
    try {
      await adminFetch(
        `/api/admin/billing-settings/modalities/${encodeURIComponent(modalityId)}/price-group`,
        {
          method: "PATCH",
          body: JSON.stringify({ priceGroupId }),
        },
      );
      setModalities((prev) =>
        prev.map((m) => (m.id === modalityId ? { ...m, priceGroupId } : m)),
      );
      refreshPublicPrices();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro ao associar o grupo.");
    } finally {
      setModalityBusy(null);
    }
  }

  const priceSimulator = useMemo(() => {
    const a = activeGroups.find((g) => g.id === simGroupA);
    const b = activeGroups.find((g) => g.id === simGroupB);
    if (!a) return null;
    const inputs = [
      {
        id: a.id,
        monthlyPriceCents: a.monthlyPriceCents,
        addOnPriceCents: a.addOnPriceCents,
        active: true,
      },
    ];
    if (b && b.id !== a.id) {
      inputs.push({
        id: b.id,
        monthlyPriceCents: b.monthlyPriceCents,
        addOnPriceCents: b.addOnPriceCents,
        active: true,
      });
    }
    return calculateMonthlyFeeCents(inputs);
  }, [activeGroups, simGroupA, simGroupB]);

  const billingExample = useMemo(() => {
    const overdueDay =
      graceDays > 0 ? Math.min(28, monthlyDueDay + graceDays + 1) : Math.min(28, monthlyDueDay + 1);
    return `Exemplo: mensalidade gerada a dia ${monthlyGenerateDay}, último dia para pagar a dia ${monthlyDueDay}, em atraso a partir de dia ${overdueDay}.`;
  }, [monthlyDueDay, monthlyGenerateDay, graceDays]);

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

  return (
    <BillingAccessGate access={access} title="Pagamentos">
      <div className="mx-auto max-w-4xl space-y-8">
        <div>
          <p className="text-sm text-muted">
            <Link href="/admin/definicoes" className="text-accent-bright underline hover:text-cream">
              Definições
            </Link>
            {" · "}
            Pagamentos
          </p>
          <h1 className="mt-2 font-display text-4xl sm:text-5xl">Pagamentos</h1>
          <p className="mt-2 text-sm text-muted">
            Valores automáticos de inscrição e mensalidades por grupos de modalidades.
          </p>
        </div>

        {msg && <p className="text-sm text-cream/85">{msg}</p>}

        <form
          onSubmit={saveSettings}
          noValidate
          className="space-y-4 border border-line bg-panel p-5 text-cream"
        >
          <h2 className="font-semibold">Inscrição</h2>
          <div className="space-y-1">
            <FieldLabel htmlFor="registration-fee" required>
              Valor da inscrição
            </FieldLabel>
            <EuroInput
              id="registration-fee"
              value={registrationEuros}
              onChange={(value) => {
                settingsErrors.clear("registrationFee");
                setRegistrationEuros(value);
              }}
              required
              className="max-w-xs border-line-strong bg-ink text-cream"
              {...settingsErrors.field("registrationFee")}
            />
            <FieldError id={settingsErrors.errorId("registrationFee")}>
              {settingsErrors.errors.registrationFee}
            </FieldError>
          </div>
          <p className="text-xs text-muted">
            Um atleta que regressa (de «Em pausa» ou «Saiu») paga apenas a mensalidade do mês em que volta;
            a taxa de inscrição não é cobrada de novo.
          </p>
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={prorateFirstMonth}
              onChange={(e) => setProrateFirstMonth(e.target.checked)}
            />
            <span>Proporcional no 1.º mês (cobrança no mês de entrada)</span>
          </label>
          <Button type="submit" disabled={busy || !settings}>
            {busy ? "A guardar…" : "Guardar inscrição"}
          </Button>
        </form>

        <form onSubmit={saveBillingRules} noValidate className="space-y-4 border border-line bg-panel p-5 text-cream">
          <h2 className="font-semibold">Regras de cobrança</h2>
          <p className="text-sm text-muted">
            Dia de vencimento das mensalidades e dia em que o sistema gera cobranças novas (job diário).
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="monthly-due-day" required>
                Dia de vencimento (1–28)
              </FieldLabel>
              <Input
                id="monthly-due-day"
                type="number"
                min={1}
                max={28}
                value={monthlyDueDay}
                onChange={(e) => {
                  settingsErrors.clear("monthlyDueDay");
                  setMonthlyDueDay(Number(e.target.value));
                }}
                className="mt-1 max-w-xs border-line-strong bg-ink text-cream"
                required
                {...settingsErrors.field("monthlyDueDay")}
              />
              <FieldError id={settingsErrors.errorId("monthlyDueDay")}>{settingsErrors.errors.monthlyDueDay}</FieldError>
            </div>
            <div>
              <FieldLabel htmlFor="monthly-generate-day" required>
                Dia de geração (1–28)
              </FieldLabel>
              <Input
                id="monthly-generate-day"
                type="number"
                min={1}
                max={28}
                value={monthlyGenerateDay}
                onChange={(e) => {
                  settingsErrors.clear("monthlyGenerateDay");
                  setMonthlyGenerateDay(Number(e.target.value));
                }}
                className="mt-1 max-w-xs border-line-strong bg-ink text-cream"
                required
                {...settingsErrors.field("monthlyGenerateDay")}
              />
              <FieldError id={settingsErrors.errorId("monthlyGenerateDay")}>
                {settingsErrors.errors.monthlyGenerateDay}
              </FieldError>
            </div>
          </div>
          <p className="rounded-md border border-line bg-ink/50 p-3 text-xs text-cream/85">{billingExample}</p>
          <Button type="submit" disabled={busy || !settings}>
            {busy ? "A guardar…" : "Guardar regras"}
          </Button>
        </form>

        <form onSubmit={saveNotices} noValidate className="space-y-4 border border-line bg-panel p-5 text-cream">
          <h2 className="font-semibold">Avisos e lembretes</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <FieldLabel htmlFor="grace-days">Tolerância (dias)</FieldLabel>
              <Input
                id="grace-days"
                type="number"
                min={0}
                max={15}
                value={graceDays}
                onChange={(e) => {
                  settingsErrors.clear("graceDays");
                  setGraceDays(Number(e.target.value));
                }}
                className="mt-1 border-line-strong bg-ink text-cream"
                {...settingsErrors.field("graceDays")}
              />
              <FieldError id={settingsErrors.errorId("graceDays")}>{settingsErrors.errors.graceDays}</FieldError>
            </div>
            <div>
              <FieldLabel htmlFor="days-before-due">Lembrete antes (dias)</FieldLabel>
              <Input
                id="days-before-due"
                type="number"
                min={0}
                max={15}
                value={daysBeforeDue}
                onChange={(e) => {
                  settingsErrors.clear("daysBeforeDue");
                  setDaysBeforeDue(Number(e.target.value));
                }}
                className="mt-1 border-line-strong bg-ink text-cream"
                {...settingsErrors.field("daysBeforeDue")}
              />
              <FieldError id={settingsErrors.errorId("daysBeforeDue")}>{settingsErrors.errors.daysBeforeDue}</FieldError>
            </div>
            <div>
              <FieldLabel htmlFor="days-after-overdue">Aviso de atraso (dias)</FieldLabel>
              <Input
                id="days-after-overdue"
                type="number"
                min={0}
                max={30}
                value={daysAfterOverdue}
                onChange={(e) => {
                  settingsErrors.clear("daysAfterOverdue");
                  setDaysAfterOverdue(Number(e.target.value));
                }}
                className="mt-1 border-line-strong bg-ink text-cream"
                {...settingsErrors.field("daysAfterOverdue")}
              />
              <FieldError id={settingsErrors.errorId("daysAfterOverdue")}>
                {settingsErrors.errors.daysAfterOverdue}
              </FieldError>
            </div>
          </div>
          <div className="space-y-1">
            <FieldLabel htmlFor="whatsapp-group-name">Nome do grupo do WhatsApp</FieldLabel>
            <Input
              id="whatsapp-group-name"
              value={groupName}
              maxLength={120}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Ex.: Atletas do clube"
              aria-describedby="whatsapp-group-name-hint"
              className="max-w-md border-line-strong bg-ink text-cream"
            />
            <FieldHint id="whatsapp-group-name-hint">
              Opcional. Aparece ao enviar um aviso geral para o grupo, para saberes qual escolher no WhatsApp.
            </FieldHint>
          </div>
          <div className="space-y-1">
            <FieldLabel htmlFor="payment-instructions">Instruções de pagamento</FieldLabel>
            <Textarea
              id="payment-instructions"
              value={paymentInstructions}
              onChange={(e) => setPaymentInstructions(e.target.value)}
              rows={3}
              maxLength={4000}
              placeholder="IBAN, MB WAY, morada para pagamentos…"
              className="border-line-strong bg-ink text-cream"
            />
            <FieldHint id="payment-instructions-hint">
              Incluídas nos emails de lembrete quando preenchidas.
            </FieldHint>
          </div>
          <Button type="submit" variant="secondary" disabled={busy || !settings}>
            {busy ? "A guardar…" : "Guardar avisos"}
          </Button>
        </form>

        <div className="space-y-4 border border-line bg-panel p-5 text-cream">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Grupos de preços</h2>
            <Button type="button" size="sm" variant="secondary" onClick={openNewGroup}>
              Novo grupo
            </Button>
          </div>
          <p className="text-sm text-muted">
            Cada modalidade fica associada a um grupo. Com mais do que um grupo ativo, o atleta paga o
            mensal mais alto do grupo principal e os restantes como adicional (ou o valor do adicional
            definido no grupo).
          </p>
          {activeGroups.length > 0 && (
            <div className="rounded-md border border-line bg-ink/40 p-3 text-sm">
              <p className="font-medium text-cream">Simulador</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <select
                  className="h-11 rounded-md border border-line-strong bg-field px-3 text-sm text-cream"
                  value={simGroupA}
                  onChange={(e) => setSimGroupA(e.target.value)}
                >
                  {activeGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <select
                  className="h-11 rounded-md border border-line-strong bg-field px-3 text-sm text-cream"
                  value={simGroupB}
                  onChange={(e) => setSimGroupB(e.target.value)}
                >
                  <option value="">— Só um grupo —</option>
                  {activeGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              {priceSimulator && (
                <p className="mt-2 text-cream/90">
                  Mensalidade sugerida:{" "}
                  <strong>{formatCentsAsEuros(priceSimulator.suggestedAmountCents)} €</strong>
                </p>
              )}
            </div>
          )}
          <AdminListBody
            loading={false}
            empty={!groups.length}
            emptyTitle="Sem grupos de preços."
            emptyDescription="Cria pelo menos um para associar às modalidades."
            actionLabel="Novo grupo"
            onAction={openNewGroup}
            skeletonRows={4}
            skeletonCols={5}
          >
          <ResponsiveTable
            label="Grupos de preços"
            variant="plain"
            rows={sortedGroups}
            rowKey={(g) => g.id}
            minTableWidth={640}
            columns={[
              {
                key: "name",
                header: "Nome",
                card: "title",
                cell: (g) => <p className="font-medium">{g.name}</p>,
              },
              {
                key: "monthly",
                header: "Mensal",
                className: "whitespace-nowrap",
                cell: (g) => `${formatCentsAsEuros(g.monthlyPriceCents)} €`,
              },
              {
                key: "addon",
                header: "Adicional",
                className: "whitespace-nowrap",
                cell: (g) => (g.addOnPriceCents != null ? `${formatCentsAsEuros(g.addOnPriceCents)} €` : "—"),
              },
              {
                key: "state",
                header: "Estado",
                card: "badge",
                className: "text-xs text-muted",
                cell: (g) => (g.active ? "Ativo" : "Inativo"),
              },
            ]}
            actions={(g) => (
              <>
                <Button type="button" size="sm" variant="outline" onClick={() => openEditGroup(g)}>
                  Editar
                </Button>
                <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={() => deleteGroup(g)}>
                  Eliminar
                </Button>
              </>
            )}
          />
          </AdminListBody>
        </div>

        {editingGroupId && (
          <AdminModal
            title={editingGroupId === "new" ? "Novo grupo" : "Editar grupo"}
            onClose={closeGroupEditor}
            size="lg"
          >
              <form onSubmit={saveGroup} noValidate className="space-y-3">
                <div>
                  <FieldLabel htmlFor="pg-name" required>
                    Nome
                  </FieldLabel>
                  <Input
                    id="pg-name"
                    value={groupForm.name}
                    onChange={(e) => {
                      settingsErrors.clear("groupName");
                      setGroupForm((f) => ({ ...f, name: e.target.value }));
                    }}
                    required
                    {...settingsErrors.field("groupName")}
                  />
                  <FieldError id={settingsErrors.errorId("groupName")}>{settingsErrors.errors.groupName}</FieldError>
                </div>
                <div>
                  <FieldLabel htmlFor="pg-monthly" required>
                    Mensal
                  </FieldLabel>
                  <EuroInput
                    id="pg-monthly"
                    value={groupForm.monthlyEuros}
                    onChange={(euros) => {
                      settingsErrors.clear("groupMonthly");
                      setGroupForm((f) => ({ ...f, monthlyEuros: euros }));
                    }}
                    required
                    {...settingsErrors.field("groupMonthly")}
                  />
                  <FieldError id={settingsErrors.errorId("groupMonthly")}>{settingsErrors.errors.groupMonthly}</FieldError>
                </div>
                <div>
                  <FieldLabel htmlFor="pg-addon">Adicional (opcional)</FieldLabel>
                  <EuroInput
                    id="pg-addon"
                    value={groupForm.addOnEuros}
                    onChange={(euros) => {
                      settingsErrors.clear("groupAddOn");
                      setGroupForm((f) => ({ ...f, addOnEuros: euros }));
                    }}
                    placeholder="Vazio = igual ao mensal"
                    {...settingsErrors.field("groupAddOn")}
                  />
                  <FieldError id={settingsErrors.errorId("groupAddOn")}>{settingsErrors.errors.groupAddOn}</FieldError>
                </div>
                <div>
                  <FieldLabel htmlFor="pg-sort">Ordem</FieldLabel>
                  <Input
                    id="pg-sort"
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    value={groupForm.sortOrder}
                    onChange={(e) => setGroupForm((f) => ({ ...f, sortOrder: e.target.value }))}
                    aria-describedby="pg-sort-hint"
                  />
                  <FieldHint id="pg-sort-hint">{ORDER_FIELD_HINT}</FieldHint>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={groupForm.active}
                    onChange={(e) => setGroupForm((f) => ({ ...f, active: e.target.checked }))}
                  />
                  Ativo
                </label>
                <ModalActions>
                  <Button type="submit" disabled={busy}>
                    Guardar
                  </Button>
                  <Button type="button" variant="outline" onClick={closeGroupEditor}>
                    Cancelar
                  </Button>
                </ModalActions>
              </form>
          </AdminModal>
        )}

        <div className="space-y-4 border border-line bg-panel p-5 text-cream">
          <h2 className="font-semibold">Modalidades e grupos</h2>
          {modalitiesLoadError && (
            <p className="text-sm text-amber-200/90" role="alert">
              {modalitiesLoadError} Podes guardar regras e grupos; associa as modalidades quando a lista
              voltar a carregar.
            </p>
          )}
          {modalitiesWithoutGroup.length > 0 && (
            <p className="text-sm text-amber-200/90">
              {modalitiesWithoutGroup.length === 1
                ? `A modalidade «${modalitiesWithoutGroup[0]?.name}» não tem grupo de preços — as mensalidades automáticas podem ficar incompletas.`
                : `${modalitiesWithoutGroup.length} modalidades sem grupo de preços — as mensalidades automáticas podem ficar incompletas.`}
            </p>
          )}
          <AdminListBody
            loading={false}
            empty={!modalities.length}
            emptyTitle="Sem modalidades registadas."
            skeletonRows={3}
            skeletonCols={2}
          >
          <ul className="space-y-3">
            {modalities.map((m) => (
              <li
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-ink p-3"
              >
                <span className="font-medium">{m.name}</span>
                <select
                  className="h-11 min-w-[12rem] rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 sm:pointer-fine:h-9"
                  value={m.priceGroupId ?? ""}
                  disabled={modalityBusy === m.id}
                  onChange={(e) =>
                    void setModalityGroup(m.id, e.target.value ? e.target.value : null)
                  }
                >
                  <option value="">— Sem grupo —</option>
                  {activeGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                  {m.priceGroupId &&
                    !activeGroups.some((g) => g.id === m.priceGroupId) &&
                    groups
                      .filter((g) => g.id === m.priceGroupId)
                      .map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} (inativo)
                        </option>
                      ))}
                </select>
              </li>
            ))}
          </ul>
          </AdminListBody>
        </div>

        <div className="space-y-3 border border-line bg-panel p-5 text-cream">
          <h2 className="font-semibold">Mensalidades</h2>
          <p className="text-sm text-muted">
            Cria cobranças mensais em falta para atletas ativos (fluxo automático).
          </p>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => void runEnsureMonthly()}>
            Verificar mensalidades em falta
          </Button>
          {ensureResult && <p className="text-sm text-cream/85">{ensureResult}</p>}
        </div>
      </div>
    </BillingAccessGate>
  );
}