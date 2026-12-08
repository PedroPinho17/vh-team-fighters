import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";

function call(slug: string) {
  const request = new NextRequest(`http://127.0.0.1:3000/modalidades/${slug}?utm=x`);
  return GET(request, { params: Promise.resolve({ slug }) });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("GET /modalidades/[slug]", () => {
  it("answers 301 from an old slug to the current modality card", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ slug: "muay-thai" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await call("muay-tay");
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("/modalidades#muay-thai");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/public\/modalities\/resolve\/muay-tay$/),
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("sends unknown slugs back to the list without a permanent redirect", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    const res = await call("karate");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/modalidades");
  });

  it("survives the API being down", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    }));
    const res = await call("boxe");
    expect(res.status).toBe(302);
  });
});
