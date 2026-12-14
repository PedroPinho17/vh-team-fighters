import { describe, expect, it } from "vitest";
import { PublicationConsentRole } from "@vh/database";
import { nextPersonConsent, type PersonConsentState } from "./people-consent";

const now = new Date("2026-05-01T09:00:00Z");
const earlier = new Date("2025-01-01T00:00:00Z");
const granted: PersonConsentState = {
  publicationConsent: true,
  publicationConsentAt: earlier,
  publicationConsentBy: "Ana Lutadora",
  publicationConsentRole: PublicationConsentRole.SELF,
};

describe("nextPersonConsent", () => {
  it("withdrawing clears the record", () => {
    expect(nextPersonConsent(granted, { publicationConsent: false }, now)).toEqual({
      publicationConsent: false,
      publicationConsentAt: null,
      publicationConsentBy: null,
      publicationConsentRole: null,
    });
  });

  it("a new consent needs who gave it and records the date", () => {
    expect(() => nextPersonConsent(null, { publicationConsent: true }, now)).toThrow(/quem deu/);
    expect(() => nextPersonConsent(null, { publicationConsent: true, by: "   " }, now)).toThrow(/quem deu/);
    expect(nextPersonConsent(null, { publicationConsent: true, by: " Mãe do Rui ", role: "GUARDIAN" }, now)).toEqual({
      publicationConsent: true,
      publicationConsentAt: now,
      publicationConsentBy: "Mãe do Rui",
      publicationConsentRole: PublicationConsentRole.GUARDIAN,
    });
  });

  it("a new consent with no author typed is given by the person", () => {
    expect(nextPersonConsent(null, { publicationConsent: true, name: " Ana Lutadora " }, now)).toEqual({
      publicationConsent: true,
      publicationConsentAt: now,
      publicationConsentBy: "Ana Lutadora",
      publicationConsentRole: PublicationConsentRole.SELF,
    });
    expect(
      nextPersonConsent(null, { publicationConsent: true, by: "", role: "GUARDIAN", name: "Rui" }, now),
    ).toMatchObject({ publicationConsentBy: "Rui", publicationConsentRole: PublicationConsentRole.SELF });
    expect(() => nextPersonConsent(null, { publicationConsent: true, name: "  " }, now)).toThrow(/quem deu/);
  });

  it("an existing consent keeps its date; the author can be corrected but not erased", () => {
    expect(nextPersonConsent(granted, { publicationConsent: true }, now)).toEqual(granted);
    expect(nextPersonConsent(granted, { publicationConsent: true, by: "Ana L.", role: "GUARDIAN" }, now)).toEqual({
      ...granted,
      publicationConsentBy: "Ana L.",
      publicationConsentRole: PublicationConsentRole.GUARDIAN,
    });
    expect(() => nextPersonConsent(granted, { publicationConsent: true, by: "" }, now)).toThrow(/quem deu/);
  });

  it("legacy consent (no author) stays valid until an author is typed", () => {
    const legacy = { ...granted, publicationConsentBy: null, publicationConsentRole: null };
    expect(nextPersonConsent(legacy, { publicationConsent: true, role: "SELF" }, now)).toEqual(legacy);
    expect(nextPersonConsent(legacy, { publicationConsent: true, by: "Ana" }, now)).toMatchObject({
      publicationConsentAt: earlier,
      publicationConsentBy: "Ana",
      publicationConsentRole: PublicationConsentRole.SELF,
    });
  });

  it("previously not granted (or granted without date) is a new consent", () => {
    const off = { ...granted, publicationConsent: false };
    expect(() => nextPersonConsent(off, { publicationConsent: true }, now)).toThrow(/quem deu/);
    expect(nextPersonConsent({ ...granted, publicationConsentAt: null }, { publicationConsent: true, by: "X" }, now))
      .toMatchObject({ publicationConsentAt: now });
  });
});
