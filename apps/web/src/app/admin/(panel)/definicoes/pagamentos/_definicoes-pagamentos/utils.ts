import { calculateMonthlyFeeCents, formatCentsAsEuros, parseEurosToCents } from "@vh/shared";
import { publishSite } from "@/hooks/use-admin-save";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import type { BillingSettings, PriceGroup, PriceGroupForm, BillingPatch } from "./types";

/** The public price list shows the price groups while «plans» is off: refresh it. */
export function refreshPublicPrices() {
  void publishSite(ADMIN_AREA_TAGS.plans);
}

export const emptyGroupForm = (nextOrder = 1): PriceGroupForm => ({
  name: "",
  monthlyEuros: "",
  addOnEuros: "",
  sortOrder: String(nextOrder),
  active: true,
  amountPendingConfirmation: false,
});

export function groupToForm(g: PriceGroup): PriceGroupForm {
  return {
    name: g.name,
    monthlyEuros: formatCentsAsEuros(g.monthlyPriceCents),
    addOnEuros: g.addOnPriceCents != null ? formatCentsAsEuros(g.addOnPriceCents) : "",
    sortOrder: String(g.sortOrder),
    active: g.active,
    amountPendingConfirmation: g.amountPendingConfirmation,
  };
}

export function parseGroupPayload(form: PriceGroupForm): {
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

/** Full PUT body: the saved settings with the form's fields on top; null before they load. */
export function billingPutBody(settings: BillingSettings | null, patch: BillingPatch) {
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
    reminderSendTime: settings.reminderSendTime ?? DEFAULT_REMINDER_SEND_TIME,
    whatsappGroupName: settings.whatsappGroupName ?? null,
    paymentInstructions: settings.paymentInstructions ?? null,
    ...patch,
  };
}

/** Monthly fee of an athlete in group A, plus group B when another one is chosen. */
export function simulateMonthlyFee(activeGroups: PriceGroup[], simGroupA: string, simGroupB: string) {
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
}

export const DEFAULT_REMINDER_SEND_TIME = "09:00";

/** «09:00» → «09h00»; anything else shows the 09:00 default. */
export function formatSendTime(sendTime: string): string {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(sendTime.trim());
  return match ? `${match[1]}h${match[2]}` : "09h00";
}

/**
 * Plain sentence under «Avisos e lembretes»: the day and hour each automatic email goes out.
 * Mirrors RemindersService.run: the reminder is due-day minus «Lembrete antes»; the overdue
 * notice needs the charge past the tolerance and «Aviso de atraso» days into it (at least 1).
 */
export function remindersExampleText(input: {
  monthlyDueDay: number;
  daysBeforeDue: number;
  graceDays: number;
  daysAfterOverdue: number;
  sendTime: string;
}): string {
  const due = input.monthlyDueDay;
  const at = `às ${formatSendTime(input.sendTime)}`;
  const reminderDay = due - input.daysBeforeDue;
  const reminder =
    input.daysBeforeDue === 0
      ? `no próprio dia ${due}`
      : reminderDay < 1
        ? "no fim do mês anterior"
        : `a dia ${reminderDay}`;
  const overdueDay = due + input.graceDays + Math.max(1, input.daysAfterOverdue);
  const overdue =
    overdueDay <= 28
      ? `a dia ${overdueDay}`
      : `${overdueDay - due} dias depois do dia ${due}, já no mês seguinte`;
  return `Envio automático (hora de Lisboa): o email de lembrete («pagar até dia ${due}») sai ${reminder} ${at}; o aviso de atraso sai ${overdue} ${at}.`;
}

/** Example sentence under the billing rules (overdue day capped at 28). */
export function billingExampleText(monthlyDueDay: number, monthlyGenerateDay: number, graceDays: number): string {
  const overdueDay =
    graceDays > 0 ? Math.min(28, monthlyDueDay + graceDays + 1) : Math.min(28, monthlyDueDay + 1);
  return `Exemplo: mensalidade gerada a dia ${monthlyGenerateDay}, último dia para pagar a dia ${monthlyDueDay}, em atraso a partir de dia ${overdueDay}.`;
}
