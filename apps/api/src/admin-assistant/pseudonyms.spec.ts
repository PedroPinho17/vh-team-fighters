import { describe, expect, it } from "vitest";
import { KnownNames, NamePseudonymizer, PERSON_NAME_FIELDS } from "./pseudonyms";

describe("NamePseudonymizer", () => {
  it("gives each distinct name a stable alias in order of first appearance", () => {
    const names = new NamePseudonymizer();
    expect(names.aliasFor("Ana Silva")).toBe("Atleta #1");
    expect(names.aliasFor("Bruno Costa")).toBe("Atleta #2");
    expect(names.aliasFor(" Ana Silva ")).toBe("Atleta #1");
    expect(names.realNames).toEqual(["Ana Silva", "Bruno Costa"]);
  });

  it("replaces person-name fields of person tools, at any depth, without mutating the input", () => {
    const names = new NamePseudonymizer();
    const payload = {
      count: 2,
      items: [
        { name: "Ana Silva", modalities: ["Muay Thai"], amountEuros: "30,00" },
        { name: "Bruno Costa", nested: { name: "Ana Silva" } },
        { name: "—" },
      ],
    };
    const out = names.pseudonymizeToolResult("listUnpaidMembers", payload);
    expect(out).toEqual({
      count: 2,
      items: [
        { name: "Atleta #1", modalities: ["Muay Thai"], amountEuros: "30,00" },
        { name: "Atleta #2", nested: { name: "Atleta #1" } },
        { name: "—" },
      ],
    });
    expect(payload.items[0].name).toBe("Ana Silva");
  });

  it("uses fullName for enrollments and leaves non-person tools untouched", () => {
    const names = new NamePseudonymizer();
    expect(
      names.pseudonymizeToolResult("listRecentEnrollments", { items: [{ fullName: "Carla Dias", name: "x" }] }),
    ).toEqual({ items: [{ fullName: "Atleta #1", name: "x" }] });

    const sponsors = { items: [{ name: "Ginásio Central" }] };
    expect(names.pseudonymizeToolResult("listSponsorsSummary", sponsors)).toBe(sponsors);
    expect(names.pseudonymizeToolResult("listModalitiesWithAthleteCounts", sponsors)).toBe(sponsors);
  });

  it("covers every tool that returns people", () => {
    expect(Object.keys(PERSON_NAME_FIELDS).sort()).toEqual(
      [
        "getMemberStatus",
        "listAthletesByPaymentStatus",
        "listAthletesByRegistrationStatus",
        "listOverdueMembers",
        "listRecentEnrollments",
        "listUnpaidMembers",
      ].sort(),
    );
  });

  it("echoes getMemberStatus.query as the model sent it, never the restored real name", () => {
    const names = new NamePseudonymizer();
    names.aliasFor("Ana Silva");
    const llmArgs = { name: "Atleta #1" };
    expect(names.restoreArgs(llmArgs)).toEqual({ name: "Ana Silva" });
    const out = names.pseudonymizeToolResult(
      "getMemberStatus",
      { query: "Ana Silva", matches: [{ name: "Ana Silva", status: "ACTIVE" }] },
      llmArgs,
    );
    expect(out).toEqual({ query: "Atleta #1", matches: [{ name: "Atleta #1", status: "ACTIVE" }] });
  });

  it("restores args only for known aliases and keeps other values", () => {
    const names = new NamePseudonymizer();
    names.aliasFor("Ana Silva");
    expect(names.restoreArgs({ name: " Atleta #1 ", limit: 5, other: "Atleta #9" })).toEqual({
      name: "Ana Silva",
      limit: 5,
      other: "Atleta #9",
    });
  });

  it("maps aliases in the answer back to real names (no #1 / #10 confusion)", () => {
    const names = new NamePseudonymizer();
    for (let i = 1; i <= 10; i++) names.aliasFor(`Pessoa ${i} $&`);
    expect(names.restoreText("Atleta #1 e Atleta #10 devem; Atleta #11 é desconhecido.")).toBe(
      "Pessoa 1 $& e Pessoa 10 $& devem; Atleta #11 é desconhecido.",
    );
  });
});

describe("SQL helpers", () => {
  it("restoreSql puts real names back with quotes doubled; unknown aliases stay", () => {
    const names = new NamePseudonymizer();
    names.aliasFor("Joana D'Arc");
    expect(names.restoreSql("WHERE nome = 'Atleta #1' OR nome = 'Atleta #12'")).toBe(
      "WHERE nome = 'Joana D''Arc' OR nome = 'Atleta #12'",
    );
  });

  it("KnownNames matches names in any case and spacing, longest first, even inside a word", () => {
    const known = new KnownNames(["Ana", "Ana Silva", "  Rui   Costa ", "Al", "", "ana silva", 7 as never]);
    expect(known.size).toBe(3);
    const names = new NamePseudonymizer();
    // Substrings count too: a name glued to other text is still a name.
    expect(names.pseudonymizeText("ANA SILVA e rui  costa, Anabela e Ana", known)).toBe(
      "Atleta #1 e Atleta #2, Atleta #3bela e Atleta #3",
    );
    expect(new KnownNames([]).replaceIn("Ana", () => "x")).toBe("Ana");
  });

  it("KnownNames ignores accents both ways and keeps the rest of the text intact", () => {
    const known = new KnownNames(["João Gonçalves", "Ines Araujo"]);
    const names = new NamePseudonymizer();
    expect(names.pseudonymizeText("joao goncalves; INÊS ARAÚJO; João Gonçalves!", known)).toBe(
      "Atleta #1; Atleta #2; Atleta #1!",
    );
    // The alias maps back to the stored spelling.
    expect(names.restoreText("Atleta #2")).toBe("Ines Araujo");
  });

  it("KnownNames replaces names glued by string_agg / concat output", () => {
    const known = new KnownNames(["Ana Silva", "Rui Costa", "Maria"]);
    const names = new NamePseudonymizer();
    const glued = names.pseudonymizeText("Ana SilvaRui Costa|xMariax|ana silva,rui costa", known);
    expect(glued).not.toMatch(/ana|rui|maria/i);
    expect(glued).toBe("Atleta #1Atleta #2|xAtleta #3x|Atleta #1,Atleta #2");
  });

  it("pseudonymizeValues walks nested values and keeps the rest", () => {
    const names = new NamePseudonymizer();
    const known = new KnownNames(["Ana Silva"]);
    expect(names.pseudonymizeValues({ a: ["Ana Silva (sub-12)", 3, null], b: { c: true } }, known)).toEqual({
      a: ["Atleta #1 (sub-12)", 3, null],
      b: { c: true },
    });
  });
});
