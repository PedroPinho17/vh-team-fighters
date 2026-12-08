type Row = { id: string; oldSlug: string; modalityId: string | null; postId: string | null };

/**
 * In-memory stand-in for Repository<SlugRedirect>, enough for common/slug-redirects.ts:
 * the delete / select query builders (column read from the where clause) plus create / save.
 */
export function fakeSlugRedirects() {
  const rows: Row[] = [];
  let seq = 0;
  const columnOf = (cond: string): "modalityId" | "postId" =>
    cond.includes("modalityId") ? "modalityId" : "postId";

  const repo = {
    rows,
    create: (x: Omit<Row, "id">) => ({ ...x }),
    save: async (x: Omit<Row, "id"> & { id?: string }) => {
      const conflict = rows.find((r) => r.oldSlug === x.oldSlug && (x.modalityId ? r.modalityId : r.postId));
      if (conflict) throw new Error("duplicate key SlugRedirect oldSlug");
      const row = { ...x, id: x.id ?? `sr${(seq += 1)}` } as Row;
      rows.push(row);
      return row;
    },
    createQueryBuilder: () => {
      let column: "modalityId" | "postId" = "postId";
      let slugs: string[] = [];
      const builder = {
        delete: () => builder,
        where: (cond: string) => {
          column = columnOf(cond);
          return builder;
        },
        andWhere: (_cond: string, params: { slugs?: string[]; slug?: string }) => {
          slugs = params.slugs ?? (params.slug ? [params.slug] : []);
          return builder;
        },
        execute: async () => {
          for (let i = rows.length - 1; i >= 0; i -= 1) {
            if (rows[i][column] && slugs.includes(rows[i].oldSlug)) rows.splice(i, 1);
          }
          return {};
        },
        getOne: async () => rows.find((r) => r[column] && slugs.includes(r.oldSlug)) ?? null,
      };
      return builder;
    },
  };
  return repo;
}
