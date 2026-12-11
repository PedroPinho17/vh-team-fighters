import "reflect-metadata";
import { describe, expect, it } from "vitest";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { GeocodeAddressDto, UpdateSiteSettingsDto } from "./site-content.dto";

async function errorsOf(Cls: new () => object, plain: Record<string, unknown>) {
  const instance = plainToInstance(Cls, plain);
  return validate(instance);
}

describe("UpdateSiteSettingsDto association coordinates", () => {
  it("accepts valid latitude and longitude", async () => {
    expect(
      await errorsOf(UpdateSiteSettingsDto, {
        associationLatitude: 40.9927,
        associationLongitude: -8.4879,
      }),
    ).toHaveLength(0);
  });

  it("accepts null to clear coordinates", async () => {
    expect(
      await errorsOf(UpdateSiteSettingsDto, {
        associationLatitude: null,
        associationLongitude: null,
      }),
    ).toHaveLength(0);
  });

  it("accepts omitted coordinates", async () => {
    expect(await errorsOf(UpdateSiteSettingsDto, {})).toHaveLength(0);
  });

  it("coerces numeric strings via Type(() => Number)", async () => {
    const instance = plainToInstance(UpdateSiteSettingsDto, {
      associationLatitude: "41.1",
      associationLongitude: "-8.5",
    });
    expect(await validate(instance)).toHaveLength(0);
    expect(instance.associationLatitude).toBe(41.1);
    expect(instance.associationLongitude).toBe(-8.5);
  });

  it.each([
    { associationLatitude: 90.1 },
    { associationLatitude: -90.1 },
    { associationLongitude: 180.1 },
    { associationLongitude: -180.1 },
    { associationLatitude: "norte" },
  ])("rejects out-of-range or non-numeric %j", async (plain) => {
    expect(await errorsOf(UpdateSiteSettingsDto, plain)).not.toHaveLength(0);
  });
});

describe("UpdateSiteSettingsDto associationLogoKey", () => {
  it("accepts a branding media key, null, empty, or omitted", async () => {
    expect(
      await errorsOf(UpdateSiteSettingsDto, { associationLogoKey: "branding/logo.png" }),
    ).toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, { associationLogoKey: null })).toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, { associationLogoKey: "" })).toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, {})).toHaveLength(0);
  });

  it("rejects javascript: and non-media strings", async () => {
    expect(
      await errorsOf(UpdateSiteSettingsDto, { associationLogoKey: "javascript:alert(1)" }),
    ).not.toHaveLength(0);
    expect(
      await errorsOf(UpdateSiteSettingsDto, { associationLogoKey: "not-a-key" }),
    ).not.toHaveLength(0);
  });
});

describe("UpdateSiteSettingsDto fightersWorldTitles", () => {
  it("accepts count in 0–999, null, or omitted", async () => {
    expect(
      await errorsOf(UpdateSiteSettingsDto, { fightersWorldTitlesCount: 0 }),
    ).toHaveLength(0);
    expect(
      await errorsOf(UpdateSiteSettingsDto, { fightersWorldTitlesCount: 999 }),
    ).toHaveLength(0);
    expect(
      await errorsOf(UpdateSiteSettingsDto, { fightersWorldTitlesCount: null }),
    ).toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, {})).toHaveLength(0);
  });

  it("turns an empty-string count into null (not 0)", async () => {
    const instance = plainToInstance(UpdateSiteSettingsDto, {
      fightersWorldTitlesCount: "",
    });
    expect(await validate(instance)).toHaveLength(0);
    expect(instance.fightersWorldTitlesCount).toBeNull();
  });

  it("coerces numeric strings for count", async () => {
    const instance = plainToInstance(UpdateSiteSettingsDto, {
      fightersWorldTitlesCount: "12",
    });
    expect(await validate(instance)).toHaveLength(0);
    expect(instance.fightersWorldTitlesCount).toBe(12);
  });

  it.each([{ fightersWorldTitlesCount: -1 }, { fightersWorldTitlesCount: 1000 }, { fightersWorldTitlesCount: 1.5 }])(
    "rejects invalid count %j",
    async (plain) => {
      expect(await errorsOf(UpdateSiteSettingsDto, plain)).not.toHaveLength(0);
    },
  );

  it("accepts label up to 40 chars, null, or omitted", async () => {
    expect(
      await errorsOf(UpdateSiteSettingsDto, {
        fightersWorldTitlesLabel: "títulos mundiais",
      }),
    ).toHaveLength(0);
    expect(
      await errorsOf(UpdateSiteSettingsDto, { fightersWorldTitlesLabel: null }),
    ).toHaveLength(0);
    expect(
      await errorsOf(UpdateSiteSettingsDto, {
        fightersWorldTitlesLabel: "a".repeat(40),
      }),
    ).toHaveLength(0);
  });

  it("trims the label and turns blank into null", async () => {
    const blank = plainToInstance(UpdateSiteSettingsDto, {
      fightersWorldTitlesLabel: "   ",
    });
    expect(await validate(blank)).toHaveLength(0);
    expect(blank.fightersWorldTitlesLabel).toBeNull();

    const trimmed = plainToInstance(UpdateSiteSettingsDto, {
      fightersWorldTitlesLabel: "  títulos  ",
    });
    expect(await validate(trimmed)).toHaveLength(0);
    expect(trimmed.fightersWorldTitlesLabel).toBe("títulos");
  });

  it("rejects a label longer than 40 characters", async () => {
    expect(
      await errorsOf(UpdateSiteSettingsDto, {
        fightersWorldTitlesLabel: "a".repeat(41),
      }),
    ).not.toHaveLength(0);
  });
});

describe("GeocodeAddressDto", () => {
  it("accepts a normal address", async () => {
    expect(
      await errorsOf(GeocodeAddressDto, {
        address: "Rua São Roque 214, Várzea/Canedo",
      }),
    ).toHaveLength(0);
  });

  it("rejects a short address", async () => {
    expect(await errorsOf(GeocodeAddressDto, { address: "ab" })).not.toHaveLength(0);
  });

  it("trims the address and rejects whitespace-only input", async () => {
    expect(await errorsOf(GeocodeAddressDto, { address: "     " })).not.toHaveLength(0);
    const instance = plainToInstance(GeocodeAddressDto, { address: "  Rua São Roque 214  " });
    expect(instance.address).toBe("Rua São Roque 214");
  });

  it("rejects an address longer than 500 characters", async () => {
    expect(await errorsOf(GeocodeAddressDto, { address: "a".repeat(501) })).not.toHaveLength(0);
  });

  it("rejects a non-string address", async () => {
    expect(await errorsOf(GeocodeAddressDto, { address: 12345 })).not.toHaveLength(0);
  });

  it("rejects a missing address", async () => {
    expect(await errorsOf(GeocodeAddressDto, {})).not.toHaveLength(0);
  });
});

describe("UpdateSiteSettingsDto site limits (mirror the DB CHECKs)", () => {
  const ranges: Array<[string, number, number]> = [
    ["associationBarDaysBefore", 0, 60],
    ["scheduleNoticeDaysAhead", 1, 60],
    ["homeNewsCount", 1, 12],
    ["homeEventsCount", 1, 12],
    ["homeFeaturedMax", 1, 12],
    ["footerSponsorsMax", 0, 24],
  ];

  it.each(ranges)("%s accepts %i..%i and rejects outside, decimals and null", async (field, min, max) => {
    expect(await errorsOf(UpdateSiteSettingsDto, { [field]: min })).toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, { [field]: max })).toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, { [field]: String(max) })).toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, { [field]: min - 1 })).not.toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, { [field]: max + 1 })).not.toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, { [field]: 2.5 })).not.toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, { [field]: null })).not.toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, { [field]: "abc" })).not.toHaveLength(0);
    // Omitted or blank = unchanged.
    expect(await errorsOf(UpdateSiteSettingsDto, {})).toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, { [field]: " " })).toHaveLength(0);
  });

  it("errors are plain pt-PT", async () => {
    const [err] = await errorsOf(UpdateSiteSettingsDto, { homeEventsCount: 20 });
    expect(Object.values(err!.constraints ?? {})).toContain(
      "O número de eventos tem de ser entre 1 e 12.",
    );
  });

  it("enrollmentNotifyEmail accepts an email or empty, rejects junk", async () => {
    expect(await errorsOf(UpdateSiteSettingsDto, { enrollmentNotifyEmail: "a@clube.pt" })).toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, { enrollmentNotifyEmail: "" })).toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, { enrollmentNotifyEmail: null })).toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, { enrollmentNotifyEmail: "nao-e-email" })).not.toHaveLength(0);
  });

  it("appShortName allows up to 12 characters", async () => {
    expect(await errorsOf(UpdateSiteSettingsDto, { appShortName: "VH Fighters" })).toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, { appShortName: "" })).toHaveLength(0);
    expect(await errorsOf(UpdateSiteSettingsDto, { appShortName: "1234567890123" })).not.toHaveLength(0);
  });
});
