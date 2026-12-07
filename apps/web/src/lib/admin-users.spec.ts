import { describe, expect, it } from "vitest";
import {
  USER_ROLE_OPTIONS,
  buildDeleteUserConfirm,
  buildResetPasswordConfirm,
  buildToggleActiveConfirm,
  buildUsersQuery,
  canManageUsers,
  describeCredentialsResult,
  describeDeleteResult,
  isRemovedUser,
  isSelf,
  toggleActiveLabel,
  userStatusLabel,
} from "./admin-users";

describe("canManageUsers", () => {
  it("is Super Admin only", () => {
    expect(canManageUsers("SUPER_ADMIN")).toBe(true);
    for (const role of ["ADMIN", "EDITOR", "NONE", undefined, "root"]) {
      expect(canManageUsers(role)).toBe(false);
    }
  });
});

describe("USER_ROLE_OPTIONS", () => {
  it("lists the four roles with the pt-PT labels", () => {
    expect(USER_ROLE_OPTIONS).toEqual([
      { value: "SUPER_ADMIN", label: "Super Admin" },
      { value: "ADMIN", label: "Admin" },
      { value: "EDITOR", label: "Editor" },
      { value: "NONE", label: "Sem acesso" },
    ]);
  });
});

describe("buildUsersQuery", () => {
  it("always paginates and trims the search", () => {
    expect(buildUsersQuery({ q: "  ana ", page: 2 })).toBe("q=ana&page=2&limit=25");
  });
  it("adds role / active filters and clamps the page", () => {
    expect(buildUsersQuery({ role: "ADMIN", active: false, page: 0, limit: 10 })).toBe(
      "role=ADMIN&active=false&page=1&limit=10",
    );
  });
});

describe("confirm messages", () => {
  const user = { name: "Ana Silva", email: "ana@clube.pt" };

  it("delete confirm names the user and explains the deactivate fallback", () => {
    const msg = buildDeleteUserConfirm(user);
    expect(msg).toContain("«Ana Silva»");
    expect(msg).toContain("ana@clube.pt");
    expect(msg).toContain("desativada e anonimizada");
    expect(msg).toContain("eliminada definitivamente");
  });

  it("toggle confirm differs for activate / deactivate", () => {
    expect(buildToggleActiveConfirm(user, true)).toBe("Activar a conta de «Ana Silva»?");
    expect(buildToggleActiveConfirm(user, false)).toContain("Desativar a conta de «Ana Silva»");
  });

  it("reset confirm names the user", () => {
    expect(buildResetPasswordConfirm(user)).toContain("«Ana Silva»");
  });
});

describe("describeCredentialsResult", () => {
  it("does not show a password when it was e-mailed", () => {
    expect(describeCredentialsResult({ emailed: true }, "a@b.pt")).toEqual({
      message: "Palavra-passe temporária enviada por email para a@b.pt.",
      temporaryPassword: null,
    });
  });

  it("shows the temporary password once when e-mail failed", () => {
    const out = describeCredentialsResult({ emailed: false, temporaryPassword: "ABCD-EFGH" }, "a@b.pt");
    expect(out.temporaryPassword).toBe("ABCD-EFGH");
    expect(out.message).toContain("não volta a ser mostrada");
  });
});

describe("describeDeleteResult", () => {
  it("distinguishes delete from deactivate", () => {
    expect(describeDeleteResult({ deleted: true })).toBe("Utilizador eliminado.");
    expect(describeDeleteResult({ deactivated: true, reason: "Tem registos." })).toContain(
      "desativado e anonimizado. Tem registos.",
    );
  });
});

describe("row helpers", () => {
  it("labels status and toggle", () => {
    expect(userStatusLabel(true)).toBe("Activo");
    expect(userStatusLabel(false)).toBe("Desativado");
    expect(toggleActiveLabel(true)).toBe("Desativar");
    expect(toggleActiveLabel(false)).toBe("Activar");
  });

  it("isSelf compares ids and ignores a missing session id", () => {
    expect(isSelf({ id: "a" }, "a")).toBe(true);
    expect(isSelf({ id: "a" }, "b")).toBe(false);
    expect(isSelf({ id: "a" }, undefined)).toBe(false);
  });

  it("isRemovedUser detects anonymised accounts", () => {
    expect(isRemovedUser({ id: "x1", email: "deleted-x1@invalid.local" })).toBe(true);
    expect(isRemovedUser({ id: "x1", email: "x1@clube.pt" })).toBe(false);
  });
});
