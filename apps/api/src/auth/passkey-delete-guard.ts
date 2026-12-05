import { APIError } from "better-auth/api";
import { isLastSignInMethod, LAST_AUTH_METHOD_MESSAGE } from "./last-auth-method";

type Queryable = {
  query: (
    text: string,
    values?: unknown[],
  ) => Promise<{ rowCount: number | null; rows: Array<Record<string, unknown>> }>;
};

/**
 * Shared rule for Nest DELETE /api/admin/me/passkeys/:id and Better Auth
 * POST /passkey/delete-passkey — reject removing the last sign-in method.
 */
export async function guardPasskeyDelete(input: {
  path: string;
  userId?: string | null;
  pool: Queryable;
}): Promise<void> {
  if (input.path !== "/passkey/delete-passkey") return;
  if (!input.userId) {
    throw new APIError("UNAUTHORIZED");
  }
  if (await isLastSignInMethod(input.userId, input.pool)) {
    throw new APIError("CONFLICT", { message: LAST_AUTH_METHOD_MESSAGE });
  }
}
