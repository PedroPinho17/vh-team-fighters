export type StaleUpdate = { id: string; value: string; sourceHash: string };

/**
 * One parameterized UPDATE ... FROM (VALUES ...) for a batch of stale DeepL rows
 * (Postgres). `source = 'deepl'` is part of the WHERE so a manual override saved in the
 * meantime is never overwritten.
 */
export function staleRefreshQuery(updates: readonly StaleUpdate[]): [string, string[]] {
  const params: string[] = [];
  const tuples = updates.map((update) => {
    const base = params.length;
    params.push(update.id, update.value, update.sourceHash);
    return `($${base + 1}::text, $${base + 2}::text, $${base + 3}::text)`;
  });
  const sql =
    `UPDATE "ContentTranslation" AS ct ` +
    `SET "value" = v."value", "sourceHash" = v."sourceHash", "updatedBy" = NULL, "updatedAt" = now() ` +
    `FROM (VALUES ${tuples.join(", ")}) AS v("id", "value", "sourceHash") ` +
    `WHERE ct."id" = v."id" AND ct."source" = 'deepl'`;
  return [sql, params];
}
