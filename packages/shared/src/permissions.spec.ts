import { describe, expect, it } from "vitest";
import {
  PERMISSION_AREAS,
  PERMISSION_AREA_META,
  ROLE_PERMISSIONS,
  can,
  canAssignRole,
  canModifyUser,
  roleLabel,
  pendingSecondFactor,
  requiresSecondFactor,
  sessionHasSecondFactor,
} from "./permissions";

const ROLES = ["SUPER_ADMIN", "ADMIN", "PRESIDENT", "EDITOR", "NONE"] as const;
type MatrixRole = (typeof ROLES)[number];

const ADMIN_LIKE_EXCLUDED = [
  "sistema.traducoes",
  "sistema.modulos",
  "clube.atletas.eliminar_definitivo",
] as const;

function expectedCan(role: MatrixRole, area: (typeof PERMISSION_AREAS)[number]): boolean {
  if (role === "NONE") return false;
  if (role === "EDITOR") return area.startsWith("site.");
  if (role === "SUPER_ADMIN") return true;
  if (role === "ADMIN" || role === "PRESIDENT") {
    return !ADMIN_LIKE_EXCLUDED.includes(area as (typeof ADMIN_LIKE_EXCLUDED)[number]);
  }
  return false;
}

describe("permission matrix", () => {
  it.each(ROLES.flatMap((role) => PERMISSION_AREAS.map((area) => [role, area] as const)))(
    "%s × %s matches target",
    (role, area) => {
      expect(can(role, area)).toBe(expectedCan(role, area));
      expect(ROLE_PERMISSIONS[role].includes(area)).toBe(expectedCan(role, area));
    },
  );

  it("PRESIDENT has the same areas as ADMIN", () => {
    expect([...ROLE_PERMISSIONS.PRESIDENT].sort()).toEqual([...ROLE_PERMISSIONS.ADMIN].sort());
  });

  it("EDITOR has only site.* areas", () => {
    expect(ROLE_PERMISSIONS.EDITOR.every((a) => a.startsWith("site."))).toBe(true);
    expect(ROLE_PERMISSIONS.EDITOR).toHaveLength(
      PERMISSION_AREAS.filter((a) => a.startsWith("site.")).length,
    );
    expect(ROLE_PERMISSIONS.EDITOR.includes("clube.assistente" as never)).toBe(false);
  });

  it("SUPER_ADMIN includes auditoria and eliminar_definitivo", () => {
    expect(can("SUPER_ADMIN", "auditoria")).toBe(true);
    expect(can("SUPER_ADMIN", "clube.atletas.eliminar_definitivo")).toBe(true);
  });

  it("ADMIN cannot access super-admin-only system areas in matrix", () => {
    expect(can("ADMIN", "sistema.traducoes")).toBe(false);
    expect(can("ADMIN", "sistema.modulos")).toBe(false);
    expect(can("ADMIN", "clube.atletas.eliminar_definitivo")).toBe(false);
    expect(can("ADMIN", "sistema.utilizadores")).toBe(true);
  });
});

describe("roleLabel", () => {
  it.each([
    ["SUPER_ADMIN", "Super administrador"],
    ["ADMIN", "Administrador"],
    ["PRESIDENT", "Presidente"],
    ["EDITOR", "Membro"],
    ["NONE", "Sem acesso"],
  ] as const)("%s → %s", (role, label) => {
    expect(roleLabel(role)).toBe(label);
  });
});

describe("permission metadata", () => {
  it("every area has label and group", () => {
    for (const area of PERMISSION_AREAS) {
      expect(PERMISSION_AREA_META[area].label.length).toBeGreaterThan(0);
      expect(["club", "site", "system"]).toContain(PERMISSION_AREA_META[area].group);
    }
  });
});
describe("canModifyUser (users admin hierarchy)", () => {
  // [actor, target, allowed]
  const MATRIX: Array<[string, string, boolean]> = [
    ["SUPER_ADMIN", "SUPER_ADMIN", true],
    ["SUPER_ADMIN", "ADMIN", true],
    ["SUPER_ADMIN", "PRESIDENT", true],
    ["SUPER_ADMIN", "EDITOR", true],
    ["ADMIN", "SUPER_ADMIN", false],
    ["ADMIN", "ADMIN", false],
    ["ADMIN", "PRESIDENT", false],
    ["ADMIN", "EDITOR", true],
    ["ADMIN", "NONE", true],
    ["PRESIDENT", "ADMIN", false],
    ["PRESIDENT", "PRESIDENT", false],
    ["PRESIDENT", "EDITOR", true],
    ["EDITOR", "EDITOR", false],
    ["EDITOR", "NONE", true],
    ["NONE", "NONE", false],
    ["bogus", "NONE", false],
    ["ADMIN", "bogus", true],
  ];
  for (const [actor, target, allowed] of MATRIX) {
    it(`${actor} → ${target}: ${allowed ? "allowed" : "denied"}`, () => {
      expect(canModifyUser(actor, target)).toBe(allowed);
    });
  }
});

describe("canAssignRole (same level or below)", () => {
  const ROLES = ["SUPER_ADMIN", "ADMIN", "PRESIDENT", "EDITOR", "NONE"] as const;
  // actor → roles it may assign
  const ALLOWED: Record<string, readonly string[]> = {
    SUPER_ADMIN: ROLES,
    ADMIN: ["ADMIN", "PRESIDENT", "EDITOR", "NONE"],
    PRESIDENT: ["ADMIN", "PRESIDENT", "EDITOR", "NONE"],
    EDITOR: ["EDITOR", "NONE"],
    NONE: [],
    bogus: [],
  };
  for (const [actor, allowed] of Object.entries(ALLOWED)) {
    for (const role of ROLES) {
      const expected = allowed.includes(role);
      it(`${actor} assigns ${role}: ${expected ? "allowed" : "denied"}`, () => {
        expect(canAssignRole(actor, role)).toBe(expected);
      });
    }
  }
  it("unknown target roles are never assignable (except by SUPER_ADMIN, which the DTO rejects)", () => {
    expect(canAssignRole("ADMIN", "bogus")).toBe(false);
    expect(canAssignRole("ADMIN", undefined)).toBe(false);
  });
});

describe("second factor", () => {
  it("is required for management roles only", () => {
    expect(["SUPER_ADMIN", "ADMIN", "PRESIDENT"].map(requiresSecondFactor)).toEqual([true, true, true]);
    expect(["EDITOR", "NONE", undefined, "x"].map(requiresSecondFactor)).toEqual([false, false, false, false]);
  });

  it("a passkey or a verified code counts; a password alone does not", () => {
    expect(sessionHasSecondFactor("passkey")).toBe(true);
    expect(sessionHasSecondFactor("second-factor")).toBe(true);
    expect(sessionHasSecondFactor("password")).toBe(false);
    expect(sessionHasSecondFactor(null)).toBe(false);
  });

  it("says what is missing: setup without TOTP, verify when this session skipped it", () => {
    expect(pendingSecondFactor({ role: "ADMIN", authMethod: "password" })).toBe("setup");
    expect(pendingSecondFactor({ role: "ADMIN", twoFactorEnabled: true, authMethod: "password" })).toBe("verify");
    expect(pendingSecondFactor({ role: "ADMIN", twoFactorEnabled: true })).toBe("verify");
    expect(pendingSecondFactor({ role: "PRESIDENT", authMethod: "passkey" })).toBeNull();
    expect(pendingSecondFactor({ role: "EDITOR", authMethod: "password" })).toBeNull();
  });
});
