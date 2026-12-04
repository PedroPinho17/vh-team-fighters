import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ cookie: null as string | null }));
const revalidateTag = vi.hoisted(() => vi.fn());

vi.mock("next/headers", () => ({
  headers: async () => new Headers(state.cookie ? { cookie: state.cookie } : {}),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("next/cache", () => ({ revalidateTag }));

import { revalidateSite } from "./revalidate-site";
import { publicTagsForPath } from "./cache-tags";
import { appendPublicLang, PUBLIC_LOCALES } from "./locale";

/** The API's GET /api/auth/get-session, keyed by the session token value. */
function sessionApi(sessions: Record<string, object | null>) {
  return vi.fn(async (_url: string, init?: RequestInit) => {
    const cookie = new Headers(init?.headers).get("cookie") ?? "";
    const token = /better-auth\.session_token=([^;]+)/.exec(cookie)?.[1] ?? "";
    const body = sessions[token] ?? null;
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
}

describe("revalidateSite (Server Action)", () => {
  let fetchMock: ReturnType<typeof sessionApi>;

  beforeEach(() => {
    revalidateTag.mockReset();
    fetchMock = sessionApi({
      admin: { user: { role: "ADMIN" } },
      editor: { user: { role: "EDITOR" } },
      superadmin: { user: { role: "SUPER_ADMIN" } },
      member: { user: { role: "NONE" } },
      mustchange: { user: { role: "ADMIN", mustChangePassword: true } },
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    state.cookie = null;
    vi.unstubAllGlobals();
  });

  it("rejects a request without any cookie and never calls the API", async () => {
    await expect(revalidateSite(["site-home"])).resolves.toEqual({
      ok: false,
      reason: "unauthenticated",
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("rejects a forged session cookie the API does not recognise", async () => {
    state.cookie = "better-auth.session_token=x";
    await expect(revalidateSite(["site-home"])).resolves.toEqual({
      ok: false,
      reason: "unauthenticated",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/auth\/get-session$/);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("rejects a valid session without a backoffice role", async () => {
    state.cookie = "better-auth.session_token=member";
    await expect(revalidateSite(["site-home"])).resolves.toEqual({ ok: false, reason: "forbidden" });
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("rejects an admin who must still change the password", async () => {
    state.cookie = "better-auth.session_token=mustchange";
    await expect(revalidateSite(["site-home"])).resolves.toEqual({ ok: false, reason: "forbidden" });
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("treats an API outage as unauthenticated", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNREFUSED"); }));
    state.cookie = "better-auth.session_token=admin";
    await expect(revalidateSite(["site-home"])).resolves.toEqual({
      ok: false,
      reason: "unauthenticated",
    });
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it.each(["admin", "editor", "superadmin"])("accepts %s and revalidates each tag once", async (who) => {
    state.cookie = `theme=dark; better-auth.session_token=${who}`;
    await expect(revalidateSite(["site-home", "faq", "site-home"])).resolves.toEqual({
      ok: true,
      tags: ["site-home", "faq"],
    });
    expect(revalidateTag.mock.calls).toEqual([["site-home"], ["faq"]]);
  });

  it("refuses unknown tags without revalidating anything", async () => {
    state.cookie = "better-auth.session_token=admin";
    await expect(revalidateSite(["site-home", "/" as never])).resolves.toEqual({
      ok: false,
      reason: "invalid",
    });
    await expect(revalidateSite([])).resolves.toEqual({ ok: false, reason: "invalid" });
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("one revalidateTag covers the cached entry of every locale", async () => {
    // Every locale's URL carries the same tag, so the single call below clears all four.
    const urls = PUBLIC_LOCALES.map((locale) => appendPublicLang("/api/public/home", locale));
    expect(new Set(urls).size).toBe(4);
    for (const url of urls) expect(publicTagsForPath(url)).toEqual(["site-home"]);

    state.cookie = "better-auth.session_token=editor";
    await revalidateSite(["site-home"]);
    expect(revalidateTag).toHaveBeenCalledTimes(1);
    expect(revalidateTag).toHaveBeenCalledWith("site-home");
  });
});
