"use server";

import { cookies } from "next/headers";
import { revalidatePath, revalidateTag } from "next/cache";
import {
  SITE_CACHE_TAGS,
  SITE_HOME_TAG,
  SITE_SETTINGS_TAG,
  type SiteCacheTag,
} from "@/lib/cache-tags";

const SESSION_COOKIE_CANDIDATES = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
  "__Host-better-auth.session_token",
];

async function assertAdminSession() {
  const jar = await cookies();
  const hasSession = SESSION_COOKIE_CANDIDATES.some((name) => Boolean(jar.get(name)?.value));
  if (!hasSession) {
    throw new Error("Sessão de administração necessária.");
  }
}

/**
 * Bust Next.js Data Cache for public site home / settings after an admin save.
 * Safe to call from client forms; requires a Better Auth session cookie.
 */
export async function revalidateSiteCache(
  tags: SiteCacheTag[] = [...SITE_CACHE_TAGS],
): Promise<{ ok: true }> {
  await assertAdminSession();
  const unique = [...new Set(tags)];
  for (const tag of unique) {
    if (tag === SITE_HOME_TAG || tag === SITE_SETTINGS_TAG) {
      revalidateTag(tag);
    }
  }
  // Layout + home route both read branding / site content.
  revalidatePath("/", "layout");
  revalidatePath("/");
  return { ok: true };
}
