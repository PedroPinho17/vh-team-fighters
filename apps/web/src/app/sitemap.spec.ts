import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ sponsors: true }));

vi.mock("@/lib/modules", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/modules")>();
  return {
    ...actual,
    getPublicModules: async () => ({ ...actual.PUBLIC_MODULE_DEFAULTS, sponsors: state.sponsors }),
  };
});
vi.mock("@/lib/api", () => ({ publicGet: async () => [] }));

import sitemap from "./sitemap";

const urls = async () => (await sitemap()).map((entry) => new URL(entry.url).pathname);

beforeEach(() => {
  state.sponsors = true;
});

describe("sitemap and the sponsors module", () => {
  it("lists /patrocinadores with the module on", async () => {
    expect(await urls()).toContain("/patrocinadores");
  });

  it("leaves /patrocinadores out with the module off", async () => {
    state.sponsors = false;
    const paths = await urls();
    expect(paths).not.toContain("/patrocinadores");
    expect(paths).toContain("/contactos");
  });
});
