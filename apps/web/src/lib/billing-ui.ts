import { formatCentsAsEuros } from "@vh/shared";
import { eurosInputToCents, type PaymentMethod } from "./billing";

export function formatEuroDisplay(cents: number): string {
  return `${formatCentsAsEuros(cents)} €`;
}

export function buildPaymentBody(input: {
  euros: string;
  method: PaymentMethod;
  remainingCents: number;
  reference?: string;
  notes?: string;
}): { method: PaymentMethod; amountCents: number; reference?: string; notes?: string } | null {
  const amountCents = eurosInputToCents(input.euros);
  if (amountCents == null || amountCents < 1 || amountCents > input.remainingCents) {
    return null;
  }
  const body: {
    method: PaymentMethod;
    amountCents: number;
    reference?: string;
    notes?: string;
  } = { method: input.method, amountCents };
  const reference = input.reference?.trim();
  const notes = input.notes?.trim();
  if (reference) body.reference = reference;
  if (notes) body.notes = notes;
  return body;
}

export function exportTruncatedMessage(truncated: boolean): string | null {
  return truncated
    ? "A exportação foi truncada (limite de linhas). Nem todas as cobranças estão no ficheiro."
    : null;
}

export function isWhatsAppActionVisible(charge: {
  status: string;
  whatsappUrl?: string | null;
}): boolean {
  return (
    Boolean(charge.whatsappUrl) &&
    (charge.status === "PENDING" || charge.status === "PARTIAL")
  );
}

export function navShowsEmailReminders(emailRemindersEnabled: boolean): boolean {
  return emailRemindersEnabled;
}

export function shouldShowConvertEnrollment(opts: {
  paymentsEnabled: boolean;
  isAdmin: boolean;
  erasedAt?: string | Date | null;
  alreadyConverted: boolean;
}): boolean {
  return (
    opts.paymentsEnabled &&
    opts.isAdmin &&
    !opts.erasedAt &&
    !opts.alreadyConverted
  );
}
