import { beforeEach, describe, expect, it, vi } from "vitest";

const getSiteContent = vi.hoisted(() => vi.fn());
vi.mock("@/lib/site-content", () => ({ getSiteContent }));

import { adminManifest } from "./manifest";
import { loadAppShortName } from "./manifest-settings";

describe("admin manifest short name", () => {
  beforeEach(() => {
    getSiteContent.mockReset();
  });

  it("uses the stored «Nome curto da app»", async () => {
    getSiteContent.mockResolvedValue({ settings: { appShortName: "Clube VH" } });
    const name = await loadAppShortName();
    expect(adminManifest(name).short_name).toBe("Clube VH");
  });

  it("keeps VHTF when the setting is empty", async () => {
    getSiteContent.mockResolvedValue({ settings: { appShortName: "  " } });
    expect(adminManifest(await loadAppShortName()).short_name).toBe("VHTF");
    getSiteContent.mockResolvedValue({ settings: null });
    expect(adminManifest(await loadAppShortName()).short_name).toBe("VHTF");
  });

  it("never breaks when settings cannot be loaded", async () => {
    getSiteContent.mockImplementation(async () => {
      throw new Error("API down");
    });
    await expect(loadAppShortName()).resolves.toBeNull();
    expect(adminManifest(null).short_name).toBe("VHTF");
  });
});
