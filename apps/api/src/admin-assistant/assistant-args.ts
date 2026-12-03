import { BadRequestException } from "@nestjs/common";
import { PlanKind } from "@vh/database";
import { parsePeriod } from "../billing/billing.utils";
import { ENROLLMENT_CAP, REVENUE_MONTH_CAP } from "./assistant.types";

export function optionalString(value: unknown): string | undefined {
  if (value == null || value === "") return undefined;
  if (typeof value !== "string") {
    throw new BadRequestException("Argumento de texto inválido.");
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}

export function requireName(value: unknown): string {
  const name = optionalString(value);
  if (!name || name.length < 2) {
    throw new BadRequestException("Indica um nome com pelo menos 2 caracteres.");
  }
  if (name.length > 120) {
    throw new BadRequestException("Nome demasiado longo.");
  }
  return name;
}

export function optionalKind(
  value: unknown,
  enabled: PlanKind[],
): PlanKind | undefined {
  if (value == null || value === "") return undefined;
  if (value !== PlanKind.TRAINING && value !== PlanKind.MEMBERSHIP) {
    throw new BadRequestException("Tipo inválido (TRAINING ou MEMBERSHIP).");
  }
  const kind = value as PlanKind;
  if (!enabled.includes(kind)) {
    throw new BadRequestException(
      kind === PlanKind.TRAINING
        ? "O módulo «payments» está desactivado."
        : "O módulo «membership» está desactivado.",
    );
  }
  return kind;
}

export function optionalPeriod(value: unknown): string | undefined {
  const period = optionalString(value);
  if (!period) return undefined;
  return parsePeriod(period).period;
}

export function parseMonth(value: unknown, label: string): string {
  const raw = optionalString(value);
  if (!raw || !/^\d{4}-\d{2}$/.test(raw)) {
    throw new BadRequestException(`${label} inválido (use YYYY-MM).`);
  }
  const parsed = parsePeriod(raw);
  if (parsed.month == null) {
    throw new BadRequestException(`${label} inválido (use YYYY-MM).`);
  }
  return parsed.period;
}

/** Inclusive YYYY-MM range; max REVENUE_MONTH_CAP months. */
export function parseMonthRange(fromRaw: unknown, toRaw: unknown): { from: string; to: string } {
  const from = parseMonth(fromRaw, "from");
  const to = parseMonth(toRaw, "to");
  if (from > to) {
    throw new BadRequestException("O intervalo de meses é inválido (from > to).");
  }
  const months = monthDiff(from, to) + 1;
  if (months > REVENUE_MONTH_CAP) {
    throw new BadRequestException(
      `O intervalo não pode exceder ${REVENUE_MONTH_CAP} meses.`,
    );
  }
  return { from, to };
}

export function optionalLimit(value: unknown, max = ENROLLMENT_CAP, fallback = 10): number {
  if (value == null || value === "") return fallback;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(n) || n < 1 || n > max) {
    throw new BadRequestException(`limit inválido (1 a ${max}).`);
  }
  return n;
}

export function resolveKinds(
  kind: PlanKind | undefined,
  enabled: PlanKind[],
): PlanKind[] {
  if (!enabled.length) {
    throw new BadRequestException(
      "Os módulos de pagamentos e quotas estão desactivados.",
    );
  }
  if (kind) return [kind];
  return enabled;
}

function monthDiff(from: string, to: string): number {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
}
