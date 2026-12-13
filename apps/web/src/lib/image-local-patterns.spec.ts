import { hasLocalMatch } from "next/dist/shared/lib/match-local-pattern";
import { describe, expect, it } from "vitest";
import { IMAGE_LOCAL_PATTERNS, PRIVATE_MEDIA_PATH } from "./image-local-patterns";
import { PRIVATE_MEDIA_PATH as UTILS_PRIVATE_MEDIA_PATH, mediaUrl } from "./utils";

const allowed = (src: string) => hasLocalMatch(IMAGE_LOCAL_PATTERNS, src);

describe("IMAGE_LOCAL_PATTERNS", () => {
  it("aceita media local com ?v= (proxy de desenvolvimento)", () => {
    expect(allowed("/media/home/76176781-12b8-4cbc-b3a5-d832470764a6.webp?v=1796847963906")).toBe(true);
    expect(allowed("/media/brand/logo.png")).toBe(true);
  });

  it("aceita media privada com ?v=", () => {
    const url = mediaUrl("members/abc.webp", 1796847963906);
    expect(url).toBe(`${PRIVATE_MEDIA_PATH}/members/abc.webp?v=1796847963906`);
    expect(allowed(url!)).toBe(true);
  });

  it("aceita ficheiros de public/ e imports estáticos sem query string", () => {
    expect(allowed("/logo.png")).toBe(true);
    expect(allowed("/icons/icon-192.png")).toBe(true);
    expect(allowed("/_next/static/media/logo.abc123.png")).toBe(true);
  });

  it("recusa query string fora das pastas de media", () => {
    expect(allowed("/logo.png?v=1")).toBe(false);
    expect(allowed("/_next/static/media/logo.png?x=1")).toBe(false);
  });

  it("usa o mesmo caminho de media privada que lib/utils", () => {
    expect(PRIVATE_MEDIA_PATH).toBe(UTILS_PRIVATE_MEDIA_PATH);
  });

  it("está ligado ao next.config.ts", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const src = readFileSync(resolve(__dirname, "../../next.config.ts"), "utf8");
    expect(src).toMatch(/from "\.\/src\/lib\/image-local-patterns"/);
    expect(src).toMatch(/localPatterns:\s*IMAGE_LOCAL_PATTERNS/);
  });
});
