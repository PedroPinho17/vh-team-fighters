/**
 * A cell a spreadsheet could evaluate as a formula: starts with = + - @ tab or CR, also
 * after leading whitespace (incl. no-break spaces), since apps that trim on import
 * would still run `" =cmd"`.
 */
export const CSV_FORMULA_PREFIX = /^[\s ﻿]*[=+\-@\t\r]/;

export type CsvSafeCellOptions = {
  /** Always wrap the cell in double quotes (default: only when needed). */
  quoteAll?: boolean;
};

/**
 * One CSV cell (`;`-separated, Excel pt-PT), safe against spreadsheet formula injection:
 * a formula-like value is prefixed with `'` and quoted; `;`, quotes and line breaks are
 * quoted, with inner quotes doubled. Single source for every CSV the API and web build.
 */
export function csvSafeCell(
  value: string | number | boolean | null | undefined,
  options: CsvSafeCellOptions = {},
): string {
  const raw = value == null ? "" : String(value);
  const formula = CSV_FORMULA_PREFIX.test(raw);
  const cell = formula ? `'${raw}` : raw;
  if (options.quoteAll || formula || /[;"\n\r]/.test(cell)) {
    return `"${cell.replace(/"/g, '""')}"`;
  }
  return cell;
}
