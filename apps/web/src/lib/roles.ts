import type { UserRole } from "@vh/shared";
import {
  hasRoleAtLeast,
  isAdminOrAbove,
  isBackofficeRole,
  isSuperAdmin,
  normalizeRole,
  roleLabel,
} from "@vh/shared";

export type AppRole = UserRole;

export {
  hasRoleAtLeast,
  isAdminOrAbove,
  isBackofficeRole,
  isSuperAdmin,
  normalizeRole,
  roleLabel,
};

/** Sistema > Segurança: ADMIN, PRESIDENT and SUPER_ADMIN. */
export function canManageSecurity(role: unknown): boolean {
  return isAdminOrAbove(role);
}