import { describe, expect, it } from "vitest";
import {
  CLUB_PILLAR_ICONS,
  isClubPillarIcon,
  resolveClubPillarIcon,
} from "./club-pillars";

describe("club-pillars", () => {
  it("accepts every allowlisted icon", () => {
    for (const icon of CLUB_PILLAR_ICONS) {
      expect(isClubPillarIcon(icon)).toBe(true);
    }
  });

  it("rejects unknown or non-string icons", () => {
    expect(isClubPillarIcon("sword")).toBe(false);
    expect(isClubPillarIcon("")).toBe(false);
    expect(isClubPillarIcon(null)).toBe(false);
    expect(isClubPillarIcon(1)).toBe(false);
  });

  it("resolveClubPillarIcon falls back per slot without accepting arbitrary strings", () => {
    expect(resolveClubPillarIcon("crosshair", 0)).toBe("crosshair");
    expect(resolveClubPillarIcon("bogus", 0)).toBe("crosshair");
    expect(resolveClubPillarIcon(null, 1)).toBe("sparkles");
    expect(resolveClubPillarIcon("", 2)).toBe("shield");
  });
});
