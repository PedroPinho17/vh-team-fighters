import { MAX_CHARGE_AMOUNT_CENTS, formatCurrency, periodLabelPt, plural } from "@vh/shared";
import {
  CHARGE_KIND_LABEL,
  CHARGE_STATUS_LABEL,
  eurosInputToCents,
  formatDatePt,
  type ChargeRow,
  type PaymentMethod,
} from "./billing";
import type { NotificationChargeContext } from "./notifications";

/** Lump-sum payment against a member's open charges (oldest first). */
export function buildMemberPaymentBody(input: {
  memberId: string;
  euros: string;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
  paidAt?: string;
}): {
  memberId: string;
  amountCents: number;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
  paidAt?: string;
} | null {
  const amountCents = eurosInputToCents(input.euros);
  if (!input.memberId || amountCents == null || amountCents < 1) return null;
  const body: {
    memberId: string;
    amountCents: number;
    method: PaymentMethod;
    reference?: string;
    notes?: string;
    paidAt?: string;
  } = { memberId: input.memberId, amountCents, method: input.method };
  const reference = input.reference?.trim();
  const notes = input.notes?.trim();
  if (reference) body.reference = reference;
  if (notes) body.notes = notes;
  if (input.paidAt?.trim()) body.paidAt = input.paidAt.trim();
  return body;
}

export function formatEuroDisplay(cents: number): string {
  return formatCurrency(cents);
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

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** One-off charges carry a synthetic period (`OO` + 8 hex); show a readable label. */
export function isOneOffPeriod(period: string): boolean {
  return /^OO[0-9a-f]{8}$/.test(period);
}

export function chargePeriodLabel(period: string): string {
  return isOneOffPeriod(period) ? "Avulsa" : period;
}

/** What «Enviar notificação» shows about the charge it was opened from (payments row). */
export function chargeNotificationContext(
  c: Pick<ChargeRow, "kind" | "period" | "remainingCents" | "dueDate" | "status" | "isOverdue">,
): NotificationChargeContext {
  const overdue = c.isOverdue && (c.status === "PENDING" || c.status === "PARTIAL");
  return {
    kindLabel: CHARGE_KIND_LABEL[c.kind] ?? c.kind,
    periodLabel: isOneOffPeriod(c.period) ? "Avulsa" : periodLabelPt(c.period),
    remainingLabel: formatEuroDisplay(c.remainingCents),
    dueLabel: formatDatePt(c.dueDate),
    isOverdue: overdue,
    statusLabel: overdue ? "Em atraso" : (CHARGE_STATUS_LABEL[c.status] ?? c.status),
  };
}

/** Pending or partial charges can change amount through the override endpoint (reason required). */
export function canEditChargeAmount(charge: { status: string }): boolean {
  return charge.status === "PENDING" || charge.status === "PARTIAL";
}

/** Hard delete is only allowed with no payments and not PAID; otherwise use «Isentar». */
/** «Descarregar comprovativo (PDF)» in Pagamentos → Mais. */
export function canDownloadPaymentReceipt(opts: {
  moduleEnabled: boolean;
  paidCents: number;
}): boolean {
  return opts.moduleEnabled && opts.paidCents > 0;
}

export function canDeleteCharge(charge: { status: string; paidCents: number }): boolean {
  return charge.status !== "PAID" && charge.paidCents === 0;
}

export function buildOneOffBody(input: {
  memberId: string;
  euros: string;
  dueDate: string;
  planId?: string;
  description?: string;
}): {
  memberId: string;
  amountCents: number;
  dueDate: string;
  planId?: string;
  description?: string;
} | null {
  const amountCents = eurosInputToCents(input.euros);
  if (!input.memberId || amountCents == null || amountCents < 1) return null;
  // Same ceiling as the API for any single charge.
  if (amountCents > MAX_CHARGE_AMOUNT_CENTS) return null;
  if (!DATE_RE.test(input.dueDate)) return null;
  const body: {
    memberId: string;
    amountCents: number;
    dueDate: string;
    planId?: string;
    description?: string;
  } = { memberId: input.memberId, amountCents, dueDate: input.dueDate };
  if (input.planId) body.planId = input.planId;
  const description = input.description?.trim();
  if (description) body.description = description;
  return body;
}

const OVERRIDE_MAX_CENTS = MAX_CHARGE_AMOUNT_CENTS;

/**
 * Due date only. Amount changes go through `buildChargeOverrideBody` (reason required).
 * `null` = invalid date; `{}` = nothing changed.
 */
export function buildChargeUpdateBody(
  charge: { dueDate: string },
  input: { dueDate: string },
): { dueDate?: string } | null {
  if (!DATE_RE.test(input.dueDate)) return null;
  if (input.dueDate === charge.dueDate.slice(0, 10)) return {};
  return { dueDate: input.dueDate };
}

/**
 * Override payload when the amount changed. `null` = invalid amount or missing reason.
 * `undefined` = amount did not change (no override call).
 */
export function buildChargeOverrideBody(
  charge: { amountCents: number },
  input: { euros: string; reason: string },
): { amountCents: number; reason: string } | null | undefined {
  const amountCents = eurosInputToCents(input.euros);
  if (amountCents == null || amountCents < 0 || amountCents > OVERRIDE_MAX_CENTS) return null;
  if (amountCents === charge.amountCents) return undefined;
  const reason = input.reason.trim();
  if (!reason) return null;
  return { amountCents, reason };
}

/** Only the fields that changed. `null` = invalid input; `{}` = nothing changed. */
export function buildPaymentUpdateBody(
  payment: { amountCents: number; method: PaymentMethod; paidAt: string },
  input: { euros: string; method: PaymentMethod; paidAt: string },
): { amountCents?: number; method?: PaymentMethod; paidAt?: string } | null {
  const amountCents = eurosInputToCents(input.euros);
  if (amountCents == null || amountCents < 1) return null;
  if (!DATE_RE.test(input.paidAt)) return null;
  const body: { amountCents?: number; method?: PaymentMethod; paidAt?: string } = {};
  if (amountCents !== payment.amountCents) body.amountCents = amountCents;
  if (input.method !== payment.method) body.method = input.method;
  // Keep the original time of day unless the day itself changed.
  if (input.paidAt !== payment.paidAt.slice(0, 10)) body.paidAt = `${input.paidAt}T12:00:00.000Z`;
  return body;
}

/** «Nova cobrança»: one message per invalid field (docs/ux-checklist.md §2). */
export function oneOffFieldErrors(input: { memberId: string; euros: string; dueDate: string }): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.memberId) errors.newMember = "Escolhe o sócio ou atleta.";
  const cents = eurosInputToCents(input.euros);
  if (cents == null || cents < 1 || cents > MAX_CHARGE_AMOUNT_CENTS) {
    errors.newAmount = `Indica um valor entre 0,01 € e ${formatEuroDisplay(MAX_CHARGE_AMOUNT_CENTS)}.`;
  }
  if (!DATE_RE.test(input.dueDate)) errors.newDue = "Indica uma data de vencimento válida.";
  return errors;
}

/** «Editar pagamento»: one message per invalid field. */
export function paymentUpdateFieldErrors(input: { euros: string; paidAt: string }): Record<string, string> {
  const errors: Record<string, string> = {};
  const cents = eurosInputToCents(input.euros);
  if (cents == null || cents < 1) errors.editPayAmount = "Indica um valor válido (a partir de 0,01 €).";
  if (!DATE_RE.test(input.paidAt)) errors.editPayDate = "Indica uma data de pagamento válida.";
  return errors;
}

/** «Gerar quotas»: YYYY (annual plans) or YYYY-MM (monthly). */
export function generatePeriodError(period: string): string | null {
  return /^\d{4}(-(0[1-9]|1[0-2]))?$/.test(period.trim())
    ? null
    : "Indica o período como AAAA ou AAAA-MM (por exemplo, 2026 ou 2026-03).";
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

/** Exact API message of the 409 meaning "this request was already converted into an athlete". */
export const ALREADY_CONVERTED_MESSAGE = "Este pedido de inscrição já foi convertido em atleta.";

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

export type ReminderPreviewCounts = {
  beforeDue: number;
  overdue: number;
  skippedAlreadySent: number;
  skippedNoEmail: number;
};

/**
 * Copy of the «Enviar lembretes por email» confirmation: what goes out and what is left
 * out, with proper pt-PT plurals («1 email», «0 emails»).
 */
export function reminderPreviewCopy(preview: ReminderPreviewCounts): {
  headline: string;
  details: string[];
  skipped: string | null;
} {
  const total = reminderQueueCount(preview);
  const details: string[] = [];
  if (preview.beforeDue > 0) {
    details.push(`${plural(preview.beforeDue, "lembrete", "lembretes")} de vencimento próximo`);
  }
  if (preview.overdue > 0) {
    details.push(`${plural(preview.overdue, "aviso", "avisos")} de pagamento em atraso`);
  }
  const skippedParts: string[] = [];
  if (preview.skippedAlreadySent > 0) {
    skippedParts.push(
      `${plural(preview.skippedAlreadySent, "cobrança já foi lembrada", "cobranças já foram lembradas")} antes`,
    );
  }
  if (preview.skippedNoEmail > 0) {
    skippedParts.push(
      `${plural(preview.skippedNoEmail, "cobrança não tem", "cobranças não têm")} email do atleta nem do encarregado`,
    );
  }
  return {
    headline:
      total === 0
        ? "Não há lembretes por enviar neste momento."
        : total === 1
          ? "Vai ser enviado 1 email:"
          : `Vão ser enviados ${plural(total, "email", "emails")}:`,
    details,
    skipped: skippedParts.length ? `Ficam de fora: ${skippedParts.join("; ")}.` : null,
  };
}

/** Result line after the reminders were queued. */
export function reminderResultMessage(result: {
  enqueued: number;
  skippedAlreadySent: number;
  skippedNoEmail: number;
}): string {
  const parts = [`${plural(result.enqueued, "email posto", "emails postos")} na fila de envio`];
  if (result.skippedAlreadySent > 0) {
    parts.push(`${plural(result.skippedAlreadySent, "já lembrado", "já lembrados")} antes`);
  }
  if (result.skippedNoEmail > 0) {
    parts.push(`${plural(result.skippedNoEmail, "sem email", "sem email")}`);
  }
  return `Lembretes: ${parts.join(" · ")}.`;
}
