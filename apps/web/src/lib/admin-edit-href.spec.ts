import { describe, expect, it } from "vitest";
import { editHrefForEntity } from "./content-translations";

describe("editHrefForEntity deep links", () => {
  it("adds ?edit= and optional focus=translations for modal entities", () => {
    expect(editHrefForEntity("post", "p1")).toBe("/admin/posts?edit=p1");
    expect(editHrefForEntity("modality", "m1", { focusTranslations: true })).toBe(
      "/admin/modalidades?edit=m1&focus=translations",
    );
  });

  it("uses ?page= for page_content", () => {
    expect(editHrefForEntity("page_content", "pg1", { focusTranslations: true })).toBe(
      "/admin/paginas?page=pg1&focus=translations",
    );
  });

  it("uses #traducoes for single-form pages when focusing translations", () => {
    expect(editHrefForEntity("site_home")).toBe("/admin/home");
    expect(editHrefForEntity("site_home", null, { focusTranslations: true })).toBe(
      "/admin/home#traducoes",
    );
    expect(editHrefForEntity("site_settings", "x", { focusTranslations: true })).toBe(
      "/admin/definicoes#traducoes",
    );
    expect(editHrefForEntity("history_page", "historia", { focusTranslations: true })).toBe(
      "/admin/historia#traducoes",
    );
  });

  it("returns null for non-translatable types", () => {
    expect(editHrefForEntity("sponsor")).toBeNull();
    expect(editHrefForEntity("contact_settings", "c1")).toBeNull();
  });
});
