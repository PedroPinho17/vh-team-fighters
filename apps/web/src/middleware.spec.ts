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
