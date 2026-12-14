import { describe, expect, it } from "vitest";
import {
  buildContentSecurityPolicy,
  createNonce,
  cspEnforced,
  cspHeaderName,
  cspOrigins,
  originOf,
} from "./csp";

function directives(policy: string): Record<string, string[]> {
  return Object.fromEntries(
    policy.split(";").map((part) => {
      const [name, ...values] = part.trim().split(/\s+/);
      return [name, values];
    }),
  );
}

const PROD = {
  NODE_ENV: "production",
  NEXT_PUBLIC_S3_PUBLIC_URL: "https://pub-abc.r2.dev",
  S3_ENDPOINT: "https://acct.r2.cloudflarestorage.com",
};

describe("nonce CSP", () => {
  it("allows scripts only with the nonce (strict-dynamic) and keeps the framing rules", () => {
    const d = directives(buildContentSecurityPolicy("abc123==", PROD));
    expect(d["default-src"]).toEqual(["'self'"]);
    expect(d["script-src"]).toEqual(["'self'", "'nonce-abc123=='", "'strict-dynamic'"]);
    expect(d["frame-ancestors"]).toEqual(["'none'"]);
    expect(d["frame-src"]).toEqual(["https://www.google.com"]);
    expect(d["object-src"]).toEqual(["'none'"]);
    expect(d["base-uri"]).toEqual(["'self'"]);
    expect(d["form-action"]).toEqual(["'self'"]);
    expect(d["report-uri"]).toEqual(["/csp-report"]);
  });

  it("lists the real origins: media, map tiles, uploads", () => {
    const d = directives(buildContentSecurityPolicy("n", PROD));
    expect(d["img-src"]).toEqual(
      expect.arrayContaining(["'self'", "data:", "blob:", "https://pub-abc.r2.dev", "https://tile.openstreetmap.org"]),
    );
    expect(d["connect-src"]).toEqual(
      expect.arrayContaining(["'self'", "https://acct.r2.cloudflarestorage.com", "https://pub-abc.r2.dev"]),
    );
    // Nothing from local development in production.
    expect(d["img-src"].join(" ")).not.toContain("127.0.0.1");
    expect(d["connect-src"].join(" ")).not.toContain("localhost");
    expect(d["connect-src"]).not.toContain("ws:");
    expect(d["script-src"]).not.toContain("'unsafe-eval'");
  });

  it("adds the dev-only allowances outside production", () => {
    const d = directives(buildContentSecurityPolicy("n", { NODE_ENV: "development" }));
    expect(d["script-src"]).toContain("'unsafe-eval'");
    expect(d["connect-src"]).toContain("ws:");
    expect(d["img-src"]).toContain("http://127.0.0.1:3902");
    expect(d["connect-src"]).toEqual(expect.arrayContaining(["http://127.0.0.1:3900", "http://localhost:3900"]));
  });

  it("takes extra origins from CSP_IMG_SRC / CSP_CONNECT_SRC and ignores junk", () => {
    const o = cspOrigins({
      NODE_ENV: "production",
      CSP_IMG_SRC: "https://cdn.example.pt, javascript:alert(1) nonsense",
      CSP_CONNECT_SRC: "https://o1.ingest.sentry.io/123",
      NEXT_PUBLIC_SENTRY_DSN: "https://key@o2.ingest.sentry.io/456",
    });
    expect(o.img).toContain("https://cdn.example.pt");
    expect(o.img.join(" ")).not.toContain("javascript");
    expect(o.connect).toEqual(expect.arrayContaining(["https://o1.ingest.sentry.io", "https://o2.ingest.sentry.io"]));
  });

  it("is report-only unless CSP_ENFORCE=true", () => {
    expect(cspHeaderName({})).toBe("Content-Security-Policy-Report-Only");
    expect(cspHeaderName({ CSP_ENFORCE: "false" })).toBe("Content-Security-Policy-Report-Only");
    expect(cspHeaderName({ CSP_ENFORCE: "TRUE" })).toBe("Content-Security-Policy");
    expect(cspEnforced({ CSP_ENFORCE: "1" })).toBe(false);
  });

  it("makes a fresh 128-bit nonce each time", () => {
    const a = createNonce();
    expect(atob(a)).toHaveLength(16);
    expect(createNonce()).not.toBe(a);
  });

  it("originOf keeps only http(s) origins", () => {
    expect(originOf("https://x.pt/a/b?c=1")).toBe("https://x.pt");
    expect(originOf("http://127.0.0.1:3900")).toBe("http://127.0.0.1:3900");
    expect(originOf("ftp://x.pt")).toBeNull();
    expect(originOf("")).toBeNull();
  });
});
