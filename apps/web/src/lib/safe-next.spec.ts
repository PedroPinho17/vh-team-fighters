import { describe, expect, it } from "vitest";
import { safeAdminNext } from "./safe-next";

describe("safeAdminNext", () => {
  it("keeps a same-origin path inside /admin", () => {
    expect(safeAdminNext("/admin")).toBe("/admin");
    expect(safeAdminNext("/admin/atletas?x=1")).toBe("/admin/atletas?x=1");
  });

  it.each([
    "//evil.com",
    "/\\evil.com",
    "/admin\\..",
    "/admin/../x",
    "/administrator",
    "https://evil.com",
    "https:evil.com",
    "javascript:alert(1)",
    "javascript:alert(1)//admin",
    "%2F%2Fevil.com",
    "/%2F%2Fevil.com",
    "/%5Cevil.com",
    "/admin%5c..",
    "/admin%2f../x",
    "/admin%00",
    "/admin%0a/atletas",
    "/admin%09",
    "\n/admin",
    "/admin\n",
    "/admin/\tsecret",
    "\t/admin/atletas",
    "/admin/login",
    "/admin/login/next",
  ])("rejects %j", (raw) => {
    expect(safeAdminNext(raw)).toBeNull();
  });
});
