/** Prefill for admin "Ordem": last position in the currently loaded list + 1 (or 1 if empty). */
export function nextListOrder(values: Array<number | null | undefined>): number {
  const nums = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (!nums.length) return 1;
  return Math.max(...nums) + 1;
}

export const ORDER_FIELD_HINT = "Posição na lista. Por omissão fica em último lugar.";
