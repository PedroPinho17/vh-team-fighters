import { adminManifest } from "@/lib/pwa/manifest";

/**
 * Web app manifest of the back office. Lives under /admin so only the admin layout links it;
 * the middleware skips paths with a file extension, so it loads without a session.
 */
export const dynamic = "force-static";

export function GET() {
  return new Response(JSON.stringify(adminManifest()), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
