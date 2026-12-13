import { adminFetch } from "@/lib/admin-api";

/** One page of an admin list (`GET …?page=&limit=`), as the API returns it. */
export type AdminPage<T> = { items: T[]; total: number; page: number; limit: number };

export const ADMIN_LIST_PAGE_SIZE = 25;

export function adminPagePath(path: string, page: number, limit = ADMIN_LIST_PAGE_SIZE): string {
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}page=${Math.max(1, Math.floor(page))}&limit=${limit}`;
}

/**
 * Fetches a page; when it came back empty but the list is not (the last row of the page was
 * just removed, or someone else deleted rows), fetches the last page that still has rows.
 */
export async function fetchAdminPage<T, P extends AdminPage<T> = AdminPage<T>>(
  path: string,
  page: number,
  limit = ADMIN_LIST_PAGE_SIZE,
): Promise<P> {
  const first = await adminFetch<P>(adminPagePath(path, page, limit));
  if (first.items.length === 0 && first.page > 1 && first.total > 0) {
    const last = Math.max(1, Math.ceil(first.total / first.limit));
    return adminFetch<P>(adminPagePath(path, last, limit));
  }
  return first;
}
