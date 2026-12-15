"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EuroInput } from "@/components/ui/euro-input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import type { DefinicoesPagamentosState } from "./use-definicoes-pagamentos";

/** Registration fee and first-month proration. */
export function RegistrationForm({ screen }: { screen: DefinicoesPagamentosState }) {
  const {
    settingsErrors,
    settings,
    registrationEuros,
    setRegistrationEuros,
    prorateFirstMonth,
    setProrateFirstMonth,
    busy,
    saveSettings,
  } = screen;
  return (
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
  );
}

/** Due day and generation day of the monthly fees. */
export function BillingRulesForm({ screen }: { screen: DefinicoesPagamentosState }) {
  const {
    settingsErrors,
    settings,
    monthlyDueDay,
    setMonthlyDueDay,
    monthlyGenerateDay,
    setMonthlyGenerateDay,
    busy,
    saveBillingRules,
    billingExample,
  } = screen;
  return (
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
  );
}

/** Grace days, reminders, WhatsApp group and payment instructions. */
export function NoticesForm({ screen }: { screen: DefinicoesPagamentosState }) {
  const {
    settingsErrors,
    settings,
    groupName,
    setGroupName,
    graceDays,
    setGraceDays,
    daysBeforeDue,
    setDaysBeforeDue,
    daysAfterOverdue,
    setDaysAfterOverdue,
    paymentInstructions,
    setPaymentInstructions,
    busy,
    saveNotices,
  } = screen;
  return (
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
  );
}
