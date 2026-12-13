import { describe, expect, it } from "vitest";
import {
  ANONYMISED_TEXT,
  ageOn,
  anonymisedEmail,
  anonymisedName,
  gdprExportCsv,
  isMinorOn,
  parseExportFormat,
  resolvePublicationConsent,
  scrubAuditMetadata,
} from "./member-gdpr";

describe("ageOn / isMinorOn", () => {
  it("counts whole years and handles the birthday itself", () => {
    expect(ageOn("2008-06-15", "2026-06-14")).toBe(17);
    expect(ageOn("2008-06-15", "2026-06-15")).toBe(18);
    expect(ageOn("2008-06-15", "2026-07-01")).toBe(18);
    expect(isMinorOn("2008-06-15", "2026-06-14")).toBe(true);
    expect(isMinorOn("2008-06-15", "2026-06-15")).toBe(false);
  });

  it("unknown or malformed dates are not minors", () => {
    expect(ageOn(null, "2026-01-01")).toBeNull();
    expect(ageOn("15/06/2008", "2026-01-01")).toBeNull();
    expect(ageOn("2008-06-15", "hoje")).toBeNull();
    expect(isMinorOn(undefined, "2026-01-01")).toBe(false);
  });
});

describe("resolvePublicationConsent", () => {
  const now = new Date("2026-03-01T10:00:00Z");
  const adult = { fullName: "Ana Silva", birthDate: "1990-01-01", guardianName: null };
  const minor = { fullName: "Rui Silva", birthDate: "2015-01-01", guardianName: "Marta Silva" };

  it("withdrawal clears every field", () => {
    expect(resolvePublicationConsent(adult, { granted: false }, "2026-03-01", now)).toEqual({
      publicationConsentAt: null,
      publicationConsentBy: null,
      publicationConsentRole: null,
    });
  });

  it("an adult consents for themself by default", () => {
    expect(resolvePublicationConsent(adult, { granted: true }, "2026-03-01", now)).toEqual({
      publicationConsentAt: now,
      publicationConsentBy: "Ana Silva",
      publicationConsentRole: "SELF",
    });
  });

  it("a minor needs the guardian, whose name is the default", () => {
    expect(resolvePublicationConsent(minor, { granted: true }, "2026-03-01", now)).toMatchObject({
      publicationConsentBy: "Marta Silva",
      publicationConsentRole: "GUARDIAN",
    });
    expect(() => resolvePublicationConsent(minor, { granted: true, role: "SELF" }, "2026-03-01", now)).toThrow(
      /encarregado de educação/,
    );
  });

  it("typed name wins, and a guardian without a name must be typed", () => {
    expect(
      resolvePublicationConsent(adult, { granted: true, role: "GUARDIAN", by: "  Pai da Ana " }, "2026-03-01", now),
    ).toMatchObject({ publicationConsentBy: "Pai da Ana", publicationConsentRole: "GUARDIAN" });
    expect(() =>
      resolvePublicationConsent({ ...minor, guardianName: null }, { granted: true }, "2026-03-01", now),
    ).toThrow(/quem deu a autorização/);
  });

  it("rejects an unknown role and a name over 200 characters", () => {
    expect(() => resolvePublicationConsent(adult, { granted: true, role: "OTHER" }, "2026-03-01", now)).toThrow(
      /SELF/,
    );
    expect(() =>
      resolvePublicationConsent(adult, { granted: true, by: "x".repeat(201) }, "2026-03-01", now),
    ).toThrow(/200/);
  });
});

describe("scrubAuditMetadata", () => {
  const memberId = "m1";
  const names = ["Carla Anónima", "Duarte Pai"];

  it("drops name keys of the athlete's own row and of objects that point at the athlete", () => {
    expect(
      scrubAuditMetadata({ fullName: "Carla Anónima", fields: ["email"] }, { memberId, names, ownRow: true }),
    ).toEqual({ fields: ["email"] });
    expect(
      scrubAuditMetadata(
        {
          skipped: [
            { memberId, fullName: "Carla Anónima", reason: "x" },
            { memberId: "m2", fullName: "Rui", reason: "y" },
          ],
        },
        { memberId, names, ownRow: false },
      ),
    ).toEqual({ skipped: [{ memberId, reason: "x" }, { memberId: "m2", fullName: "Rui", reason: "y" }] });
  });

  it("replaces a name inside longer text, and special characters in names are literal", () => {
    expect(
      scrubAuditMetadata(
        { reason: "Desconto pedido pela CARLA ANÓNIMA e pelo Duarte Pai.", other: "C.rla" },
        { memberId, names: [...names, "C.rla"], ownRow: false },
      ),
    ).toEqual({ reason: `Desconto pedido pela ${ANONYMISED_TEXT} e pelo ${ANONYMISED_TEXT}.`, other: ANONYMISED_TEXT });
    expect(scrubAuditMetadata({ a: "Carla" }, { memberId, names: ["C.rla"], ownRow: false })).toEqual({ a: "Carla" });
  });

  it("replaces values equal to a name (any case), leaves other values and keys alone", () => {
    expect(
      scrubAuditMetadata(
        { memberName: "carla anónima ", guardian: "DUARTE PAI", count: 2, ok: true, none: null, other: "Carla" },
        { memberId, names, ownRow: false },
      ),
    ).toEqual({ memberName: `${ANONYMISED_TEXT} `, guardian: ANONYMISED_TEXT, count: 2, ok: true, none: null, other: "Carla" });
  });

  it("ignores empty names", () => {
    expect(scrubAuditMetadata({ a: "" }, { memberId, names: ["  "], ownRow: false })).toEqual({ a: "" });
  });
});

describe("export helpers", () => {
  it("parses the format (json by default)", () => {
    expect(parseExportFormat(undefined)).toBe("json");
    expect(parseExportFormat(" CSV ")).toBe("csv");
    expect(() => parseExportFormat("pdf")).toThrow(/json ou csv/);
  });

  it("writes a quoted CSV with BOM, one value per line, and neutralises formulas", () => {
    const csv = gdprExportCsv({
      atleta: { nome: 'Ana "Tá"', nota: "=HYPERLINK(1)", quando: new Date("2026-01-02T03:04:05Z"), vazio: null },
      pagamentos: [{ valor: 3000, extra: { a: 1 } }],
      versao: 1,
    });
    expect(csv.startsWith("﻿")).toBe(true);
    const lines = csv.slice(1).trimEnd().split("\r\n");
    expect(lines[0]).toBe('"secao";"registo";"campo";"valor"');
    expect(lines).toContain('"atleta";"";"nome";"Ana ""Tá"""');
    expect(lines).toContain(`"atleta";"";"nota";"'=HYPERLINK(1)"`);
    expect(lines).toContain('"atleta";"";"quando";"2026-01-02T03:04:05.000Z"');
    expect(lines).toContain('"atleta";"";"vazio";""');
    expect(lines).toContain('"pagamentos";"1";"extra";"{""a"":1}"');
    expect(lines).toContain('"versao";"";"valor";"1"');
  });

  it("anonymised placeholders carry no personal data", () => {
    expect(anonymisedName("abcdefgh12345")).toBe("Atleta anonimizado abcdefgh");
    expect(anonymisedEmail("abcdefgh12345")).toBe("anonimizado-abcdefgh@anon.vh.local");
  });
});
