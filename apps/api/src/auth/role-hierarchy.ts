import { UserRole } from "@vh/database";

const ROLE_RANK: Record<UserRole, number> = {
  [UserRole.NONE]: 0,
  [UserRole.EDITOR]: 1,
  [UserRole.ADMIN]: 2,
  [UserRole.PRESIDENT]: 2,
  [UserRole.SUPER_ADMIN]: 3,
};

/** Hierarchy: NONE < EDITOR < ADMIN < SUPER_ADMIN. Unknown roles rank below NONE. */
export function hasRoleAtLeast(role: unknown, min: UserRole): boolean {
  if (typeof role !== "string" || !(role in ROLE_RANK)) return false;
  return ROLE_RANK[role as UserRole] >= ROLE_RANK[min];
}

/** Club management / internal sponsor fields / assistant admin scope. */
export function isAdminOrAbove(role: unknown): boolean {
  return hasRoleAtLeast(role, UserRole.ADMIN);
}
