import { describe, expect, it } from "vitest";
import type { Person } from "./types";
import { countFeatured, emptyForm, personFormFrom, roleLabel } from "./utils";

const person = (over: Partial<Person>): Person => ({
  id: "p1",
  role: "FIGHTER",
  name: "Ana",
  bio: "Bio",
  titles: [],
  published: true,
  publicationConsent: false,
  featuredOnHome: false,
  ...over,
});

describe("people form helpers", () => {
  it("starts an unpublished fighter with the next order", () => {
    expect(emptyForm(3)).toMatchObject({ role: "FIGHTER", sortOrder: "3", published: false, modalityIds: [] });
  });

  it("names each role in pt-PT", () => {
    expect(roleLabel("COACH")).toBe("Treinador");
    expect(roleLabel("FIGHTER")).toBe("Lutador");
  });

  it("fills the form from a person, with numbers as text", () => {
    const form = personFormFrom(
      person({
        weightKg: 70.5,
        yearsExperience: 12,
        foundedYear: 2001,
        publicationConsent: true,
        publicationConsentAt: "2026-01-02",
        modalityIds: ["k", "m"],
        primaryModalityId: "m",
      }),
    );
    expect(form).toMatchObject({
      weightKg: "70.5",
      yearsExperience: "12",
      foundedYear: "2001",
      championsSinceYear: "",
      consentRecordedAt: "2026-01-02",
      modalityIds: ["k", "m"],
      primaryModalityId: "m",
    });
  });

  it("takes the modalities from the list or the old single field", () => {
    expect(personFormFrom(person({ modalities: [{ id: "x", name: "X", slug: "x" }] })).modalityIds).toEqual(["x"]);
    expect(personFormFrom(person({ modalityId: "old" })).modalityIds).toEqual(["old"]);
    expect(personFormFrom(person({})).modalityIds).toEqual([]);
  });

  it("forgets the consent date when there is no consent", () => {
    expect(personFormFrom(person({ publicationConsentAt: "2026-01-02" })).consentRecordedAt).toBeNull();
  });
});

describe("countFeatured", () => {
  it("counts the people of one role shown on the home page", () => {
    const people = [
      person({ id: "a", featuredOnHome: true }),
      person({ id: "b", featuredOnHome: false }),
      person({ id: "c", role: "COACH", featuredOnHome: true }),
    ];
    expect(countFeatured(people, "FIGHTER")).toBe(1);
    expect(countFeatured(people, "COACH")).toBe(1);
  });
});
