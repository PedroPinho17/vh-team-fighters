/**
 * Grounding check for answers built on SQL results: every number the model writes must
 * come from the data it received (or from the question). Numbers it computed or invented
 * are reported back so the UI can say «confirma na tabela» instead of trusting them.
 */

const ALIAS_RE = /Atleta #\d+/g;
const NUMBER_RE = /(?<![\p{L}\p{N}])-?\d{1,3}(?:[.\u00a0\u202f ]\d{3})+(?:,\d+)?(?![\p{N}])|(?<![\p{L}\p{N}])-?\d+(?:[.,]\d+)?(?![\p{N}])/gu;

/** Possible numeric readings of a token (pt-PT and plain decimal notations). */
export function numberReadings(token: string): number[] {
  const t = token.replace(/[\u00a0\u202f ]/g, "");
  const out = new Set<number>();
  if (t.includes(",")) {
    out.add(Number(t.replace(/\./g, "").replace(",", ".")));
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) {
    out.add(Number(t.replace(/\./g, "")));
    out.add(Number(t));
  } else {
    out.add(Number(t));
  }
  return [...out].filter((n) => Number.isFinite(n));
}

/** Every numeric reading of the numbers written in `text` (used by the assistant eval). */
export function numbersInText(text: string): number[] {
  const out: number[] = [];
  for (const match of text.matchAll(NUMBER_RE)) out.push(...numberReadings(match[0]));
  return out;
}

function collect(value: unknown, into: number[]): void {
  if (typeof value === "number" && Number.isFinite(value)) {
    into.push(value);
    return;
  }
  if (typeof value === "string") {
    for (const match of value.matchAll(NUMBER_RE)) into.push(...numberReadings(match[0]));
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collect(item, into);
    return;
  }
  if (value && typeof value === "object") {
    for (const child of Object.values(value as Record<string, unknown>)) collect(child, into);
  }
}

function isTrivial(n: number): boolean {
  // 0 and 1 ("um atleta"), and plain years, are never flagged.
  return n === 0 || n === 1 || (Number.isInteger(n) && n >= 1900 && n <= 2100);
}

/** Numbers in `answer` that appear nowhere in `sources` (tool results, question). */
export function ungroundedNumbers(answer: string, sources: unknown[]): string[] {
  const known: number[] = [];
  for (const source of sources) collect(source, known);
  const matches = (n: number) => known.some((k) => Math.abs(k - n) < 0.005 || Math.abs(Math.abs(k) - Math.abs(n)) < 0.005);
  const text = answer.replace(ALIAS_RE, " ");
  const flagged = new Set<string>();
  for (const match of text.matchAll(NUMBER_RE)) {
    const token = match[0];
    const readings = numberReadings(token);
    if (!readings.length || readings.some(isTrivial)) continue;
    if (readings.some(matches)) continue;
    flagged.add(token.replace(/^-/, ""));
  }
  return [...flagged];
}
