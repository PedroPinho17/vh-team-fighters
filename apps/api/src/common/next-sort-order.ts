import type { ObjectLiteral, Repository } from "typeorm";

/**
 * Next list position: max(column) + 1, or 1 when the table (scope) is empty.
 * Callers pass an explicit client value through with `explicit ?? await nextSortOrder(...)`.
 */
export async function nextSortOrder<Entity extends ObjectLiteral>(
  repo: Repository<Entity>,
  column: string,
): Promise<number> {
  const alias = "e";
  const raw = await repo
    .createQueryBuilder(alias)
    .select(`MAX(${alias}.${column})`, "max")
    .getRawOne<{ max: string | number | null }>();
  const max = raw?.max == null || raw.max === "" ? 0 : Number(raw.max);
  return (Number.isFinite(max) ? max : 0) + 1;
}

/** Pure resolve for unit tests and in-memory sibling scopes (e.g. nav parentId). */
export function resolveNextSortOrder(
  explicit: number | null | undefined,
  maxExisting: number | null | undefined,
): number {
  if (explicit !== undefined && explicit !== null) return explicit;
  return (maxExisting == null ? 0 : maxExisting) + 1;
}
