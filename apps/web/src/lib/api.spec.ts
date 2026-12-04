import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cookieValue = vi.hoisted(() => ({ current: undefined as string | undefined }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "vh_locale" && cookieValue.current !== undefined
        ? { name, value: cookieValue.current }
        : undefined,
  }),
}));

import { publicGet, requestLocale } from "./api";

describe("publicGet (server)", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cookieValue.current = undefined;
    vi.unstubAllGlobals();
  });

  it("sends ?lang=en when the vh_locale cookie is en", async () => {
    cookieValue.current = "en";
    await publicGet("/api/public/home");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/public\/home\?lang=en$/);
  });

  it("passes site-home tags without a long revalidate TTL", async () => {
    await publicGet("/api/public/home", { tags: ["site-home"] });
    const init = fetchMock.mock.calls[0][1] as { next?: { tags?: string[]; revalidate?: number } };
    expect(init.next?.tags).toEqual(["site-home"]);
    expect(init.next?.revalidate).toBeUndefined();
  });

  it("appends lang to paths that already have a query string", async () => {
    cookieValue.current = "fr";
    await publicGet("/api/public/people?role=FIGHTER");
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\?role=FIGHTER&lang=fr$/);
  });

  it("falls back to pt without a cookie or with an invalid one", async () => {
    await publicGet("/api/public/home");
    cookieValue.current = "%E0%A4%A";
    await publicGet("/api/public/home");
    cookieValue.current = "de";
    await publicGet("/api/public/home");
    for (const call of fetchMock.mock.calls) {
      expect(String(call[0])).toMatch(/\?lang=pt$/);
    }
  });

  it("reads the cookie on every call (no module-level state)", async () => {
    cookieValue.current = "es";
    expect(await requestLocale()).toBe("es");
    cookieValue.current = "en";
    expect(await requestLocale()).toBe("en");
  });
});
