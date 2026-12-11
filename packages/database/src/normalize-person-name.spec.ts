import { describe, expect, it } from "vitest";
import {
  normalizePersonNameForMatch,
  pickUniqueNormalizedMatch,
} from "./normalize-person-name";

describe("normalizePersonNameForMatch / pickUniqueNormalizedMatch", () => {
  it("ignores accents, case and extra spaces", () => {
    expect(normalizePersonNameForMatch("  Vítor   Hugo ")).toBe("vitor hugo");
    expect(normalizePersonNameForMatch("VITOR HUGO")).toBe("vitor hugo");
  });

  it("returns the single matching coach", () => {
    const coaches = [
      { id: "c1", name: "Ana Costa" },
      { id: "c2", name: "Vítor Hugo" },
    ];
    expect(pickUniqueNormalizedMatch("Vitor Hugo", coaches)?.id).toBe("c2");
  });

  it("returns null on accent-equivalent homonyms (two matches)", () => {
    const coaches = [
      { id: "a", name: "José Silva" },
      { id: "b", name: "Jose Silva" },
    ];
    expect(pickUniqueNormalizedMatch("José Silva", coaches)).toBeNull();
  });

  it("returns null when there is no match or the name is empty", () => {
    const coaches = [{ id: "c1", name: "Ana" }];
    expect(pickUniqueNormalizedMatch("Rui", coaches)).toBeNull();
    expect(pickUniqueNormalizedMatch("  ", coaches)).toBeNull();
    expect(pickUniqueNormalizedMatch(null, coaches)).toBeNull();
  });
});
