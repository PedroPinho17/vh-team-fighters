import { BadRequestException } from "@nestjs/common";
import { ChargeKind, ChargeStatus } from "@vh/database";

export type PeriodPaymentStatus = "PAID" | "UNPAID" | "PARTIAL" | "WAIVED" | "NONE";
export type PaymentListFilter = "all" | "paid" | "unpaid";

export const PERIOD_PAYMENT_LABEL: Record<PeriodPaymentStatus, string> = {
  PAID: "Pago",
  UNPAID: "Em falta",
  PARTIAL: "Parcial",
  WAIVED: "Isento",
  NONE: "Sem cobrança",
};

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** `YYYY-MM` for the current calendar month in Europe/Lisbon. */
export function lisbonYearMonth(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  if (!year || !month) {
    throw new BadRequestException("Não foi possível determinar o período.");
  }
  return `${year}-${month}`;
}

export function parseMemberPeriod(raw: string | undefined, now = new Date()): string {
  const value = (raw ?? "").trim() || lisbonYearMonth(now);
  if (!MONTH_RE.test(value)) {
    throw new BadRequestException("Período inválido. Use YYYY-MM.");
  }
  return value;
}

export function parsePaymentListFilter(raw: string | undefined): PaymentListFilter {
  const value = (raw ?? "all").trim() || "all";
  if (value === "all" || value === "paid" || value === "unpaid") return value;
  throw new BadRequestException("Filtro «paymentStatus» inválido (all, paid ou unpaid).");
}

export type PeriodChargeCounts = {
  total: number;
  paid: number;
  pending: number;
  partial: number;
  waived: number;
  /** PENDING/PARTIAL charges in the period whose due date has already passed. */
  overdue: number;
};

/**
 * Status of one member for a single YYYY-MM, from the charges of the enabled kinds.
 * Waived charges never block «Pago». A mix of paid and still-open charges is «Parcial».
 */
export function derivePeriodPaymentStatus(counts: PeriodChargeCounts): PeriodPaymentStatus {
  if (counts.total <= 0) return "NONE";
  if (counts.waived >= counts.total && counts.paid === 0 && counts.pending === 0 && counts.partial === 0) {
    return "WAIVED";
  }
  const open = counts.pending + counts.partial;
  if (open === 0 && counts.paid > 0) return "PAID";
  if (counts.partial > 0 || (counts.paid > 0 && open > 0)) return "PARTIAL";
  return "UNPAID";
}

export function matchesPaymentFilter(
  status: PeriodPaymentStatus,
  filter: PaymentListFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "paid") return status === "PAID";
  return status === "UNPAID" || status === "PARTIAL";
}

/** Charge kinds for a calendar-month snapshot (athletes: monthly fee only). */
export function kindsForMemberList(
  type: string | undefined,
  enabled: ChargeKind[],
): ChargeKind[] {
  if (type === "athlete") return enabled.filter((k) => k === ChargeKind.MONTHLY);
  if (type === "member") return enabled.filter((k) => k === ChargeKind.MEMBERSHIP);
  return enabled;
}

/** Charge kinds included in overdue / debt tallies (athletes: registration + monthly). */
export function kindsForMemberDebt(
  type: string | undefined,
  enabled: ChargeKind[],
): ChargeKind[] {
  if (type === "athlete") {
    return enabled.filter(
      (k) => k === ChargeKind.MONTHLY || k === ChargeKind.REGISTRATION,
    );
  }
  if (type === "member") return enabled.filter((k) => k === ChargeKind.MEMBERSHIP);
  return enabled;
}

/**
 * «Pagam» = no open charge among period kinds OR registration debt kinds.
 * Registration uses period INSCRICAO / INSC-YYYY-MM, so debt kinds are checked without the month period.
 */
export function paymentFilterSql(
  filter: PaymentListFilter,
  options?: { includeRegistrationDebt?: boolean },
): string | null {
  if (filter === "all") return null;
  const includeRegistration = options?.includeRegistrationDebt !== false;
  const inPeriod = `c."memberId" = m.id AND c.period = :payPeriod AND c.kind IN (:...payKinds)`;
  const openInPeriod = `EXISTS (SELECT 1 FROM "Charge" c WHERE ${inPeriod} AND c.status IN ('${ChargeStatus.PENDING}','${ChargeStatus.PARTIAL}'))`;
  const openRegistration = `EXISTS (
    SELECT 1 FROM "Charge" c
    WHERE c."memberId" = m.id
      AND c.kind = '${ChargeKind.REGISTRATION}'
      AND c.status IN ('${ChargeStatus.PENDING}','${ChargeStatus.PARTIAL}')
  )`;
  const registrationClause = includeRegistration ? ` OR ${openRegistration}` : "";
  const registrationNot = includeRegistration ? ` AND NOT (${openRegistration})` : "";
  if (filter === "paid") {
    return (
      `EXISTS (SELECT 1 FROM "Charge" c WHERE ${inPeriod} AND c.status = '${ChargeStatus.PAID}') ` +
      `AND NOT (${openInPeriod})${registrationNot}`
    );
  }
  return `(${openInPeriod}${registrationClause})`;
}

export function memberExportBasename(input: {
  type?: string;
  paymentStatus: PaymentListFilter;
  period: string;
}): string {
  const who = input.type === "member" ? "socios" : input.type === "both" ? "membros" : "atletas";
  const slug =
    input.paymentStatus === "paid"
      ? "pagantes"
      : input.paymentStatus === "unpaid"
        ? "em-falta"
        : "todos";
  return `${who}-${slug}-${input.period}`;
}
