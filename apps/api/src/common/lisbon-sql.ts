/**
 * SQL for a timestamp column (stored as UTC, without time zone) as Lisbon local time.
 * `col AT TIME ZONE 'Europe/Lisbon'` alone would read the UTC value as if it were Lisbon
 * time and shift it the wrong way.
 */
export function lisbonTs(column: string): string {
  return `((${column} AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Lisbon')`;
}
