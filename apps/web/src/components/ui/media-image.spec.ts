import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/utils", () => ({
  isConfiguredMediaUrl: (url: string) =>
    url.startsWith("https://media.example.com/") || url.startsWith("/media/"),
}));

import { isOptimizableImage } from "./media-image";

describe("isOptimizableImage", () => {
  it("optimises media on the configured host and the dev /media proxy, query included", () => {
    expect(isOptimizableImage("https://media.example.com/home/hero.webp")).toBe(true);
    expect(isOptimizableImage("/media/branding/logo.png?v=1")).toBe(true);
  });

  it("optimises local public files without a query string", () => {
    expect(isOptimizableImage("/logo.png")).toBe(true);
  });

  it("passes through what /_next/image cannot or may not fetch", () => {
    expect(isOptimizableImage("https://other.example.com/x.png")).toBe(false);
    expect(isOptimizableImage("//other.example.com/x.png")).toBe(false);
    expect(isOptimizableImage("/logo.png?v=2")).toBe(false);
    expect(isOptimizableImage("/api/admin/media/private/people/a.webp")).toBe(false);
    expect(isOptimizableImage("blob:http://localhost/abc")).toBe(false);
    expect(isOptimizableImage("data:image/png;base64,AAAA")).toBe(false);
  });
});
