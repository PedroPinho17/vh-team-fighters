import { describe, expect, it } from "vitest";
import { permissionAreaForAdminPath, requireAdminPermission } from "./admin-permission";

describe("permissionAreaForAdminPath", () => {
  it("maps primary routes from the matrix", () => {
    expect(permissionAreaForAdminPath("/admin")).toBe("clube.painel");
    expect(permissionAreaForAdminPath("/admin/utilizadores")).toBe("sistema.utilizadores");
    expect(permissionAreaForAdminPath("/admin/home")).toBe("site.home");
  });

  it("uses nested prefixes for email editors", () => {
    expect(permissionAreaForAdminPath("/admin/emails/welcome")).toBe("sistema.emails");
    expect(permissionAreaForAdminPath("/admin/emails/aparencia")).toBe("sistema.emails");
  });

  it("maps payment settings under definicoes", () => {
    expect(permissionAreaForAdminPath("/admin/definicoes/pagamentos")).toBe("sistema.definicoes");
  });

  it("leaves profile without an area", () => {
    expect(permissionAreaForAdminPath("/admin/perfil")).toBeNull();
  });
});

describe("requireAdminPermission", () => {
  it("allows ADMIN on utilizadores and denies EDITOR on club routes", () => {
    expect(requireAdminPermission("ADMIN", "/admin/utilizadores")).toBe(true);
    expect(requireAdminPermission("EDITOR", "/admin/atletas")).toBe(false);
    expect(requireAdminPermission("EDITOR", "/admin/home")).toBe(true);
  });

  it("blocks EDITOR from assistente", () => {
    expect(requireAdminPermission("EDITOR", "/admin/assistente")).toBe(false);
    expect(requireAdminPermission("ADMIN", "/admin/assistente")).toBe(true);
  });
});