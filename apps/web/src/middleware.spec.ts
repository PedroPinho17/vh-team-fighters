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

const visit = (path: string, headers: Record<string, string>) =>
  new NextRequest(new URL(path, "http://127.0.0.1:3000"), { headers });
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36";
const forwardedCookie = (res: Response) => res.headers.get("x-middleware-request-cookie") ?? "";

describe("middleware: public language", () => {
  it("first visit: Accept-Language picks the language, already applied to this render, and is remembered", () => {
    const res = middleware(visit("/", { "accept-language": "en-US,en;q=0.9", "user-agent": CHROME }));
    expect(res.cookies.get("vh_locale")?.secure).toBe(false);
    expect(res.cookies.get("vh_locale")?.value).toBe("en");
    expect(forwardedCookie(res)).toContain("vh_locale=en");
    expect(res.headers.get("vary")).toContain("Accept-Language");
  });

  it("an unsupported browser language falls back to Portuguese", () => {
    const res = middleware(visit("/historia", { "accept-language": "de-DE,de;q=0.9", "user-agent": CHROME }));
    expect(res.cookies.get("vh_locale")?.value).toBe("pt");
    expect(forwardedCookie(res)).toContain("vh_locale=pt");
  });

  it("the visitor's own choice (vh_locale) beats Accept-Language", () => {
    const res = middleware(visit("/", { "accept-language": "en", cookie: "vh_locale=es; other=1", "user-agent": CHROME }));
    expect(res.cookies.get("vh_locale")).toBeUndefined();
    expect(forwardedCookie(res)).toBe("vh_locale=es; other=1");
    expect(res.headers.get("vary")).toContain("Accept-Language");
  });

  it("an invalid vh_locale is treated as a first visit", () => {
    const res = middleware(visit("/", { "accept-language": "fr", cookie: "vh_locale=xx", "user-agent": CHROME }));
    expect(res.cookies.get("vh_locale")?.value).toBe("fr");
  });

  it("?lang beats both the cookie and Accept-Language", () => {
    const res = middleware(visit("/?lang=fr", { "accept-language": "en", cookie: "vh_locale=es", "user-agent": CHROME }));
    expect(res.cookies.get("vh_locale")?.value).toBe("fr");
    expect(forwardedCookie(res)).toContain("vh_locale=fr");
  });

  it("crawlers stay on the default Portuguese page and get no cookie", () => {
    const res = middleware(
      visit("/", {
        "accept-language": "en-US,en;q=0.9",
        "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      }),
    );
    expect(res.cookies.get("vh_locale")).toBeUndefined();
    expect(forwardedCookie(res)).toBe("");
  });

  it("/admin is not affected by Accept-Language", () => {
    const res = middleware(
      visit("/admin/pagamentos", { "accept-language": "en", cookie: "better-auth.session_token=x", "user-agent": CHROME }),
    );
    expect(res.cookies.get("vh_locale")).toBeUndefined();
    expect(forwardedCookie(res)).toBe("better-auth.session_token=x");
    expect(res.headers.get("vary") ?? "").not.toContain("Accept-Language");
  });
});
