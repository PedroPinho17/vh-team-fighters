import { vi } from "vitest";

type QbResults = {
  getMany?: unknown[];
  getManyAndCount?: [unknown[], number];
  getRawMany?: unknown[];
  getRawOne?: unknown;
  getOne?: unknown;
  execute?: unknown;
  getRawAndEntities?: { entities: unknown[]; raw: unknown[] };
  getCount?: number;
};

const CHAIN = [
  "select",
  "addSelect",
  "where",
  "andWhere",
  "leftJoin",
  "innerJoin",
  "leftJoinAndSelect",
  "orderBy",
  "addOrderBy",
  "skip",
  "take",
  "offset",
  "limit",
  "clone",
  "groupBy",
  "setParameter",
  "setLock",
  "insert",
  "into",
  "values",
  "orIgnore",
  "returning",
];

/** TEST HELPER: chainable TypeORM query builder double. */
export function mockQb(results: QbResults = {}) {
  const qb: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const name of CHAIN) qb[name] = vi.fn(() => qb);
  qb.getMany = vi.fn(async () => results.getMany ?? []);
  qb.getManyAndCount = vi.fn(async () => results.getManyAndCount ?? [[], 0]);
  qb.getRawMany = vi.fn(async () => results.getRawMany ?? []);
  qb.getRawOne = vi.fn(async () => results.getRawOne);
  qb.getOne = vi.fn(async () => results.getOne ?? null);
  qb.execute = vi.fn(async () => results.execute ?? { raw: [] });
  qb.getRawAndEntities = vi.fn(async () => results.getRawAndEntities ?? { entities: [], raw: [] });
  qb.getCount = vi.fn(async () => results.getCount ?? 0);
  return qb;
}
