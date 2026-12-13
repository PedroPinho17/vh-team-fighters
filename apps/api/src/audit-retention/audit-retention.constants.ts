export const AUDIT_RETENTION_QUEUE = "audit-retention";
export const AUDIT_RETENTION_JOB = "purge-old-audit";
export const AUDIT_RETENTION_SCHEDULER_ID = "audit-retention-cron";
/** Daily, at night (Lisbon), outside club hours. */
export const AUDIT_RETENTION_CRON = "30 3 * * *";
export const AUDIT_RETENTION_DEFAULT_MONTHS = 24;
export const AUDIT_RETENTION_PURGED_ACTION = "AUDIT_LOG_PURGED";

/**
 * `AUDIT_LOG_RETENTION_MONTHS`: audit entries older than this are deleted by the daily
 * job. Integer 1..120 (default 24). Anything else stops the API at start-up.
 */
export function resolveAuditRetentionMonths(
  raw: string | undefined = process.env.AUDIT_LOG_RETENTION_MONTHS,
): number {
  if (raw === undefined || raw.trim() === "") return AUDIT_RETENTION_DEFAULT_MONTHS;
  const n = Number(raw.trim());
  if (!Number.isInteger(n) || n < 1 || n > 120) {
    throw new Error("AUDIT_LOG_RETENTION_MONTHS deve ser um inteiro entre 1 e 120 (omissão: 24).");
  }
  return n;
}
