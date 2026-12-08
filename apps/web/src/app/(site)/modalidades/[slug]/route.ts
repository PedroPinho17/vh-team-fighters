import type { NextRequest } from "next/server";
import { getApiBase } from "@/lib/api";

/** Relative Location (RFC 9110): keeps the host the visitor used, also behind a proxy. */
function redirectTo(location: string, status: 301 | 302) {
  return new Response(null, {
    status,
    headers: { Location: location, ...(status === 302 ? { "Cache-Control": "no-store" } : {}) },
  });
}

/**
 * Stable address of a modality: /modalidades/<slug> → 301 to its card on /modalidades.
 * An old slug (the admin renamed it) resolves to the current one, so shared links keep
 * working after a rename. Unknown or unpublished: back to the list (302, not cached).
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let asked = slug;
  try {
    asked = decodeURIComponent(slug);
  } catch {
    // Malformed escape: look it up as is.
  }
  try {
    const res = await fetch(`${getApiBase()}/api/public/modalities/resolve/${encodeURIComponent(asked)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const body = (await res.json()) as { slug?: string };
      if (body.slug) return redirectTo(`/modalidades#${encodeURIComponent(body.slug)}`, 301);
    }
  } catch {
    // API down: the list is still the best place to land.
  }
  return redirectTo("/modalidades", 302);
}
