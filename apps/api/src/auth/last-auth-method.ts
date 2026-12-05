import { CREDENTIAL_PROVIDER_ID } from "@vh/database";

export const LAST_AUTH_METHOD_MESSAGE =
  "Não podes remover o último método de acesso. Adiciona uma password ou outra passkey primeiro.";

type Queryable = {
  query: (
    text: string,
    values?: unknown[],
  ) => Promise<{ rowCount: number | null; rows: Array<Record<string, unknown>> }>;
};

/** True when removing one more passkey would leave the account with no sign-in method. */
export async function isLastSignInMethod(userId: string, pool: Queryable): Promise<boolean> {
  const [credential, passkeys] = await Promise.all([
    pool.query(`SELECT 1 AS ok FROM account WHERE "userId" = $1 AND "providerId" = $2 LIMIT 1`, [
      userId,
      CREDENTIAL_PROVIDER_ID,
    ]),
    pool.query(`SELECT COUNT(*)::int AS count FROM passkey WHERE "userId" = $1`, [userId]),
  ]);
  const hasPassword = (credential.rowCount ?? 0) > 0;
  const passkeyCount = Number(passkeys.rows[0]?.count ?? 0);
  return !hasPassword && passkeyCount <= 1;
}
