"use server";

import { headers } from "next/headers";
import { revalidateTag } from "next/cache";
import { checkBackofficeSession } from "@/lib/backoffice-session";
import { isSiteTag, type SiteTag } from "@/lib/cache-tags";

export type RevalidateSiteResult =
  | { ok: true; tags: SiteTag[] }
  | { ok: false; reason: "unauthenticated" | "forbidden" | "invalid" };

/**
 * Publish admin changes on the public site: revalidates the given Data Cache tags, which
 * clears every language at once (tags never include the locale).
 *
 * Server Actions are public POST endpoints, so the caller's session is validated against
 * the API and must belong to SUPER_ADMIN, ADMIN or EDITOR; otherwise nothing is revalidated.
 * Returns a result instead of throwing (thrown messages are hidden in production).
 */
export async function revalidateSite(tags: SiteTag[]): Promise<RevalidateSiteResult> {
  const requested = Array.isArray(tags) ? tags : [];
  const valid = [...new Set(requested.filter(isSiteTag))];
  if (!valid.length || valid.length !== new Set(requested).size) {
    return { ok: false, reason: "invalid" };
  }
  const session = await checkBackofficeSession((await headers()).get("cookie"));
  if (!session.ok) return { ok: false, reason: session.reason };
  for (const tag of valid) revalidateTag(tag);
  return { ok: true, tags: valid };
}
