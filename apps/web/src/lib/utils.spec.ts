import { afterEach, describe, expect, it } from "vitest";
import { isPrivateMediaKey, mediaUrl, mediaVersion } from "./utils";

describe("mediaUrl cache busting", () => {
  const previousPublic = process.env.NEXT_PUBLIC_S3_PUBLIC_URL;
  const previousInclude = process.env.NEXT_PUBLIC_S3_INCLUDE_BUCKET;

  afterEach(() => {
    if (previousPublic === undefined) delete process.env.NEXT_PUBLIC_S3_PUBLIC_URL;
    else process.env.NEXT_PUBLIC_S3_PUBLIC_URL = previousPublic;
    if (previousInclude === undefined) delete process.env.NEXT_PUBLIC_S3_INCLUDE_BUCKET;
    else process.env.NEXT_PUBLIC_S3_INCLUDE_BUCKET = previousInclude;
  });

  it("returns null without a key", () => {
    expect(mediaUrl(null)).toBeNull();
    expect(mediaUrl(undefined)).toBeNull();
  });

  it("appends ?v= from updatedAt timestamp", () => {
    process.env.NEXT_PUBLIC_S3_PUBLIC_URL = "http://127.0.0.1:3902";
    delete process.env.NEXT_PUBLIC_S3_INCLUDE_BUCKET;
    const url = mediaUrl("home/hero.jpg", "2026-03-04T12:00:00.000Z");
    expect(url).toBe(
      `http://127.0.0.1:3902/home/hero.jpg?v=${Date.parse("2026-03-04T12:00:00.000Z")}`,
    );
  });

  it("mediaVersion accepts Date and number", () => {
    expect(mediaVersion(new Date("2026-01-01T00:00:00.000Z"))).toBe(
      String(Date.parse("2026-01-01T00:00:00.000Z")),
    );
    expect(mediaVersion(1710000000000)).toBe("1710000000000");
  });

  it("uses & when the key already has a query string", () => {
    process.env.NEXT_PUBLIC_S3_PUBLIC_URL = "https://media.example.org/";
    delete process.env.NEXT_PUBLIC_S3_INCLUDE_BUCKET;
    expect(mediaUrl("home/hero.jpg?w=1200", 1710000000000)).toBe(
      "https://media.example.org/home/hero.jpg?w=1200&v=1710000000000",
    );
  });

  it("keeps a full http(s) key as-is and still versions it", () => {
    process.env.NEXT_PUBLIC_S3_PUBLIC_URL = "https://media.example.org";
    expect(mediaUrl("https://cdn.example.org/a.png")).toBe("https://cdn.example.org/a.png");
    expect(mediaUrl("https://cdn.example.org/a.png?x=1", 5)).toBe(
      "https://cdn.example.org/a.png?x=1&v=5",
    );
  });

  it("adds the bucket when NEXT_PUBLIC_S3_INCLUDE_BUCKET=true (path-style Garage)", () => {
    process.env.NEXT_PUBLIC_S3_PUBLIC_URL = "http://127.0.0.1:3900";
    process.env.NEXT_PUBLIC_S3_INCLUDE_BUCKET = "true";
    expect(mediaUrl("home/hero.jpg", "2026-03-04T12:00:00.000Z")).toBe(
      `http://127.0.0.1:3900/vh-media/home/hero.jpg?v=${Date.parse("2026-03-04T12:00:00.000Z")}`,
    );
  });

  it("drops ?v= for an invalid date or Date instead of appending junk", () => {
    process.env.NEXT_PUBLIC_S3_PUBLIC_URL = "https://media.example.org";
    delete process.env.NEXT_PUBLIC_S3_INCLUDE_BUCKET;
    expect(mediaUrl("home/hero.jpg", "not a date")).toBe("https://media.example.org/home/hero.jpg");
    expect(mediaUrl("home/hero.jpg", new Date("nope"))).toBe("https://media.example.org/home/hero.jpg");
    expect(mediaUrl("home/hero.jpg", "")).toBe("https://media.example.org/home/hero.jpg");
    expect(mediaUrl("home/hero.jpg", Number.NaN)).toBe("https://media.example.org/home/hero.jpg");
  });

  it("is stable for the same updatedAt (no per-render value)", () => {
    process.env.NEXT_PUBLIC_S3_PUBLIC_URL = "https://media.example.org";
    const at = "2026-03-04T12:00:00.000Z";
    expect(mediaUrl("home/hero.jpg", at)).toBe(mediaUrl("home/hero.jpg", at));
  });
});

describe("mediaUrl for private media", () => {
  it("sends athlete photos and CVs through the API, never to the public bucket", () => {
    expect(mediaUrl("members/0a1b.webp")).toBe("/api/admin/media/private/members/0a1b.webp");
    expect(mediaUrl("cvs/p1_x.pdf")).toBe("/api/admin/media/private/cvs/p1_x.pdf");
    expect(mediaUrl("members/0a1b.webp", 1710000000000)).toBe(
      "/api/admin/media/private/members/0a1b.webp?v=1710000000000",
    );
  });

  it("keeps public folders on the media host", () => {
    expect(mediaUrl("gallery/a.png")).not.toContain("/api/admin/media/private");
    expect(isPrivateMediaKey("gallery/a.png")).toBe(false);
    expect(isPrivateMediaKey("members/../x")).toBe(false);
    expect(isPrivateMediaKey("members/a.png")).toBe(true);
  });
});
