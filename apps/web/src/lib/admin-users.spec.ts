import { describe, expect, it } from "vitest";
import {
  USER_ROLE_FILTER_OPTIONS,
  buildDeleteUserConfirm,
  buildResetPasswordConfirm,
  buildResetTwoFactorConfirm,
  canResetTwoFactor,
  buildToggleActiveConfirm,
  buildUserRoleOptions,
  buildUsersQuery,
  canManageUsers,
  canModifyUserAccount,
  describeCredentialsResult,
  describeDeleteResult,
  formatRolePermissionBlurb,
  isRemovedUser,
  isSelf,
  permissionSummaryByGroup,
  presidentAssignBlocked,
  toggleActiveLabel,
  userStatusLabel,
} from "./admin-users";

describe("canManageUsers", () => {
  it("allows SUPER_ADMIN, ADMIN and PRESIDENT", () => {
    expect(canManageUsers("SUPER_ADMIN")).toBe(true);
    expect(canManageUsers("ADMIN")).toBe(true);
    expect(canManageUsers("PRESIDENT")).toBe(true);
  });

  it("denies EDITOR, NONE and unknown", () => {
    for (const role of ["EDITOR", "NONE", undefined, "root"]) {
      expect(canManageUsers(role)).toBe(false);
    }
  });
});

describe("buildUserRoleOptions", () => {
  it("includes Super administrador only for SUPER_ADMIN actors", () => {
    const sa = buildUserRoleOptions("SUPER_ADMIN").map((o) => o.value);
    expect(sa).toEqual(["SUPER_ADMIN", "ADMIN", "PRESIDENT", "EDITOR", "NONE"]);
    const admin = buildUserRoleOptions("ADMIN").map((o) => o.value);
    expect(admin).toEqual(["ADMIN", "PRESIDENT", "EDITOR", "NONE"]);
  });

  it("offers only the actor's level or below (same rule as the API)", () => {
    expect(buildUserRoleOptions("PRESIDENT").map((o) => o.value)).toEqual(["ADMIN", "PRESIDENT", "EDITOR", "NONE"]);
    expect(buildUserRoleOptions("EDITOR").map((o) => o.value)).toEqual(["EDITOR", "NONE"]);
    expect(buildUserRoleOptions("NONE")).toEqual([]);
    expect(buildUserRoleOptions(undefined)).toEqual([]);
  });

  it("attaches role descriptions for hints", () => {
    const president = buildUserRoleOptions("ADMIN").find((o) => o.value === "PRESIDENT");
    expect(president?.description).toMatch(/administrador/i);
  });
});

describe("USER_ROLE_FILTER_OPTIONS", () => {
  it("lists every role with pt-PT labels", () => {
    expect(USER_ROLE_FILTER_OPTIONS).toEqual([
      { value: "SUPER_ADMIN", label: "Super administrador" },
      { value: "ADMIN", label: "Administrador" },
      { value: "PRESIDENT", label: "Presidente" },
      { value: "EDITOR", label: "Membro" },
      { value: "NONE", label: "Sem acesso" },
    ]);
  });
});

describe("formatRolePermissionBlurb", () => {
  it("summarises by permission group", () => {
    const blurb = formatRolePermissionBlurb("EDITOR");
    expect(blurb).toMatch(/^Pode:/);
    expect(blurb).toMatch(/Não pode:/);
    const groups = permissionSummaryByGroup("EDITOR");
    expect(groups.can.join(", ")).toMatch(/Site/i);
    expect(groups.cannot.join(", ")).toMatch(/Gestão do clube|Sistema/i);
  });
});

describe("presidentAssignBlocked", () => {
  const users = [{ id: "p1", name: "Maria Costa", role: "PRESIDENT" as const }];

  it("blocks assigning Presidente when another user holds the role", () => {
    expect(presidentAssignBlocked(users, "u2")).toEqual({ blocked: true, holderName: "Maria Costa" });
  });

  it("allows the current president to keep the role", () => {
    expect(presidentAssignBlocked(users, "p1")).toEqual({ blocked: false });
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
      ok: true,
      message: "Palavra-passe temporária enviada por email para a@b.pt.",
      temporaryPassword: null,
    });
  });

  it("never claims the e-mail was sent when it failed and the API withheld the password", () => {
    const out = describeCredentialsResult({ emailed: false }, "a@b.pt");
    expect(out).toMatchObject({ ok: false, temporaryPassword: null });
    expect(out.message).not.toContain("enviada por email");
    expect(out.message).toContain("Super Administrador");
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
    expect(userStatusLabel(true)).toBe("Ativo");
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
describe("canModifyUserAccount", () => {
  it("mirrors the API rank rule", () => {
    expect(canModifyUserAccount("SUPER_ADMIN", { role: "ADMIN" })).toBe(true);
    expect(canModifyUserAccount("ADMIN", { role: "PRESIDENT" })).toBe(false);
    expect(canModifyUserAccount("ADMIN", { role: "ADMIN" })).toBe(false);
    expect(canModifyUserAccount("PRESIDENT", { role: "ADMIN" })).toBe(false);
    expect(canModifyUserAccount("ADMIN", { role: "EDITOR" })).toBe(true);
    expect(canModifyUserAccount("ADMIN", { role: "SUPER_ADMIN" })).toBe(false);
  });
});

describe("second factor reset", () => {
  const target = { id: "u2", email: "ana@vh.pt", name: "Ana", twoFactorEnabled: true };

  it("is offered only to a Super Admin, on someone else's account with 2FA set", () => {
    expect(canResetTwoFactor("SUPER_ADMIN", target, "u1")).toBe(true);
    expect(canResetTwoFactor("ADMIN", target, "u1")).toBe(false);
    expect(canResetTwoFactor("PRESIDENT", target, "u1")).toBe(false);
    expect(canResetTwoFactor("SUPER_ADMIN", target, "u2")).toBe(false);
    expect(canResetTwoFactor("SUPER_ADMIN", { ...target, twoFactorEnabled: false }, "u1")).toBe(false);
    expect(
      canResetTwoFactor("SUPER_ADMIN", { ...target, email: "deleted-u2@invalid.local" }, "u1"),
    ).toBe(false);
  });

  it("names the account and asks to confirm the identity first", () => {
    const text = buildResetTwoFactorConfirm(target);
    expect(text).toContain("«Ana» (ana@vh.pt)");
    expect(text).toContain("sessões abertas são terminadas");
    expect(text).toContain("Confirma primeiro a identidade");
  });
});
