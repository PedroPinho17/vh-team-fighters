import { randomBytes } from "node:crypto";
import { BadRequestException } from "@nestjs/common";
import { BillingCycle, ChargeKind, ChargeStatus, PlanKind, REGISTRATION_PERIOD } from "@vh/database";
import type { SelectQueryBuilder } from "typeorm";
import type { Charge } from "@vh/database";
import { formatCentsAsEuros } from "@vh/shared";

/** Calendar parts for `now` in Europe/Lisbon. */
export function lisbonDate(now = new Date()): {
  year: number;
  month: number;
  day: number;
  /** `YYYY-MM-DD` */
  ymd: string;
  /** `YYYY-MM` */
  yearMonth: string;
  daysInMonth: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const day = Number(parts.find((p) => p.type === "day")?.value);
  if (!year || !month || !day) {
    throw new BadRequestException("Não foi possível determinar a data em Lisboa.");
  }
  const ymd = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const yearMonth = ymd.slice(0, 7);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { year, month, day, ymd, yearMonth, daysInMonth };
}

/** Today as `YYYY-MM-DD` in Europe/Lisbon (preferred for billing due dates). */
export function todayLisbonDateString(now = new Date()): string {
  return lisbonDate(now).ymd;
}

/** Today as `YYYY-MM-DD` in UTC. Prefer `todayLisbonDateString` for billing. */
export function todayUtcDateString(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Display euros without the currency suffix, e.g. `30,50`. */
export function formatEurosPlain(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const frac = String(Math.abs(cents % 100)).padStart(2, "0");
  return `${whole},${frac}`;
}

/**
 * `"remaining/days"` for the Lisbon month of `now` (today counts).
 * Example: the 20th of a 31-day month is `"12/31"`.
 */
/** `"remaining/days"` from already-resolved Lisbon calendar parts (today counts). */
export function prorationRatioFor(parts: { day: number; daysInMonth: number }): string {
  const remainingDaysIncludingToday = parts.daysInMonth - parts.day + 1;
  return `${remainingDaysIncludingToday}/${parts.daysInMonth}`;
}

export function currentMonthProrationRatio(now = new Date()): string {
  return prorationRatioFor(lisbonDate(now));
}

/** Apply a stored `"numerator/denominator"` ratio. Missing or invalid ratio returns `fullCents`. */
export function applyProrationRatio(fullCents: number, ratio: string | null | undefined): number {
  if (!ratio) return fullCents;
  const match = /^(\d+)\/(\d+)$/.exec(ratio);
  if (!match) return fullCents;
  const numerator = Number(match[1]);
  const denominator = Number(match[2]);
  if (!denominator || numerator > denominator) return fullCents;
  return Math.round((fullCents * numerator) / denominator);
}

/** Prorate a full-month fee for the remaining days of the Lisbon calendar month (inclusive of today). */
export function prorateMonthlyCents(fullCents: number, now = new Date()): number {
  return applyProrationRatio(fullCents, currentMonthProrationRatio(now));
}

/** Last inclusive calendar day before a charge counts as overdue (due + grace). */
export function addDaysIsoDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Charges with dueDate on or before this date are overdue given `graceDays` and `today`. */
export function overdueBeforeDate(today: string, graceDays = 0): string {
  return addDaysIsoDate(today, -graceDays);
}

export function isChargeOverdue(
  status: ChargeStatus,
  dueDate: string,
  today = todayLisbonDateString(),
  graceDays = 0,
): boolean {
  return (
    (status === ChargeStatus.PENDING || status === ChargeStatus.PARTIAL) &&
    addDaysIsoDate(dueDate, graceDays) < today
  );
}

const MONTHLY_PERIOD_RE = /^(\d{4})-(\d{2})$/;

function monthPeriodBounds(period: string): { start: string; end: string } | null {
  const m = MONTHLY_PERIOD_RE.exec(period);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  const start = `${period}-01`;
  const next =
    month === 12
      ? `${year + 1}-01-01`
      : `${year}-${String(month + 1).padStart(2, "0")}-01`;
  return { start, end: next };
}

/**
 * When `period` is YYYY-MM, also match inscrição / avulsas whose due date or creation
 * falls in that calendar month.
 */
export function applyChargePeriodFilter(
  qb: SelectQueryBuilder<Charge>,
  period: string,
  alias = "c",
): void {
  const bounds = monthPeriodBounds(period.trim());
  if (!bounds) {
    qb.andWhere(`${alias}.period = :period`, { period });
    return;
  }
  qb.andWhere(
    `(
      ${alias}.period = :period OR (
        (${alias}.period = :regPeriod OR ${alias}.period LIKE 'OO%') AND (
          (${alias}."dueDate" >= :monthStart AND ${alias}."dueDate" < :monthEnd) OR
          (${alias}."createdAt" >= :monthStartTs AND ${alias}."createdAt" < :monthEndTs)
        )
      )
    )`,
    {
      period,
      regPeriod: REGISTRATION_PERIOD,
      monthStart: bounds.start,
      monthEnd: bounds.end,
      monthStartTs: new Date(`${bounds.start}T00:00:00.000Z`),
      monthEndTs: new Date(`${bounds.end}T00:00:00.000Z`),
    },
  );
}

export function remainingCents(amountCents: number, paidCents: number): number {
  return Math.max(0, amountCents - paidCents);
}

export function chargeStatusFromPaid(
  amountCents: number,
  paidCents: number,
): ChargeStatus {
  // 0 EUR owed is settled (including an override to 0 with nothing paid).
  if (paidCents >= amountCents) return ChargeStatus.PAID;
  if (paidCents <= 0) return ChargeStatus.PENDING;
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

/**
 * One-off charges share the (memberId, planId, period) unique key with generated ones, and
 * `Charge.period` is `varchar(10)`. A synthetic period `OO` + 8 hex chars (exactly 10)
 * keeps every one-off distinct from `YYYY-MM` / `YYYY` and from other one-offs.
 */
export const ONE_OFF_PERIOD_RE = /^OO[0-9a-f]{8}$/;

export function newOneOffPeriod(): string {
  return `OO${randomBytes(4).toString("hex")}`;
}

export function isOneOffPeriod(period: string): boolean {
  return ONE_OFF_PERIOD_RE.test(period);
}

/** `YYYY-MM-DD` that is a real calendar day. */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** paidAt may be up to one day ahead (timezone slack), never further. */
export const MAX_FUTURE_PAID_AT_MS = 24 * 60 * 60 * 1000;

/** Parse a client-supplied paidAt; 400 when invalid or more than a day in the future. */
export function parsePaidAt(raw: string): Date {
  const paidAt = new Date(raw);
  if (Number.isNaN(paidAt.getTime())) {
    throw new BadRequestException("Data de pagamento inválida.");
  }
  if (paidAt.getTime() > Date.now() + MAX_FUTURE_PAID_AT_MS) {
    throw new BadRequestException("A data de pagamento não pode estar no futuro.");
  }
  return paidAt;
}

export function moduleKeyForKind(kind: PlanKind | ChargeKind): "payments" | "membership" {
  if (kind === PlanKind.MEMBERSHIP || kind === ChargeKind.MEMBERSHIP) return "membership";
  return "payments";
}

export function chargeKindFromPlan(planKind: PlanKind): ChargeKind {
  return planKind === PlanKind.MEMBERSHIP ? ChargeKind.MEMBERSHIP : ChargeKind.MONTHLY;
}

/** Map API / filter aliases to persisted Charge.kind values. */
export function parseChargeKindFilter(raw: string): ChargeKind {
  if ((Object.values(ChargeKind) as string[]).includes(raw)) {
    return raw as ChargeKind;
  }
  if (raw === PlanKind.TRAINING) return ChargeKind.MONTHLY;
  if (raw === PlanKind.MEMBERSHIP) return ChargeKind.MEMBERSHIP;
  throw new Error("invalid");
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
  return formatCentsAsEuros(cents);
}
