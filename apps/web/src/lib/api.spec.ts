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

import {
  PUBLIC_FETCH_TIMEOUT_MS,
  publicGet,
  requestLocale,
  TRANSLATION_FALLBACK,
  TRANSLATION_STATUS_HEADER,
  withTimeout,
} from "./api";
import { isSiteTag, PUBLIC_SAFETY_REVALIDATE_SECONDS } from "./cache-tags";
import { PUBLIC_LOCALES } from "./locale";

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

  type Init = { cache?: string; next?: { tags?: string[]; revalidate?: number } };

  it("caches with force-cache, path tags and only the long safety revalidate", async () => {
    await publicGet("/api/public/home");
    const init = fetchMock.mock.calls[0][1] as Init;
    expect(init.cache).toBe("force-cache");
    expect(init.next?.tags).toEqual(["site-home"]);
    expect(init.next?.revalidate).toBe(PUBLIC_SAFETY_REVALIDATE_SECONDS);
  });

  it("uses the same locale-independent tags for pt, en, es and fr", async () => {
    for (const locale of PUBLIC_LOCALES) {
      cookieValue.current = locale;
      await publicGet("/api/public/site-content");
      await publicGet("/api/public/people?role=FIGHTER");
    }
    const urls = fetchMock.mock.calls.map((call) => String(call[0]));
    for (const locale of PUBLIC_LOCALES) {
      expect(urls.some((url) => url.endsWith(`/api/public/site-content?lang=${locale}`))).toBe(true);
    }
    const tagSets = fetchMock.mock.calls.map((call) => JSON.stringify((call[1] as Init).next?.tags));
    const siteContent = tagSets.filter((_, i) => i % 2 === 0);
    const people = tagSets.filter((_, i) => i % 2 === 1);
    expect(new Set(siteContent)).toEqual(new Set([JSON.stringify(["site-settings", "pages", "modalities", "faq"])]));
    expect(new Set(people)).toEqual(new Set([JSON.stringify(["people"])]));
    for (const call of fetchMock.mock.calls) {
      for (const tag of (call[1] as Init).next?.tags ?? []) {
        expect(isSiteTag(tag)).toBe(true);
        expect(tag).not.toMatch(/lang|[-:](pt|en|es|fr)$/);
      }
    }
  });

  it("refetches without cache when the cached entry is a DeepL fallback", async () => {
    cookieValue.current = "fr";
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ [TRANSLATION_STATUS_HEADER]: TRANSLATION_FALLBACK }),
        json: async () => ({ heroTitle: "Treina connosco" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers(),
        json: async () => ({ heroTitle: "Entraîne-toi avec nous" }),
      });
    await expect(publicGet("/api/public/home")).resolves.toEqual({
      heroTitle: "Entraîne-toi avec nous",
    });
    expect((fetchMock.mock.calls[1][1] as Init).cache).toBe("no-store");
  });

  it("explicit tags override the path tags", async () => {
    await publicGet("/api/public/home", { tags: ["modules"] });
    expect((fetchMock.mock.calls[0][1] as Init).next?.tags).toEqual(["modules"]);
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

describe("public fetch timeout (server)", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    // An API that never answers.
    fetchMock.mockImplementation(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("withTimeout rejects after the delay and resolves when the promise is faster", async () => {
    const slow = withTimeout(new Promise(() => {}), 50, "/x");
    const assertion = expect(slow).rejects.toThrow(/timeout after 50 ms: \/x/);
    await vi.advanceTimersByTimeAsync(50);
    await assertion;
    await expect(withTimeout(Promise.resolve(7), 50)).resolves.toBe(7);
  });

  it("publicGet gives up after PUBLIC_FETCH_TIMEOUT_MS, so the caller's fallback renders", async () => {
    const result = publicGet("/api/public/people?role=FIGHTER").catch(() => "fallback");
    await vi.advanceTimersByTimeAsync(PUBLIC_FETCH_TIMEOUT_MS - 1);
    let settled = false;
    void result.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toBe("fallback");
  });

  it("timeoutMs: 0 waits for the API (detail pages, where a failure means 404)", async () => {
    let settled = false;
    void publicGet("/api/public/posts/x", { timeoutMs: 0 }).then(
      () => (settled = true),
      () => (settled = true),
    );
    await vi.advanceTimersByTimeAsync(PUBLIC_FETCH_TIMEOUT_MS * 3);
    expect(settled).toBe(false);
  });

  it("never passes an AbortSignal (it would turn off Next's fetch dedupe)", async () => {
    void publicGet("/api/public/home").catch(() => null);
    await vi.advanceTimersByTimeAsync(0);
    const init = fetchMock.mock.calls[0][1] as { signal?: unknown };
    expect(init.signal).toBeUndefined();
    await vi.advanceTimersByTimeAsync(PUBLIC_FETCH_TIMEOUT_MS);
  });
});
