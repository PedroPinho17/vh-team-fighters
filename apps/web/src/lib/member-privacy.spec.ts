import { describe, expect, it } from "vitest";
import {
  consentSummary,
  defaultConsentBy,
  defaultConsentRole,
  gdprExportPath,
  isMinorOn,
  type MemberPrivacyInfo,
} from "./member-privacy";

const base: MemberPrivacyInfo = {
  id: "m 1",
  fullName: "Rui Silva",
  status: "ACTIVE",
  birthDate: "2015-03-10",
  guardianName: " Marta Silva ",
};

describe("member privacy helpers", () => {
  it("isMinorOn counts the birthday itself as a year", () => {
    expect(isMinorOn("2008-06-15", "2026-06-14")).toBe(true);
    expect(isMinorOn("2008-06-15", "2026-06-15")).toBe(false);
    expect(isMinorOn(null, "2026-06-15")).toBe(false);
    expect(isMinorOn("15/06/2008", "2026-06-15")).toBe(false);
  });

  it("defaults to the guardian for a minor and to the athlete otherwise", () => {
    expect(defaultConsentRole(base, "2026-01-01")).toBe("GUARDIAN");
    expect(defaultConsentBy(base, "GUARDIAN")).toBe("Marta Silva");
    const adult = { ...base, birthDate: "1990-01-01", guardianName: null };
    expect(defaultConsentRole(adult, "2026-01-01")).toBe("SELF");
    expect(defaultConsentBy(adult, "SELF")).toBe("Rui Silva");
    expect(defaultConsentBy(adult, "GUARDIAN")).toBe("");
  });

  it("summarises the consent in plain words", () => {
    expect(consentSummary(base)).toMatch(/Sem autorização registada/);
    expect(
      consentSummary({
        ...base,
        publicationConsentAt: "2026-02-03T10:00:00.000Z",
        publicationConsentBy: "Marta Silva",
        publicationConsentRole: "GUARDIAN",
      }),
    ).toBe("Autorização registada a 03/02/2026 por Marta Silva (o encarregado de educação).");
    expect(consentSummary({ ...base, publicationConsentAt: "2026-02-03T10:00:00.000Z" })).toBe(
      "Autorização registada a 03/02/2026.",
    );
  });

  it("builds the export path", () => {
    expect(gdprExportPath("m 1", "csv")).toBe("/api/admin/members/m%201/gdpr-export?format=csv");
  });
});
