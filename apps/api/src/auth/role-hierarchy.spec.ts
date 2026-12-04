import { describe, expect, it } from "vitest";
import { UserRole } from "@vh/database";
import { hasRoleAtLeast, isAdminOrAbove } from "./role-hierarchy";

describe("hasRoleAtLeast", () => {
  it.each([
    [UserRole.SUPER_ADMIN, UserRole.ADMIN, true],
    [UserRole.ADMIN, UserRole.ADMIN, true],
    [UserRole.EDITOR, UserRole.ADMIN, false],
    [UserRole.NONE, UserRole.ADMIN, false],
    [UserRole.SUPER_ADMIN, UserRole.SUPER_ADMIN, true],
    [UserRole.ADMIN, UserRole.SUPER_ADMIN, false],
    [UserRole.EDITOR, UserRole.EDITOR, true],
    [UserRole.NONE, UserRole.EDITOR, false],
    [UserRole.NONE, UserRole.NONE, true],
  ] as const)("%s >= %s → %s", (role, min, expected) => {
    expect(hasRoleAtLeast(role, min)).toBe(expected);
  });

  it("rejects undefined, null, and unknown strings", () => {
    expect(hasRoleAtLeast(undefined, UserRole.ADMIN)).toBe(false);
    expect(hasRoleAtLeast(null, UserRole.ADMIN)).toBe(false);
    expect(hasRoleAtLeast("HACKER", UserRole.NONE)).toBe(false);
    expect(hasRoleAtLeast(123, UserRole.NONE)).toBe(false);
  });
});

describe("isAdminOrAbove", () => {
  it.each([
    [UserRole.SUPER_ADMIN, true],
    [UserRole.ADMIN, true],
    [UserRole.EDITOR, false],
    [UserRole.NONE, false],
    [undefined, false],
    [null, false],
    ["unknown", false],
  ])("%j → %s", (role, expected) => {
    expect(isAdminOrAbove(role)).toBe(expected);
  });
});
