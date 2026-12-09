"use client";

import { authClient } from "@/lib/auth-client";

/**
 * Stable id for data-loading effects. `authClient.useSession()` returns a new `session`
 * object on window focus / revalidation; depending on that object reloads lists and wipes
 * dirty forms. Depend on `userId` instead.
 */
export function useSessionUserId(): string | null {
  const { data: session } = authClient.useSession();
  return session?.user?.id ?? null;
}

/** Same as `useSessionUserId`, plus the raw session when the page also needs role/email. */
export function useAdminSession() {
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  return { session, userId, isPending };
}
