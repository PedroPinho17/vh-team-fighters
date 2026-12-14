import { describe, expect, it, vi } from "vitest";
import { ensureGarageGlobalAlias, garageAdminConfig } from "./garage-admin";

const config = { url: "http://127.0.0.1:3903", token: "t0ken" };
const KEY = "GKabcdef0123456789abcdef01234567";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("garageAdminConfig", () => {
  it("needs both the URL and the token", () => {
    expect(garageAdminConfig({})).toBeNull();
    expect(garageAdminConfig({ GARAGE_ADMIN_URL: "http://g:3903" })).toBeNull();
    expect(garageAdminConfig({ GARAGE_ADMIN_URL: "http://g:3903", GARAGE_ADMIN_TOKEN: "  " })).toBeNull();
    expect(garageAdminConfig({ GARAGE_ADMIN_URL: " http://g:3903/ ", GARAGE_ADMIN_TOKEN: " x " })).toEqual({
      url: "http://g:3903",
      token: "x",
    });
  });
});

describe("ensureGarageGlobalAlias", () => {
  it("adds the global alias to the bucket that only has the key's local alias", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse([
          { id: "media", globalAliases: ["vh-media"], localAliases: [] },
          { id: "priv", globalAliases: [], localAliases: [{ accessKeyId: KEY, alias: "vh-private" }] },
        ]),
      )
      .mockResolvedValueOnce(jsonResponse({ id: "priv", globalAliases: ["vh-private"] }));
    await expect(ensureGarageGlobalAlias(config, "vh-private", KEY, fetchImpl)).resolves.toBe("aliased");
    expect(fetchImpl).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:3903/v2/ListBuckets",
      expect.objectContaining({ method: "GET", headers: expect.objectContaining({ Authorization: "Bearer t0ken" }) }),
    );
    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      "http://127.0.0.1:3903/v2/AddBucketAlias",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ bucketId: "priv", globalAlias: "vh-private" }) }),
    );
  });

  it("leaves a bucket that already has the global alias alone", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([{ id: "priv", globalAliases: ["vh-private"], localAliases: [] }]));
    await expect(ensureGarageGlobalAlias(config, "vh-private", KEY, fetchImpl)).resolves.toBe("already-global");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("does not touch another key's bucket", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(
      jsonResponse([
        { id: "other", globalAliases: [], localAliases: [{ accessKeyId: "GKother", alias: "vh-private" }] },
      ]),
    );
    await expect(ensureGarageGlobalAlias(config, "vh-private", KEY, fetchImpl)).resolves.toBe("not-found");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("fails on an HTTP error (e.g. wrong token)", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(new Response("forbidden", { status: 403 }));
    await expect(ensureGarageGlobalAlias(config, "vh-private", KEY, fetchImpl)).rejects.toThrow(/HTTP 403/);
  });
});
