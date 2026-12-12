import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { middleware } from "./middleware";
import { ADMIN_MANIFEST_PATH } from "./lib/pwa/manifest";

const req = (path: string, cookie?: string) =>
  new NextRequest(new URL(path, "http://127.0.0.1:3000"), cookie ? { headers: { cookie } } : undefined);

describe("middleware: /admin without a session", () => {
  it("lets the browser fetch the admin web app manifest without cookies", () => {
    const res = middleware(req(ADMIN_MANIFEST_PATH));
    expect(res.headers.get("location")).toBeNull();
  });

  it("still sends back-office pages to the login", () => {
    const res = middleware(req("/admin/pagamentos"));
    expect(res.status).toBe(307);
    const location = new URL(res.headers.get("location") ?? "");
    expect(location.pathname + location.search).toBe("/admin/login?next=%2Fadmin%2Fpagamentos");
  });

  it("does not open other files under /admin", () => {
    expect(middleware(req("/admin/manifest.webmanifest.bak")).status).toBe(307);
  });

  it("passes pages through with a session cookie", () => {
    const res = middleware(req("/admin/pagamentos", "better-auth.session_token=x"));
    expect(res.headers.get("location")).toBeNull();
  });
});

describe("middleware: nonce CSP", () => {
  it("sends a report-only policy with a fresh nonce and forwards the nonce to the page", () => {
    const res = middleware(req("/"));
    const policy = res.headers.get("content-security-policy-report-only") ?? "";
    const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
    expect(nonce).toBeTruthy();
    expect(policy).toContain("'strict-dynamic'");
    expect(res.headers.get("content-security-policy")).toBeNull();
    // NextResponse.next({ request: { headers } }) exposes the forwarded request headers.
    expect(res.headers.get("x-middleware-request-x-nonce")).toBe(nonce);
    expect(res.headers.get("x-middleware-request-content-security-policy-report-only")).toBe(policy);

    const again = middleware(req("/"));
    expect(again.headers.get("content-security-policy-report-only")).not.toBe(policy);
  });

  it("also covers the login redirect", () => {
    const res = middleware(req("/admin/pagamentos"));
    expect(res.status).toBe(307);
    expect(res.headers.get("content-security-policy-report-only")).toContain("default-src 'self'");
  });

  it("enforces the policy with CSP_ENFORCE=true", () => {
    const previous = process.env.CSP_ENFORCE;
    process.env.CSP_ENFORCE = "true";
    try {
      const res = middleware(req("/horarios"));
      expect(res.headers.get("content-security-policy")).toContain("'strict-dynamic'");
      expect(res.headers.get("content-security-policy-report-only")).toBeNull();
    } finally {
      if (previous === undefined) delete process.env.CSP_ENFORCE;
      else process.env.CSP_ENFORCE = previous;
    }
  });
});
