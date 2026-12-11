import { adminManifest } from "@/lib/pwa/manifest";
import { loadAppShortName } from "@/lib/pwa/manifest-settings";

/**
 * Web app manifest of the back office. Lives under /admin so only the admin layout links it;
 * the middleware skips paths with a file extension, so it loads without a session.
 * Dynamic so the short name follows Definições › Geral; browsers still cache it for an hour.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  return new Response(JSON.stringify(adminManifest(await loadAppShortName())), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
