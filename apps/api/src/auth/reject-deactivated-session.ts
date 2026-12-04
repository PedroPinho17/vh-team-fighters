import { APIError } from "better-auth/api";

export const DEACTIVATED_ACCOUNT_MESSAGE = "Conta desactivada.";

/**
 * Better Auth `databaseHooks.session.create.before`: refuse a new session when the
 * account was deactivated by a Super Admin (`user.active === false`).
 *
 * `ctx` is typed loosely so it stays assignable to Better Auth's hook signature
 * (additionalFields like `active` are not on the stock User type).
 */
export async function rejectDeactivatedSession<T extends { userId: string }>(
  session: T,
  ctx: {
    context: { internalAdapter: { findUserById: (userId: string) => Promise<unknown> } };
  } | null,
): Promise<{ data: T }> {
  const user = (await ctx?.context.internalAdapter.findUserById(session.userId)) as
    | { active?: boolean | null }
    | null
    | undefined;
  if (user?.active === false) {
    throw new APIError("FORBIDDEN", { message: DEACTIVATED_ACCOUNT_MESSAGE });
  }
  return { data: session };
}
