import { describe, expect, it } from "vitest";
import { PersonRole } from "@vh/database";
import {
  founderDisplayName,
  isCoachPerson,
  toPublicFounder,
} from "./history-founder";

describe("history-founder helpers", () => {
  const coach = {
    id: "c1",
    name: "Vítor Hugo",
    photoKey: "people/vh.jpg",
    role: PersonRole.COACH,
    published: true,
    publicationConsent: true,
  };

  it("toPublicFounder requires published COACH with consent", () => {
    expect(toPublicFounder(coach)).toEqual({
      id: "c1",
      name: "Vítor Hugo",
      photoKey: "people/vh.jpg",
    });
    expect(toPublicFounder({ ...coach, published: false })).toBeNull();
    expect(toPublicFounder({ ...coach, publicationConsent: false })).toBeNull();
    expect(toPublicFounder({ ...coach, role: PersonRole.FIGHTER })).toBeNull();
    expect(toPublicFounder(null)).toBeNull();
  });

  it("founderDisplayName prefers resolved founder over legacy text", () => {
    expect(founderDisplayName({ id: "c1", name: "VH", photoKey: null }, "Legado")).toBe("VH");
    expect(founderDisplayName(null, "Legado")).toBe("Legado");
    expect(founderDisplayName(null, "  ")).toBeNull();
  });

  it("isCoachPerson is true only for COACH", () => {
    expect(isCoachPerson(coach)).toBe(true);
    expect(isCoachPerson({ role: PersonRole.FIGHTER })).toBe(false);
  });
});
