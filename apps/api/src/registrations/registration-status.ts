import { BadRequestException } from "@nestjs/common";
import { ChargeStatus, ChargeWaiverReason } from "@vh/database";

/**
 * Registration (inscrição) status of an athlete, DERIVED from their single REGISTRATION
 * charge (period INSCRICAO). There is no table or flag of its own:
 * - PAID: the charge is PAID;
 * - OWED: PENDING or PARTIAL (the remaining amount is still owed);
 * - LEGACY: WAIVED + LEGACY (joined before the app, never charged);
 * - EXEMPT: WAIVED for any other reason;
 * - NONE: there is no registration charge.
 */
export type RegistrationStatus = "PAID" | "OWED" | "LEGACY" | "EXEMPT" | "NONE";

export const REGISTRATION_FILTERS = ["paid", "owed", "legacy", "exempt", "none", "all"] as const;
export type RegistrationFilter = (typeof REGISTRATION_FILTERS)[number];

export const REGISTRATION_FILTER_STATUS: Record<Exclude<RegistrationFilter, "all">, RegistrationStatus> = {
  paid: "PAID",
  owed: "OWED",
  legacy: "LEGACY",
  exempt: "EXEMPT",
  none: "NONE",
};

export const REGISTRATION_STATUS_LABEL: Record<RegistrationStatus, string> = {
  PAID: "Paga",
  OWED: "Por pagar",
  LEGACY: "Anterior à app",
  EXEMPT: "Isenta",
  NONE: "Sem registo",
};

export function deriveRegistrationStatus(
  charge: { status: ChargeStatus; waiverReason?: ChargeWaiverReason | null } | null | undefined,
): RegistrationStatus {
  if (!charge) return "NONE";
  switch (charge.status) {
    case ChargeStatus.PAID:
      return "PAID";
    case ChargeStatus.PENDING:
    case ChargeStatus.PARTIAL:
      return "OWED";
    case ChargeStatus.WAIVED:
      return charge.waiverReason === ChargeWaiverReason.LEGACY ? "LEGACY" : "EXEMPT";
    default:
      return "NONE";
  }
}

/** Same derivation in SQL, for a LEFT JOINed registration charge alias. */
export function registrationStatusSql(alias: string): string {
  return `CASE
    WHEN ${alias}.id IS NULL THEN 'NONE'
    WHEN ${alias}.status = '${ChargeStatus.PAID}' THEN 'PAID'
    WHEN ${alias}.status IN ('${ChargeStatus.PENDING}', '${ChargeStatus.PARTIAL}') THEN 'OWED'
    WHEN ${alias}."waiverReason" = '${ChargeWaiverReason.LEGACY}' THEN 'LEGACY'
    ELSE 'EXEMPT'
  END`;
}

export function parseRegistrationFilter(raw: string | undefined): RegistrationFilter {
  const value = (raw ?? "all").trim().toLowerCase() || "all";
  if (!(REGISTRATION_FILTERS as readonly string[]).includes(value)) {
    throw new BadRequestException(
      "Filtro «status» inválido (paid, owed, legacy, exempt, none ou all).",
    );
  }
  return value as RegistrationFilter;
}

/** Most athletes one bulk «anterior à app» request may change. */
export const LEGACY_BULK_MAX = 200;
