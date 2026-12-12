/** Something that runs SQL (a TypeORM DataSource or QueryRunner). */
type Queryable = { query: (sql: string) => Promise<unknown> };

/**
 * Warning text when the database connection uses a superuser, or null. Read-only check;
 * a failure to check is not an error (returns null).
 */
export async function superuserConnectionWarning(db: Queryable): Promise<string | null> {
  try {
    const rows = (await db.query(
      `SELECT current_user AS who, rolsuper FROM pg_roles WHERE rolname = current_user`,
    )) as Array<{ who?: string; rolsuper?: boolean }>;
    const row = rows[0];
    if (!row?.rolsuper) return null;
    return (
      `AVISO: a API liga-se ao Postgres com o papel ${row.who ?? "?"}, que é superutilizador. ` +
      "Crie o papel da API e defina APP_DB_USER/APP_DB_PASSWORD " +
      "(docs/engenharia/11-operacao.md, «Papel da API na base de dados»)."
    );
  } catch {
    return null;
  }
}
