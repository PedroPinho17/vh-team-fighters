import { describe, expect, it } from "vitest";
import {
  canManageSecurity,
  hasRoleAtLeast,
  isAdminOrAbove,
  isBackofficeRole,
  isSuperAdmin,
  normalizeRole,
  roleLabel,
  type AppRole,
} from "./roles";

const ROLES: AppRole[] = ["SUPER_ADMIN", "ADMIN", "PRESIDENT", "EDITOR", "NONE"];

describe("normalizeRole", () => {
  it.each(ROLES)("keeps known role %s", (role) => {
    expect(normalizeRole(role)).toBe(role);
  });

  it.each([undefined, null, "", "HACKER", 0, {}])("maps %j to NONE", (value) => {
    expect(normalizeRole(value)).toBe("NONE");
  });
});

describe("hasRoleAtLeast", () => {
  it.each([
    ["SUPER_ADMIN", "ADMIN", true],
    ["ADMIN", "ADMIN", true],
    ["EDITOR", "ADMIN", false],
    ["NONE", "ADMIN", false],
    ["SUPER_ADMIN", "SUPER_ADMIN", true],
    ["ADMIN", "SUPER_ADMIN", false],
    ["EDITOR", "EDITOR", true],
    ["NONE", "EDITOR", false],
    ["NONE", "NONE", true],
  ] as const)("%s >= %s → %s", (role, min, expected) => {
    expect(hasRoleAtLeast(role, min)).toBe(expected);
  });

  it("treats undefined and unknown strings as NONE", () => {
    expect(hasRoleAtLeast(undefined, "NONE")).toBe(true);
    expect(hasRoleAtLeast("HACKER", "EDITOR")).toBe(false);
    expect(hasRoleAtLeast(undefined, "ADMIN")).toBe(false);
  });
});

describe("isSuperAdmin", () => {
  it.each([
    ["SUPER_ADMIN", true],
    ["ADMIN", false],
    ["EDITOR", false],
    ["NONE", false],
    [undefined, false],
    ["unknown", false],
  ])("%j → %s", (role, expected) => {
    expect(isSuperAdmin(role)).toBe(expected);
  });
});

describe("isAdminOrAbove", () => {
  it.each([
    ["SUPER_ADMIN", true],
    ["ADMIN", true],
    ["PRESIDENT", true],
    ["EDITOR", false],
    ["NONE", false],
    [undefined, false],
    ["unknown", false],
  ])("%j → %s", (role, expected) => {
    expect(isAdminOrAbove(role)).toBe(expected);
  });
});

describe("isBackofficeRole", () => {
  it.each([
    ["SUPER_ADMIN", true],
    ["ADMIN", true],
    ["EDITOR", true],
    ["NONE", false],
    [undefined, false],
    ["unknown", false],
  ])("%j → %s", (role, expected) => {
    expect(isBackofficeRole(role)).toBe(expected);
  });
});

describe("canManageSecurity (Sistema > Segurança gate)", () => {
  it("allows SUPER_ADMIN, ADMIN and PRESIDENT", () => {
    expect(canManageSecurity("SUPER_ADMIN")).toBe(true);
    expect(canManageSecurity("ADMIN")).toBe(true);
    expect(canManageSecurity("PRESIDENT")).toBe(true);
  });

  it("denies EDITOR, NONE, undefined and unknown", () => {
    expect(canManageSecurity("EDITOR")).toBe(false);
    expect(canManageSecurity("NONE")).toBe(false);
    expect(canManageSecurity(undefined)).toBe(false);
    expect(canManageSecurity("unknown")).toBe(false);
  });
});

describe("roleLabel", () => {
  it.each([
    ["SUPER_ADMIN", "Super administrador"],
    ["ADMIN", "Administrador"],
    ["PRESIDENT", "Presidente"],
    ["EDITOR", "Membro"],
    ["NONE", "Sem acesso"],
    [undefined, "Sem acesso"],
    ["HACKER", "Sem acesso"],
  ])("%j → %s", (role, label) => {
    expect(roleLabel(role)).toBe(label);
  });
});
