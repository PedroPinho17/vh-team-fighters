import { formatNumber } from "./format";

/**
 * pt-PT counts: "1 email", "0 emails", "2 atletas". Portuguese uses the singular only for
 * exactly one (zero takes the plural, unlike French). Numbers use the pt-PT grouping
 * ("1234" → "1234", "12 345" → "12 345").
 */
export function pluralWord(n: number, singular: string, pluralForm: string): string {
  return Math.abs(n) === 1 ? singular : pluralForm;
}

export function plural(n: number, singular: string, pluralForm: string): string {
  const count = Number.isFinite(n) ? n : 0;
  return `${formatNumber(count, { maximumFractionDigits: 0 })} ${pluralWord(count, singular, pluralForm)}`;
}
