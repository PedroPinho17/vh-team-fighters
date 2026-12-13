import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(resolve(__dirname, "../..", rel), "utf8");

describe("paged admin lists (enrollments, posts, gallery)", () => {
  it.each([
    ["app/admin/(panel)/enrollments/page.tsx", '"/api/admin/enrollments"'],
    ["app/admin/(panel)/posts/page.tsx", '"/api/admin/posts"'],
    ["app/admin/(panel)/gallery/page.tsx", '"/api/admin/gallery"'],
  ])("%s loads one page and shows the pager", (file, path) => {
    const src = read(file);
    expect(src).toContain(`fetchAdminPage<`);
    expect(src).toContain(path);
    expect(src).toContain("<Pager");
    expect(src).toContain("limit={ADMIN_LIST_PAGE_SIZE}");
    // Loading and empty states stay in place.
    expect(src).toContain("<AdminListBody");
    expect(src).toMatch(/empty=\{!(listLoading|loading) && /);
    // The whole list is never fetched as an array any more.
    expect(src).not.toMatch(/adminFetch<\w+\[\]>\("\/api\/admin\/(enrollments|posts|gallery)"\)/);
  });

  it("deep links to an item on another page read it by id", () => {
    expect(read("app/admin/(panel)/posts/page.tsx")).toContain("adminFetch<Post>(`/api/admin/posts/${encodeURIComponent(id)}`)");
    expect(read("app/admin/(panel)/gallery/page.tsx")).toContain("adminFetch<Item>(`/api/admin/gallery/${encodeURIComponent(id)}`)");
  });

  it("a new photo's default order comes from the API, not from the current page", () => {
    const src = read("app/admin/(panel)/gallery/page.tsx");
    expect(src).toContain("setNextOrder(data.nextSortOrder)");
    expect(src).not.toContain("nextListOrder(");
  });
});
