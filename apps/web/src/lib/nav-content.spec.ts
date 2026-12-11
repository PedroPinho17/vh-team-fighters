import { beforeEach, describe, expect, it, vi } from "vitest";
import { PUBLIC_MODULE_DEFAULTS } from "./modules";

const publicGet = vi.fn();
vi.mock("@/lib/api", () => ({ publicGet: (path: string) => publicGet(path) }));

import { getNavContentFlags, historyIsEmpty, sponsorsFlag } from "./nav-content";

describe("historyIsEmpty", () => {
  it("is empty without milestones, text and founding data", () => {
    expect(historyIsEmpty(null)).toBe(true);
    expect(historyIsEmpty({ page: null, foundedYear: null, founderName: null, milestones: [] })).toBe(true);
    expect(historyIsEmpty({ page: { intro: "  ", bodyMarkdown: "" }, milestones: [] })).toBe(true);
  });

  it("has content with any of milestones, intro, body, founded year or founder", () => {
    expect(historyIsEmpty({ milestones: [{}] })).toBe(false);
    expect(historyIsEmpty({ page: { intro: "Olá" } })).toBe(false);
    expect(historyIsEmpty({ page: { bodyMarkdown: "# x" } })).toBe(false);
    expect(historyIsEmpty({ foundedYear: 2009 })).toBe(false);
    expect(historyIsEmpty({ founderName: "VH" })).toBe(false);
    expect(historyIsEmpty({ founder: { id: "p1" } })).toBe(false);
  });
});

describe("getNavContentFlags", () => {
  const modules = { ...PUBLIC_MODULE_DEFAULTS, news: true, events: true, gallery: true, history: true, sponsors: true };

  beforeEach(() => {
    publicGet.mockReset();
  });

  function answer(map: Record<string, unknown>) {
    publicGet.mockImplementation(async (path: string) => {
      if (path in map) {
        const value = map[path];
        if (value instanceof Error) throw value;
        return value;
      }
      throw new Error(`unexpected ${path}`);
    });
  }

  it("flags emptiness per area", async () => {
    answer({
      "/api/public/people?role=COACH": [{ id: 1 }],
      "/api/public/people?role=FIGHTER": [],
      "/api/public/posts": [],
      "/api/public/events": [{ id: 1 }],
      "/api/public/gallery": [],
      "/api/public/history": { page: null, foundedYear: null, founderName: null, milestones: [] },
      "/api/public/graduations": [{ modalityId: "m1" }],
    });
    expect(await getNavContentFlags(modules)).toEqual({
      coaches: true,
      fighters: false,
      posts: false,
      events: true,
      gallery: false,
      history: false,
      graduacoes: true,
    });
  });

  it("leaves a flag unknown when its request fails", async () => {
    answer({
      "/api/public/people?role=COACH": new Error("boom"),
      "/api/public/people?role=FIGHTER": [{ id: 1 }],
      "/api/public/posts": new Error("boom"),
      "/api/public/events": [],
      "/api/public/gallery": [],
      "/api/public/history": new Error("boom"),
      "/api/public/graduations": new Error("boom"),
    });
    const flags = await getNavContentFlags(modules);
    expect(flags.coaches).toBeUndefined();
    expect(flags.posts).toBeUndefined();
    expect(flags.history).toBeUndefined();
    expect(flags.graduacoes).toBeUndefined();
    expect(flags.fighters).toBe(true);
  });

  it("does not fetch areas whose module is off", async () => {
    answer({
      "/api/public/people?role=COACH": [],
      "/api/public/people?role=FIGHTER": [],
      "/api/public/graduations": [],
    });
    const flags = await getNavContentFlags(
      { ...PUBLIC_MODULE_DEFAULTS, news: false, events: false, gallery: false, history: false },
    );
    expect(publicGet.mock.calls.map((c) => c[0]).sort()).toEqual([
      "/api/public/graduations",
      "/api/public/people?role=COACH",
      "/api/public/people?role=FIGHTER",
    ]);
    expect(flags.posts).toBeUndefined();
    expect(flags.history).toBeUndefined();
    expect(flags.graduacoes).toBe(false);
  });
});

describe("sponsorsFlag", () => {
  it("is unknown when the module is off, otherwise whether any sponsor exists", () => {
    expect(sponsorsFlag({ ...PUBLIC_MODULE_DEFAULTS, sponsors: false }, 3)).toBeUndefined();
    expect(sponsorsFlag({ ...PUBLIC_MODULE_DEFAULTS, sponsors: true }, 3)).toBe(true);
    expect(sponsorsFlag({ ...PUBLIC_MODULE_DEFAULTS, sponsors: true }, 0)).toBe(false);
  });
});
