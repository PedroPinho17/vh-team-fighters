import { beforeEach, describe, expect, it, vi } from "vitest";

const adminFetch = vi.fn();
vi.mock("@/lib/admin-api", () => ({ adminFetch: (...args: unknown[]) => adminFetch(...args) }));

import { adminPagePath, fetchAdminPage } from "./admin-page";

beforeEach(() => adminFetch.mockReset());

describe("admin pages", () => {
  it("builds the page query", () => {
    expect(adminPagePath("/api/admin/posts", 2)).toBe("/api/admin/posts?page=2&limit=25");
    expect(adminPagePath("/api/admin/x?a=1", 0, 10)).toBe("/api/admin/x?a=1&page=1&limit=10");
  });

  it("returns the requested page when it has rows", async () => {
    adminFetch.mockResolvedValueOnce({ items: [1], total: 30, page: 2, limit: 25 });
    await expect(fetchAdminPage("/api/admin/posts", 2)).resolves.toMatchObject({ page: 2 });
    expect(adminFetch).toHaveBeenCalledTimes(1);
  });

  it("falls back to the last page when the requested one became empty", async () => {
    adminFetch
      .mockResolvedValueOnce({ items: [], total: 50, page: 3, limit: 25 })
      .mockResolvedValueOnce({ items: [1], total: 50, page: 2, limit: 25 });
    await expect(fetchAdminPage("/api/admin/posts", 3)).resolves.toMatchObject({ page: 2 });
    expect(adminFetch).toHaveBeenLastCalledWith("/api/admin/posts?page=2&limit=25");
  });

  it("an empty list stays on page 1", async () => {
    adminFetch.mockResolvedValueOnce({ items: [], total: 0, page: 1, limit: 25 });
    await expect(fetchAdminPage("/api/admin/posts", 1)).resolves.toMatchObject({ total: 0 });
    expect(adminFetch).toHaveBeenCalledTimes(1);
  });
});
