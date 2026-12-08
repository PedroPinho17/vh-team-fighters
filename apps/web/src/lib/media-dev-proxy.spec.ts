import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isDevMediaPath,
  isDevMediaProxyEnabled,
  mediaUpstream,
  toDevMediaUrl,
} from "./media-dev-proxy";
import { isConfiguredMediaUrl, mediaUrl } from "./utils";

const GARAGE = "http://vh-media.web.garage.localhost:3902";

afterEach(() => {
  vi.unstubAllEnvs();
});

function local() {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_S3_PUBLIC_URL", GARAGE);
}

describe("media dev proxy — local Garage in development", () => {
  it("is on for the local Garage web host", () => {
    local();
    expect(isDevMediaProxyEnabled()).toBe(true);
  });

  it("is on with no media env (the local default is Garage)", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_S3_PUBLIC_URL", undefined);
    expect(isDevMediaProxyEnabled()).toBe(true);
    expect(mediaUrl("home/hero.webp")).toBe("/media/home/hero.webp");
  });

  it("serves keys from /media and keeps the cache-busting query", () => {
    local();
    expect(mediaUrl("home/hero.webp")).toBe("/media/home/hero.webp");
    expect(mediaUrl("home/hero.webp", 1710000000000)).toBe("/media/home/hero.webp?v=1710000000000");
    expect(mediaUrl("home/hero.webp?w=1200", 5)).toBe("/media/home/hero.webp?w=1200&v=5");
  });

  it("rewrites old rows that stored the full local Garage URL", () => {
    local();
    expect(mediaUrl(`${GARAGE}/sponsors/a.png`)).toBe("/media/sponsors/a.png");
    expect(toDevMediaUrl(`${GARAGE}/home/x.webp?v=1`)).toBe("/media/home/x.webp?v=1");
  });

  it("leaves other hosts, other buckets and the bare origin untouched", () => {
    local();
    expect(mediaUrl("https://cdn.example.org/a.png")).toBe("https://cdn.example.org/a.png");
    expect(toDevMediaUrl("http://outro.web.garage.localhost:3902/a.png")).toBe(
      "http://outro.web.garage.localhost:3902/a.png",
    );
    expect(toDevMediaUrl("http://127.0.0.1:3902/a.png")).toBe("http://127.0.0.1:3902/a.png");
    expect(toDevMediaUrl(`${GARAGE}/`)).toBe(`${GARAGE}/`);
    expect(toDevMediaUrl("not a url")).toBe("not a url");
  });

  it("marks /media paths as configured media so the hero is optimised", () => {
    local();
    expect(isDevMediaPath("/media/home/hero.webp")).toBe(true);
    expect(isConfiguredMediaUrl("/media/home/hero.webp?v=1")).toBe(true);
    expect(isConfiguredMediaUrl("/mediax/home/hero.webp")).toBe(false);
  });

  it("forwards to 127.0.0.1 on the web port with the bucket Host header", () => {
    local();
    expect(mediaUpstream(["home", "a b.webp"])).toBeNull();
    expect(mediaUpstream(["home", "0f2c-1.webp"])).toEqual({
      hostname: "127.0.0.1",
      port: 3902,
      hostHeader: "vh-media.web.garage.localhost",
      path: "/home/0f2c-1.webp",
    });
  });

  it("refuses unsafe or empty keys", () => {
    local();
    expect(mediaUpstream([])).toBeNull();
    expect(mediaUpstream(["..", "etc"])).toBeNull();
    expect(mediaUpstream(["home", "."])).toBeNull();
    expect(mediaUpstream(["home/../x"])).toBeNull();
    expect(mediaUpstream(["home", "x%2F.png"])).toBeNull();
    expect(mediaUpstream(["home", "x\\y.png"])).toBeNull();
  });
});

describe("media dev proxy — production and remote hosts", () => {
  it("is off in production even with the local Garage host (compose-smoke)", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_S3_PUBLIC_URL", GARAGE);
    expect(isDevMediaProxyEnabled()).toBe(false);
    expect(mediaUrl("home/hero.webp")).toBe(`${GARAGE}/home/hero.webp`);
    expect(mediaUpstream(["home", "hero.webp"])).toBeNull();
    expect(isConfiguredMediaUrl("/media/home/hero.webp")).toBe(false);
  });

  it("is off for an R2/S3 public URL, in any environment", () => {
    for (const env of ["production", "development"]) {
      vi.stubEnv("NODE_ENV", env);
      vi.stubEnv("NEXT_PUBLIC_S3_PUBLIC_URL", "https://pub-abc.r2.dev");
      expect(isDevMediaProxyEnabled()).toBe(false);
      expect(mediaUrl("home/hero.webp", 7)).toBe("https://pub-abc.r2.dev/home/hero.webp?v=7");
      expect(mediaUpstream(["home", "hero.webp"])).toBeNull();
    }
  });

  it("is off for 127.0.0.1 and https hosts that only look local", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_S3_PUBLIC_URL", "http://127.0.0.1:3902");
    expect(isDevMediaProxyEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_S3_PUBLIC_URL", "https://vh-media.web.garage.localhost");
    expect(isDevMediaProxyEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_S3_PUBLIC_URL", "http://.web.garage.localhost:3902");
    expect(isDevMediaProxyEnabled()).toBe(false);
  });

  it("keeps include-bucket URLs for a non-local host unchanged", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_S3_PUBLIC_URL", "https://s3.example.org");
    vi.stubEnv("NEXT_PUBLIC_S3_INCLUDE_BUCKET", "true");
    vi.stubEnv("NEXT_PUBLIC_S3_BUCKET", "vh-media");
    expect(mediaUrl("home/hero.webp")).toBe("https://s3.example.org/vh-media/home/hero.webp");
  });
});
