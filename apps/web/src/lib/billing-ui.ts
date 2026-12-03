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

/** Button label and fallback filename for /admin/pagamentos exports. */
export function chargesExportDescriptor(input: {
  period: string;
  status: string;
  overdueOnly: boolean;
  format: "csv" | "pdf";
}): { filename: string; label: string; apiStatus: string } {
  const period = input.period.trim() || "periodo";
  let slug = "todas";
  let label = "todas";
  let apiStatus = input.status;
  if (input.overdueOnly) {
    slug = "em-atraso";
    label = "em atraso";
  } else if (input.status === "PAID") {
    slug = "pagas";
    label = "pagas";
  } else if (input.status === "PENDING") {
    slug = "pendentes";
    label = "pendentes";
  } else if (input.status === "PARTIAL") {
    slug = "parciais";
    label = "parciais";
  } else if (input.status === "WAIVED") {
    slug = "isentas";
    label = "isentas";
  } else if (!input.status) {
    slug = "todas";
    label = "todas";
    apiStatus = "all";
  }
  return {
    filename: `cobrancas-${slug}-${period}.${input.format}`,
    label: `Exportar ${label} (${input.format.toUpperCase()})`,
    apiStatus,
  };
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

/** Exact API message for a convert-to-athlete 409 meaning "this enrollment is already converted". */
export const ALREADY_CONVERTED_MESSAGE = "Esta inscrição já foi convertida em atleta.";

/**
 * True only for the 409 that means the enrollment was already converted. Other 409s
 * (e.g. "Já existe um sócio com este número.") are form errors the admin can fix.
 */
export function isAlreadyConvertedConflict(status: number, message: string): boolean {
  return status === 409 && message.trim() === ALREADY_CONVERTED_MESSAGE;
}

export type PageInfo = {
  /** 1-based index of the first row shown (0 when empty). */
  from: number;
  /** 1-based index of the last row shown. */
  to: number;
  hasPrev: boolean;
  hasNext: boolean;
  /** Pagination controls are only needed when the list does not fit in one page. */
  needsPager: boolean;
};

export function pageInfo(page: number, limit: number, total: number, shown: number): PageInfo {
  const safePage = Math.max(1, Math.floor(page) || 1);
  const from = shown > 0 ? (safePage - 1) * limit + 1 : 0;
  const to = shown > 0 ? from + shown - 1 : 0;
  return {
    from,
    to,
    hasPrev: safePage > 1,
    hasNext: safePage * limit < total,
    needsPager: total > limit,
  };
}

/** "A mostrar 1–50 de 120" (or "A mostrar 0 de 0"). */
export function pageSummaryText(info: PageInfo, total: number): string {
  return info.to > 0 ? `A mostrar ${info.from}–${info.to} de ${total}` : `A mostrar 0 de ${total}`;
}

/** Emails a reminder run would queue (before due + overdue), from its dry-run result. */
export function reminderQueueCount(preview: { beforeDue: number; overdue: number }): number {
  return preview.beforeDue + preview.overdue;
}

/**
 * Plan options for a select: the active plans, plus the currently assigned plan when it
 * is inactive (so the select can still show it, as a disabled "<nome> (inativo)" option).
 */
export function planSelectOptions(
  activePlans: Array<{ id: string; name: string }>,
  current: { id: string; name: string; active?: boolean } | null | undefined,
): Array<{ id: string; label: string; disabled: boolean }> {
  const options = activePlans.map((p) => ({ id: p.id, label: p.name, disabled: false }));
  if (current && !activePlans.some((p) => p.id === current.id)) {
    options.unshift({ id: current.id, label: `${current.name} (inativo)`, disabled: true });
  }
  return options;
}
