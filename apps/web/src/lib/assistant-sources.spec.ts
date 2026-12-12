import { describe, expect, it } from "vitest";
import { safeSources } from "./assistant-sources";

const ok = { documentId: "d1", title: "Regulamento", page: 3, url: "/api/public/assistant-documents/d1/file#page=3" };

describe("safeSources", () => {
  it("keeps only sources that point to the API's PDF routes at a page", () => {
    expect(safeSources(null)).toEqual([]);
    expect(safeSources("x")).toEqual([]);
    expect(
      safeSources([
        ok,
        { ...ok, title: "  Guia  ", url: "/api/admin/assistant/documents/d2/file#page=12", page: 12 },
        { ...ok, url: "https://exemplo.pt/x.pdf#page=1" },
        { ...ok, url: "javascript:alert(1)" },
        { ...ok, url: "/api/public/assistant-documents/d1/file" },
        { ...ok, url: "/api/public/assistant-documents/../x/file#page=1" },
        { ...ok, title: " " },
        { ...ok, page: 0 },
        { ...ok, page: 1.5 },
        { ...ok, page: "2" },
        null,
        7,
      ]),
    ).toEqual([ok, { documentId: "d1", title: "Guia", page: 12, url: "/api/admin/assistant/documents/d2/file#page=12" }]);
  });

  it("returns at most five sources and tolerates a missing id", () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ ...ok, page: i + 1, url: `/api/public/assistant-documents/d1/file#page=${i + 1}` }));
    expect(safeSources(many)).toHaveLength(5);
    expect(safeSources([{ title: "A", page: 1, url: "/api/public/assistant-documents/a/file#page=1" }])[0]!.documentId).toBe("");
  });
});
