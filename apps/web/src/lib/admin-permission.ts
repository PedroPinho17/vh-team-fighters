import { AREA_TO_HREF, can, type PermissionArea } from "@vh/shared";

/** Paths that any signed-in backoffice user may open (no matrix area). */
export const ADMIN_PATHS_WITHOUT_AREA = ["/admin/perfil"] as const;

const HREF_TO_AREA = Object.fromEntries(
  Object.entries(AREA_TO_HREF).map(([area, path]) => [path, area]),
) as Record<string, PermissionArea>;

/** Exact dashboard / sidebar href → permission (e.g. `/admin/home` → `site.home`). */
export function permissionAreaForAdminHref(href: string): PermissionArea | undefined {
  return HREF_TO_AREA[href];
}

export function canAccessAdminHref(role: unknown, href: string): boolean {
  const area = permissionAreaForAdminHref(href);
  return area ? can(role, area) : true;
}

/** Longest href prefix wins (e.g. nested email editors under /admin/emails). */
const SORTED_HREF_PREFIXES = Object.entries(HREF_TO_AREA).sort(
  (a, b) => b[0].length - a[0].length,
);

/** Nested routes that do not share the parent path’s default area. */
const PATH_PREFIX_OVERRIDES: ReadonlyArray<{ prefix: string; area: PermissionArea }> = [
  { prefix: "/admin/definicoes/pagamentos", area: "sistema.definicoes" },
];

function isAllowedWithoutArea(pathname: string): boolean {
  return ADMIN_PATHS_WITHOUT_AREA.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

/**
 * Map a backoffice pathname to a permission area, or `null` when no area applies
 * (profile) or the path is unknown (allowed by default).
 */
export function permissionAreaForAdminPath(pathname: string): PermissionArea | null {
  if (isAllowedWithoutArea(pathname)) return null;

  for (const { prefix, area } of PATH_PREFIX_OVERRIDES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return area;
  }

  for (const [href, area] of SORTED_HREF_PREFIXES) {
    if (href === "/admin") {
      if (pathname === "/admin") return area;
      continue;
    }
    if (pathname === href || pathname.startsWith(`${href}/`)) return area;
  }

  return null;
}

/** Whether the role may open this admin pathname (module flags are handled separately). */
export function requireAdminPermission(role: unknown, pathname: string): boolean {
  const area = permissionAreaForAdminPath(pathname);
  if (area === null) return true;
  return can(role, area);
}