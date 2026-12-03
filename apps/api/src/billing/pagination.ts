/** Parse `page` / `limit` query strings with sane bounds. */
export function parsePagination(
  page?: string | number,
  limit?: string | number,
  opts: { defaultLimit?: number; maxLimit?: number } = {},
): { page: number; limit: number; skip: number } {
  const maxLimit = opts.maxLimit ?? 100;
  const defaultLimit = opts.defaultLimit ?? 25;
  const rawPage = Number(page);
  const rawLimit = Number(limit);
  const safePage = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;
  const safeLimit =
    Number.isInteger(rawLimit) && rawLimit >= 1
      ? Math.min(rawLimit, maxLimit)
      : defaultLimit;
  return { page: safePage, limit: safeLimit, skip: (safePage - 1) * safeLimit };
}

/** Escape `%`, `_` and `\` so user input is matched literally by ILIKE. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export function parseBool(value?: string | boolean): boolean | undefined {
  if (value === undefined || value === "") return undefined;
  if (typeof value === "boolean") return value;
  return value === "true" || value === "1";
}
