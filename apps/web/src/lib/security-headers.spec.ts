import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { securityHeaders } from "./security-headers";

function asMap(headers: Array<{ key: string; value: string }>) {
  return Object.fromEntries(headers.map((h) => [h.key.toLowerCase(), h.value]));
}

describe("web security headers", () => {
  it("sends nosniff, a strict referrer policy, no framing and a Permissions-Policy", () => {
    const h = asMap(securityHeaders(false));
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["content-security-policy"]).toContain("frame-src https://www.google.com");
    // OpenStreetMap tiles and http media (dev) must not be blocked by an img-src allow-list.
    expect(h["content-security-policy"]).not.toContain("img-src");
    expect(h["content-security-policy"]).not.toContain("default-src");
    expect(h["permissions-policy"]).toContain("camera=()");
    expect(h["permissions-policy"]).toContain("geolocation=()");
    expect(h["strict-transport-security"]).toBeUndefined();
  });

  it("adds HSTS in production", () => {
    expect(asMap(securityHeaders(true))["strict-transport-security"]).toMatch(/max-age=31536000/);
  });

  it("next.config applies them to every route and hides X-Powered-By", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    const rules = await nextConfig.headers!();
    const all = rules.find((r) => r.source === "/:path*");
    expect(all).toBeDefined();
    expect(asMap(all!.headers)["x-frame-options"]).toBe("DENY");
  });
});
