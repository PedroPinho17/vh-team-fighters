export type AppRole = "SUPER_ADMIN" | "ADMIN" | "EDITOR" | "NONE";

/** Unknown / missing roles always fall back to NONE (never EDITOR). */
export function normalizeRole(role: unknown): AppRole {
  if (role === "SUPER_ADMIN" || role === "ADMIN" || role === "EDITOR" || role === "NONE") {
    return role;
  }
  return "NONE";
}

export function isSuperAdmin(role: unknown): boolean {
  return normalizeRole(role) === "SUPER_ADMIN";
}

/** Club management: SUPER_ADMIN or ADMIN. */
export function isAdminOrAbove(role: unknown): boolean {
  const r = normalizeRole(role);
  return r === "SUPER_ADMIN" || r === "ADMIN";
}

export function isBackofficeRole(role: unknown): boolean {
  const r = normalizeRole(role);
  return r === "SUPER_ADMIN" || r === "ADMIN" || r === "EDITOR";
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
