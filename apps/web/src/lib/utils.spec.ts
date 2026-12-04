import { afterEach, describe, expect, it } from "vitest";
import { mediaUrl, mediaVersion } from "./utils";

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
});
