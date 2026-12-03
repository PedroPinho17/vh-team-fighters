import { BadRequestException } from "@nestjs/common";
import { BillingCycle, ChargeStatus, PlanKind } from "@vh/database";

/** Today as `YYYY-MM-DD` in UTC. */
export function todayUtcDateString(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function isChargeOverdue(
  status: ChargeStatus,
  dueDate: string,
  today = todayUtcDateString(),
): boolean {
  return (
    (status === ChargeStatus.PENDING || status === ChargeStatus.PARTIAL) &&
    dueDate < today
  );
}

export function remainingCents(amountCents: number, paidCents: number): number {
  return Math.max(0, amountCents - paidCents);
}

export function chargeStatusFromPaid(
  amountCents: number,
  paidCents: number,
): ChargeStatus {
  if (paidCents <= 0) return ChargeStatus.PENDING;
  if (paidCents >= amountCents) return ChargeStatus.PAID;
  return ChargeStatus.PARTIAL;
}

/** Validate and classify a billing period string. */
export function parsePeriod(period: string): {
  period: string;
  cycle: BillingCycle;
  year: number;
  month: number | null;
} {
  const monthly = /^(\d{4})-(\d{2})$/.exec(period);
  if (monthly) {
    const year = Number(monthly[1]);
    const month = Number(monthly[2]);
    if (month < 1 || month > 12) {
      throw new BadRequestException("Período mensal inválido (mês 01–12).");
    }
    return { period, cycle: BillingCycle.MONTHLY, year, month };
  }
  const annual = /^(\d{4})$/.exec(period);
  if (annual) {
    return {
      period,
      cycle: BillingCycle.ANNUAL,
      year: Number(annual[1]),
      month: null,
    };
  }
  throw new BadRequestException(
    "Período inválido. Use YYYY-MM para mensalidades ou YYYY para quotas anuais.",
  );
}

export function assertPeriodMatchesCycle(period: string, cycle: BillingCycle): string {
  const parsed = parsePeriod(period);
  if (parsed.cycle !== cycle) {
    throw new BadRequestException(
      cycle === BillingCycle.MONTHLY
        ? "Planos mensais exigem período no formato YYYY-MM."
        : "Planos anuais exigem período no formato YYYY.",
    );
  }
  return parsed.period;
}

/** Compute due date `YYYY-MM-DD` from period + dueDay (1..28). */
export function dueDateFromPeriod(
  period: string,
  dueDay: number,
  cycle: BillingCycle,
): string {
  const parsed = parsePeriod(period);
  assertPeriodMatchesCycle(period, cycle);
  const day = Math.min(Math.max(dueDay, 1), 28);
  if (cycle === BillingCycle.ANNUAL) {
    return `${parsed.year}-01-${String(day).padStart(2, "0")}`;
  }
  return `${parsed.year}-${String(parsed.month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function moduleKeyForKind(kind: PlanKind): "payments" | "membership" {
  return kind === PlanKind.TRAINING ? "payments" : "membership";
}

/**
 * A cell a spreadsheet could evaluate: starts with = + - @ tab or CR, also after
 * leading spaces / no-break spaces (apps that trim on import would still run it).
 */
export const CSV_FORMULA_PREFIX = /^[\s ]*[=+\-@\t\r]/;

/** Neutralize spreadsheet formula injection in CSV cells. */
export function csvSafeCell(value: string | number | null | undefined): string {
  const raw = value == null ? "" : String(value);
  const formula = CSV_FORMULA_PREFIX.test(raw);
  const needsQuote = /[;"\n\r]/.test(raw) || formula;
  let cell = raw;
  if (formula) cell = `'${cell}`;
  if (needsQuote || cell.includes('"')) {
    return `"${cell.replace(/"/g, '""')}"`;
  }
  return cell;
}

export function buildCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const lines = [
    headers.map(csvSafeCell).join(";"),
    ...rows.map((row) => row.map(csvSafeCell).join(";")),
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function formatEurosCsv(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const frac = String(Math.abs(cents % 100)).padStart(2, "0");
  return `${whole},${frac}`;
}
