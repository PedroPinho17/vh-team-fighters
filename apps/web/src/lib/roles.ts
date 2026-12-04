export type AppRole = "SUPER_ADMIN" | "ADMIN" | "EDITOR" | "NONE";

const ROLE_RANK: Record<AppRole, number> = {
  NONE: 0,
  EDITOR: 1,
  ADMIN: 2,
  SUPER_ADMIN: 3,
};

/** Unknown / missing roles always fall back to NONE (never EDITOR). */
export function normalizeRole(role: unknown): AppRole {
  if (role === "SUPER_ADMIN" || role === "ADMIN" || role === "EDITOR" || role === "NONE") {
    return role;
  }
  return "NONE";
}

/** Hierarchy: NONE < EDITOR < ADMIN < SUPER_ADMIN. */
export function hasRoleAtLeast(role: unknown, min: AppRole): boolean {
  return ROLE_RANK[normalizeRole(role)] >= ROLE_RANK[min];
}

export function isSuperAdmin(role: unknown): boolean {
  return normalizeRole(role) === "SUPER_ADMIN";
}

/** Club management: SUPER_ADMIN or ADMIN. */
export function isAdminOrAbove(role: unknown): boolean {
  return hasRoleAtLeast(role, "ADMIN");
}

export function isBackofficeRole(role: unknown): boolean {
  return hasRoleAtLeast(role, "EDITOR");
}

/** Sistema > Segurança: ADMIN and SUPER_ADMIN. */
export function canManageSecurity(role: unknown): boolean {
  return isAdminOrAbove(role);
}

export function roleLabel(role: unknown): string {
  switch (normalizeRole(role)) {
    case "SUPER_ADMIN":
      return "Super Admin";
    case "ADMIN":
      return "Admin";
    case "EDITOR":
      return "Editor";
    default:
      return "Sem acesso";
  }
}
