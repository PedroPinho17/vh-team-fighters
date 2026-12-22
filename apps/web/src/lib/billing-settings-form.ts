import { parseEurosToCents } from "@vh/shared";

/**
 * Definições > Pagamentos: one pt-PT message per invalid field (docs/ux-checklist.md §2).
 * Same limits as the inputs (`min` / `max`) and the API.
 */

function wholeInRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

function rangeMessage(min: number, max: number): string {
  return `Indica um número inteiro entre ${min} e ${max}.`;
}

export function registrationFeeErrors(euros: string): Record<string, string> {
  const parsed = parseEurosToCents(euros.trim());
  return parsed.ok && parsed.value != null
    ? {}
    : { registrationFee: "Indica o valor da inscrição em euros (por exemplo, 25,00)." };
}

export function billingRulesErrors(input: {
  monthlyDueDay: number;
  monthlyGenerateDay: number;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!wholeInRange(input.monthlyDueDay, 1, 28)) errors.monthlyDueDay = rangeMessage(1, 28);
  if (!wholeInRange(input.monthlyGenerateDay, 1, 28)) errors.monthlyGenerateDay = rangeMessage(1, 28);
  return errors;
}

export function noticesErrors(input: {
  graceDays: number;
  daysBeforeDue: number;
  daysAfterOverdue: number;
  /** HH:MM, 24 h (Europe/Lisbon). Left out by older callers: not checked. */
  sendTime?: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input.sendTime !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.sendTime.trim())) {
    errors.sendTime = "Indica uma hora válida no formato HH:MM (ex.: 09:00).";
  }
  if (!wholeInRange(input.graceDays, 0, 15)) errors.graceDays = rangeMessage(0, 15);
  if (!wholeInRange(input.daysBeforeDue, 0, 15)) errors.daysBeforeDue = rangeMessage(0, 15);
  if (!wholeInRange(input.daysAfterOverdue, 0, 30)) errors.daysAfterOverdue = rangeMessage(0, 30);
  return errors;
}

export function priceGroupErrors(form: {
  name: string;
  monthlyEuros: string;
  addOnEuros: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.name.trim()) errors.groupName = "Indica o nome do grupo.";
  const monthly = parseEurosToCents(form.monthlyEuros.trim());
  if (!monthly.ok || monthly.value == null) {
    errors.groupMonthly = "Indica o valor mensal em euros (por exemplo, 30,00).";
  }
  if (form.addOnEuros.trim()) {
    const addOn = parseEurosToCents(form.addOnEuros.trim());
    if (!addOn.ok || addOn.value == null) {
      errors.groupAddOn = "Valor inválido. Indica euros (por exemplo, 15,00) ou deixa vazio.";
    }
  }
  return errors;
}
