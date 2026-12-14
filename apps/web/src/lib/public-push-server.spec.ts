import { beforeEach, describe, expect, it, vi } from "vitest";

const { publicGet } = vi.hoisted(() => ({ publicGet: vi.fn() }));
vi.mock("@/lib/api", () => ({ publicGet: (...a: unknown[]) => publicGet(...a) }));

import { getPublicPushStatus, PUBLIC_PUSH_DISABLED } from "./public-push-server";
import { publicTagsForPath } from "./cache-tags";

beforeEach(() => publicGet.mockReset());

describe("getPublicPushStatus", () => {
  it("passes through an enabled status, keeping only known topics", async () => {
    publicGet.mockResolvedValue({
      enabled: true,
      publicKey: "KEY",
      topics: { events: true, news: false, association: true, extra: true },
    });
    await expect(getPublicPushStatus()).resolves.toEqual({
      enabled: true,
      publicKey: "KEY",
      topics: { events: true, news: false, association: true },
    });
    expect(publicGet).toHaveBeenCalledWith("/api/public/push");
  });

  it("is off on error, without keys or without any topic", async () => {
    publicGet.mockRejectedValueOnce(new Error("down"));
    await expect(getPublicPushStatus()).resolves.toEqual(PUBLIC_PUSH_DISABLED);
    publicGet.mockResolvedValueOnce({ enabled: true, publicKey: null, topics: { events: true } });
    await expect(getPublicPushStatus()).resolves.toEqual(PUBLIC_PUSH_DISABLED);
    publicGet.mockResolvedValueOnce({ enabled: true, publicKey: "KEY", topics: {} });
    await expect(getPublicPushStatus()).resolves.toEqual(PUBLIC_PUSH_DISABLED);
    publicGet.mockResolvedValueOnce({ enabled: false, publicKey: "KEY", topics: { news: true } });
    await expect(getPublicPushStatus()).resolves.toEqual(PUBLIC_PUSH_DISABLED);
  });

  it("is refreshed with the modules (a module switched off removes its topic)", () => {
    expect(publicTagsForPath("/api/public/push")).toEqual(["modules"]);
  });
});
