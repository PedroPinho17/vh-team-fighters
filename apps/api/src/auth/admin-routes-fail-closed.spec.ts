import { readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { RequestMethod } from "@nestjs/common";
import { UserRole } from "@vh/database";
import { AdminGuard, AuthGuard } from "./auth.guard";
import { PermissionGuard } from "./permission.guard";
import { BACKOFFICE_ACCESS_KEY, PERMISSION_KEY } from "./require-permission.decorator";

vi.mock("./auth", () => ({ auth: { api: { getSession: vi.fn(), changePassword: vi.fn() } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (h: unknown) => h }));

/**
 * Routes that authenticate with AuthGuard instead of AdminGuard, by design:
 * change-password must work while `mustChangePassword` makes AdminGuard refuse.
 */
const AUTH_GUARD_EXCEPTIONS = new Set(["POST /api/admin/me/change-password"]);

type Route = {
  key: string;
  guards: unknown[];
  permission: string | undefined;
  backoffice: boolean | undefined;
};

function joinPath(...parts: Array<string | string[] | undefined>): string {
  const segs = parts
    .map((p) => (Array.isArray(p) ? p[0] : p) ?? "")
    .map((p) => p.replace(/^\/+|\/+$/g, ""))
    .filter(Boolean);
  return `/${segs.join("/")}`;
}

/** Every HTTP route declared by every *.controller.ts under src/, read from Nest metadata. */
async function collectRoutes(): Promise<Route[]> {
  const srcDir = path.resolve(__dirname, "..");
  const files = readdirSync(srcDir, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".controller.ts"))
    .map((f) => path.join(srcDir, f));
  const routes: Route[] = [];
  for (const file of files) {
    const mod = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
    for (const exported of Object.values(mod)) {
      if (typeof exported !== "function") continue;
      const ctrlPath = Reflect.getMetadata(PATH_METADATA, exported) as string | undefined;
      if (ctrlPath === undefined) continue;
      const classGuards = (Reflect.getMetadata(GUARDS_METADATA, exported) ?? []) as unknown[];
      const classPermission = Reflect.getMetadata(PERMISSION_KEY, exported) as string | undefined;
      const classBackoffice = Reflect.getMetadata(BACKOFFICE_ACCESS_KEY, exported) as
        | boolean
        | undefined;
      const proto = (exported as { prototype: object }).prototype;
      for (const name of Object.getOwnPropertyNames(proto)) {
        if (name === "constructor") continue;
        const handler = (proto as Record<string, unknown>)[name];
        if (typeof handler !== "function") continue;
        const handlerPath = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
        if (handlerPath === undefined) continue;
        const method = RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number];
        routes.push({
          key: `${method} ${joinPath(ctrlPath, handlerPath)}`,
          guards: [
            ...classGuards,
            ...((Reflect.getMetadata(GUARDS_METADATA, handler) ?? []) as unknown[]),
          ],
          permission:
            (Reflect.getMetadata(PERMISSION_KEY, handler) as string | undefined) ?? classPermission,
          backoffice:
            (Reflect.getMetadata(BACKOFFICE_ACCESS_KEY, handler) as boolean | undefined) ??
            classBackoffice,
        });
      }
    }
  }
  return routes;
}

describe("every /api/admin route is fail-closed", async () => {
  const all = await collectRoutes();
  const admin = all.filter((r) => r.key.split(" ")[1].startsWith("/api/admin/"));

  it("finds the admin routes (sanity check of the scan)", () => {
    expect(admin.length).toBeGreaterThanOrEqual(70);
    expect(admin.map((r) => r.key)).toContain("GET /api/admin/members/:id/history");
  });

  it.each(admin.map((r) => [r.key, r] as const))(
    "%s has an auth guard, PermissionGuard and permission metadata",
    (key, r) => {
      const authGuard = AUTH_GUARD_EXCEPTIONS.has(key) ? AuthGuard : AdminGuard;
      expect(r.guards).toContain(authGuard);
      expect(r.guards).toContain(PermissionGuard);
      expect(r.guards.indexOf(authGuard)).toBeLessThan(r.guards.indexOf(PermissionGuard));
      expect(Boolean(r.permission) || Boolean(r.backoffice)).toBe(true);
    },
  );

  it("no public route lives under /api/admin", () => {
    const unguarded = admin.filter((r) => r.guards.length === 0).map((r) => r.key);
    expect(unguarded).toEqual([]);
  });
});
