import type { AdminNavGroup } from "@/lib/admin-nav";

/** Read on the server (app/admin/layout.tsx), so the first paint already has the right width. */
export const ADMIN_SIDEBAR_COOKIE = "vh_admin_sidebar";
export const ADMIN_SIDEBAR_STORAGE_KEY = "vh-admin-sidebar";
export const ADMIN_NAV_GROUPS_STORAGE_KEY = "vh-admin-nav-groups";

const ONE_YEAR = 60 * 60 * 24 * 365;

export function parseSidebarCollapsed(value: string | null | undefined): boolean {
  return value === "collapsed";
}

/** localStorage first (survives a cookie wipe), then the cookie; null = never chosen. */
export function readStoredSidebarCollapsed(): boolean | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(ADMIN_SIDEBAR_STORAGE_KEY);
    if (stored === "collapsed" || stored === "open") return stored === "collapsed";
  } catch {
    // Private mode or storage disabled: the cookie still works.
  }
  const match = document.cookie.match(new RegExp(`(?:^|; )${ADMIN_SIDEBAR_COOKIE}=([^;]*)`));
  return match ? parseSidebarCollapsed(decodeURIComponent(match[1])) : null;
}

export function persistSidebarCollapsed(collapsed: boolean): void {
  if (typeof window === "undefined") return;
  const value = collapsed ? "collapsed" : "open";
  try {
    window.localStorage.setItem(ADMIN_SIDEBAR_STORAGE_KEY, value);
  } catch {
    // ignore: the cookie below keeps the choice
  }
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${ADMIN_SIDEBAR_COOKIE}=${value}; Path=/admin; Max-Age=${ONE_YEAR}; SameSite=Lax${secure}`;
}

export type NavGroupState = Partial<Record<AdminNavGroup, boolean>>;

export function readNavGroupState(): NavGroupState {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(ADMIN_NAV_GROUPS_STORAGE_KEY) ?? "{}") as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const out: NavGroupState = {};
    for (const key of ["club", "site", "system"] as const) {
      const value = (parsed as Record<string, unknown>)[key];
      if (typeof value === "boolean") out[key] = value;
    }
    return out;
  } catch {
    return {};
  }
}

export function writeNavGroupState(state: NavGroupState): void {
  try {
    window.localStorage.setItem(ADMIN_NAV_GROUPS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

/**
 * Which groups are open: what the user chose for each one; a group never touched is open only
 * when it holds the current page. The current page's group always opens, so the active item
 * is never hidden.
 */
export function resolveOpenGroups(
  groups: readonly AdminNavGroup[],
  activeGroup: AdminNavGroup | null,
  stored: NavGroupState,
): Record<AdminNavGroup, boolean> {
  const out = { club: false, site: false, system: false } as Record<AdminNavGroup, boolean>;
  for (const key of groups) out[key] = key === activeGroup ? true : (stored[key] ?? false);
  return out;
}
