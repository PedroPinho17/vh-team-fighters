import { describe, expect, it } from "vitest";
import { ADMIN_AREA_TAGS, publicTagsForPath, SITE_TAGS } from "./cache-tags";
import { appendPublicLang, PUBLIC_LOCALES } from "./locale";

/** Every public GET the site makes (see apps/api `@Get("api/public/...")`). */
const PUBLIC_PATHS = [
  "/api/public/home",
  "/api/public/site-content",
  "/api/public/contact",
  "/api/public/modules",
  "/api/public/people?role=FIGHTER",
  "/api/public/events",
  "/api/public/events/abc",
  "/api/public/posts",
  "/api/public/posts/um-slug",
  "/api/public/plans",
  "/api/public/sponsors",
  "/api/public/associacao",
  "/api/public/associacao/ementa",
  "/api/public/gallery",
  "/api/public/schedule",
  "/api/public/schedule-exceptions",
  "/api/public/history",
  "/api/public/nav",
];

describe("cache tags", () => {
  it("tags every public endpoint", () => {
    for (const path of PUBLIC_PATHS) expect(publicTagsForPath(path).length).toBeGreaterThan(0);
  });

  it("ignores the locale: the same tags for pt, en, es and fr", () => {
    for (const path of PUBLIC_PATHS) {
      const tags = PUBLIC_LOCALES.map((l) => JSON.stringify(publicTagsForPath(appendPublicLang(path, l))));
      expect(new Set(tags).size).toBe(1);
    }
  });

  it("does not match a longer unrelated prefix", () => {
    expect(publicTagsForPath("/api/public/homepage")).toEqual([]);
    expect(publicTagsForPath("/api/public/chat")).toEqual([]);
  });

  it("each admin area revalidates a tag that a public fetch actually carries", () => {
    const carried = new Set(PUBLIC_PATHS.flatMap((p) => publicTagsForPath(p)));
    for (const [area, tags] of Object.entries(ADMIN_AREA_TAGS)) {
      expect(tags.length, area).toBeGreaterThan(0);
      for (const tag of tags) expect(carried.has(tag), `${area}:${tag}`).toBe(true);
    }
  });

  it("FAQ, pages and modalities saves refresh the shared site-content bundle", () => {
    const bundle = publicTagsForPath("/api/public/site-content");
    for (const area of ["faq", "pages", "modalities", "settings"] as const) {
      expect(ADMIN_AREA_TAGS[area].some((tag) => bundle.includes(tag))).toBe(true);
    }
    // Modality names appear on the schedule.
    expect(publicTagsForPath("/api/public/schedule")).toContain("modalities");
  });

  it("menu saves refresh the public nav, which also depends on module flags and content", () => {
    expect(ADMIN_AREA_TAGS.menu).toEqual(["nav"]);
    const nav = publicTagsForPath("/api/public/nav");
    expect(nav).toContain("nav");
    for (const tag of ["modules", "history", "people", "events", "posts", "gallery", "sponsors"]) {
      expect(nav, tag).toContain(tag);
    }
  });

  it("module flags revalidate every tag", () => {
    expect([...ADMIN_AREA_TAGS.modules].sort()).toEqual([...SITE_TAGS].sort());
  });
});

describe("association digital menu", () => {
  it("is refreshed by association saves and by settings (club name, logo)", () => {
    const tags = publicTagsForPath("/api/public/associacao/ementa?lang=pt");
    expect(tags).toEqual(expect.arrayContaining(["associacao", "site-settings"]));
    expect(tags).toEqual(expect.arrayContaining([...ADMIN_AREA_TAGS.associacao]));
  });
});
