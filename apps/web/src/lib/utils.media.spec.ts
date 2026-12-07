import { afterEach, describe, expect, it } from "vitest";
import { isConfiguredMediaUrl } from "./utils";

const ORIGINAL = process.env.NEXT_PUBLIC_S3_PUBLIC_URL;

afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.NEXT_PUBLIC_S3_PUBLIC_URL;
  else process.env.NEXT_PUBLIC_S3_PUBLIC_URL = ORIGINAL;
});

describe("isConfiguredMediaUrl", () => {
  it("accepts the configured media origin", () => {
    process.env.NEXT_PUBLIC_S3_PUBLIC_URL = "https://media.example.com";
    expect(isConfiguredMediaUrl("https://media.example.com/home/crest.png")).toBe(true);
    expect(isConfiguredMediaUrl("https://media.example.com/x?v=1")).toBe(true);
  });

  it("rejects another host", () => {
    process.env.NEXT_PUBLIC_S3_PUBLIC_URL = "https://media.example.com";
    expect(isConfiguredMediaUrl("https://cdn.other.com/home/crest.png")).toBe(false);
  });

  it("rejects relative keys and invalid URLs", () => {
    process.env.NEXT_PUBLIC_S3_PUBLIC_URL = "https://media.example.com";
    expect(isConfiguredMediaUrl("home/crest.png")).toBe(false);
    expect(isConfiguredMediaUrl("/home/crest.png")).toBe(false);
    expect(isConfiguredMediaUrl(null)).toBe(false);
    expect(isConfiguredMediaUrl("not a url")).toBe(false);
  });

  it("falls back to the local Garage origin when env is unset", () => {
    delete process.env.NEXT_PUBLIC_S3_PUBLIC_URL;
    expect(
      isConfiguredMediaUrl("http://vh-media.web.garage.localhost:3902/home/crest.png"),
    ).toBe(true);
    expect(isConfiguredMediaUrl("https://media.example.com/home/crest.png")).toBe(false);
  });
});
