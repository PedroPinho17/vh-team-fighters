import { describe, expect, it } from "vitest";
import { plural, pluralWord } from "@vh/shared";

describe("plural (pt-PT)", () => {
  it("singular only for exactly one", () => {
    expect(plural(1, "email", "emails")).toBe("1 email");
    expect(plural(0, "email", "emails")).toBe("0 emails");
    expect(plural(2, "atleta", "atletas")).toBe("2 atletas");
    expect(plural(-1, "dia", "dias")).toBe("-1 dia");
  });

  it("treats non-finite numbers as zero", () => {
    expect(plural(Number.NaN, "email", "emails")).toBe("0 emails");
  });

  it("pluralWord returns only the word", () => {
    expect(pluralWord(1, "atleta", "atletas")).toBe("atleta");
    expect(pluralWord(3, "atleta", "atletas")).toBe("atletas");
  });
});
