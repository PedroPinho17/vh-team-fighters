import { ForbiddenException } from "@nestjs/common";
import { describe, expect, it } from "vitest";
import { assertSiteLimitPermissions, SITE_LIMITS_FORBIDDEN } from "./site-content.controller";
import { pickSiteLimits } from "./site-content.service";

describe("assertSiteLimitPermissions", () => {
  it("allows backoffice roles with the area permission", () => {
    expect(() => assertSiteLimitPermissions({ scheduleNoticeDaysAhead: 20 }, "EDITOR")).not.toThrow();
    expect(() => assertSiteLimitPermissions({ footerSponsorsMax: 4, homeNewsCount: 2 }, "ADMIN")).not.toThrow();
  });

  it("refuses roles without the permission, in pt-PT", () => {
    expect(() => assertSiteLimitPermissions({ homeNewsCount: 2 }, "NONE")).toThrow(ForbiddenException);
    expect(() => assertSiteLimitPermissions({ homeNewsCount: 2 }, null)).toThrow(SITE_LIMITS_FORBIDDEN);
  });

  it("ignores fields that were not sent", () => {
    expect(() => assertSiteLimitPermissions({}, "NONE")).not.toThrow();
  });
});

describe("pickSiteLimits", () => {
  it("returns every limit within range or its default", () => {
    expect(pickSiteLimits(null)).toEqual({
      associationBarDaysBefore: 7,
      scheduleNoticeDaysAhead: 14,
      homeNewsCount: 3,
      homeEventsCount: 3,
      homeFeaturedMax: 3,
      footerSponsorsMax: 8,
    });
    expect(pickSiteLimits({ homeNewsCount: 99, footerSponsorsMax: 0 })).toMatchObject({
      homeNewsCount: 3,
      footerSponsorsMax: 0,
    });
  });
});
