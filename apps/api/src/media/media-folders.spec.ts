import { describe, expect, it } from "vitest";
import { isBrandingKey, isCvKey, isMediaKey } from "./media-folders";

describe("isBrandingKey", () => {
  it("accepts safe branding/ media keys", () => {
    expect(isBrandingKey("branding/logo.png")).toBe(true);
    expect(isBrandingKey("branding/a1b2c3d4-e5f6.webp")).toBe(true);
  });

  it("rejects non-branding folders and unsafe keys", () => {
    expect(isBrandingKey("avatars/x.png")).toBe(false);
    expect(isBrandingKey("uploads/x.png")).toBe(false);
    expect(isBrandingKey("branding/../evil.png")).toBe(false);
    expect(isBrandingKey("branding/")).toBe(false);
    expect(isBrandingKey("")).toBe(false);
  });

  it("is stricter than isMediaKey alone", () => {
    expect(isMediaKey("gallery/x.jpg")).toBe(true);
    expect(isBrandingKey("gallery/x.jpg")).toBe(false);
    expect(isCvKey("cvs/p1_uuid.pdf")).toBe(true);
    expect(isBrandingKey("cvs/p1_uuid.pdf")).toBe(false);
  });
});
