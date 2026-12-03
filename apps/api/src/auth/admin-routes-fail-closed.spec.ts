import { readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { RequestMethod } from "@nestjs/common";
import { UserRole } from "@vh/database";
import { AdminGuard, AuthGuard } from "./auth.guard";
import { ROLES_KEY } from "./roles.decorator";
import { RolesGuard } from "./roles.guard";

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
  roles: string[] | undefined;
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
      const classRoles = Reflect.getMetadata(ROLES_KEY, exported) as string[] | undefined;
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
          // Same precedence as RolesGuard (getAllAndOverride: handler, then class).
          roles: (Reflect.getMetadata(ROLES_KEY, handler) as string[] | undefined) ?? classRoles,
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

  it.each(admin.map((r) => [r.key, r] as const))("%s has an auth guard, RolesGuard and @Roles", (key, r) => {
    const authGuard = AUTH_GUARD_EXCEPTIONS.has(key) ? AuthGuard : AdminGuard;
    expect(r.guards).toContain(authGuard);
    expect(r.guards).toContain(RolesGuard);
    // Authentication runs before the role check.
    expect(r.guards.indexOf(authGuard)).toBeLessThan(r.guards.indexOf(RolesGuard));
    expect(r.roles?.length ?? 0).toBeGreaterThan(0);
    expect(r.roles).not.toContain(UserRole.NONE);
  });

  it("no public route lives under /api/admin", () => {
    const unguarded = admin.filter((r) => r.guards.length === 0).map((r) => r.key);
    expect(unguarded).toEqual([]);
  });
});
