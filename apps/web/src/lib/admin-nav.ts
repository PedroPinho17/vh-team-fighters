import { isAdminOrAbove, isSuperAdmin, type AppRole } from "@/lib/roles";
import type { PublicModules } from "@/lib/modules";

export type AdminNavSection = {
  href: string;
  label: string;
  exact?: boolean;
  adminOnly?: boolean;
  superAdminOnly?: boolean;
  moduleKey?: keyof PublicModules;
  moduleAny?: (keyof PublicModules)[];
};

/** Shared nav visibility rules for sidebar + unit tests. */
export function filterAdminSections<T extends AdminNavSection>(
  items: T[],
  role: AppRole,
  modules: PublicModules,
): T[] {
  return items.filter((s) => {
    if (s.superAdminOnly && !isSuperAdmin(role)) return false;
    if (s.adminOnly && !isAdminOrAbove(role)) return false;
    if (s.moduleKey && !modules[s.moduleKey]) return false;
    if (s.moduleAny && !s.moduleAny.some((key) => modules[key])) return false;
    return true;
  });
}

export function canSeeBillingNav(
  role: AppRole,
  modules: Pick<PublicModules, "payments" | "membership">,
): boolean {
  return isAdminOrAbove(role) && (modules.payments || modules.membership);
}
