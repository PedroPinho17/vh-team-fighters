import { describe, expect, it } from "vitest";
import { HERO_IMAGE_MODES } from "@vh/shared";
import { HeroImageMode } from "./enums";

describe("HeroImageMode sync with @vh/shared", () => {
  it("HERO_IMAGE_MODES equals Object.values(HeroImageMode)", () => {
    expect([...HERO_IMAGE_MODES].sort()).toEqual(Object.values(HeroImageMode).sort());
  });
});
