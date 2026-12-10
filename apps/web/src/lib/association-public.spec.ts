import { describe, expect, it } from "vitest";
import {
  associationCategoryPublicLabel,
  associationPostSection,
  groupAssociationPosts,
  splitAssociationPostsByDate,
} from "./association-public";

describe("association-public", () => {
  it("maps legacy enums and free-text categories to sections", () => {
    expect(associationPostSection("NOITE_TEMATICA")).toBe("nights");
    expect(associationPostSection("Noite temática")).toBe("nights");
    expect(associationPostSection("Novidade")).toBe("news");
    expect(associationPostSection(null)).toBe("other");
  });

  it("hides empty category badges on the public site", () => {
    const copy = {
      categories: {
        NOITE_TEMATICA: "Noite temática",
        EMENTA: "Ementa",
        ATIVIDADE: "Atividade",
        NOVIDADE: "Novidade",
      },
    };
    expect(associationCategoryPublicLabel("  ", copy)).toBeNull();
    expect(associationCategoryPublicLabel("NOITE_TEMATICA", copy)).toBe("Noite temática");
    expect(associationCategoryPublicLabel("Evento especial", copy)).toBe("Evento especial");
  });

  it("groups posts by section", () => {
    const grouped = groupAssociationPosts([
      { id: "1", title: "A", category: "EMENTA" } as never,
      { id: "2", title: "B", category: "Atividade" } as never,
    ]);
    expect(grouped.menus).toHaveLength(1);
    expect(grouped.activities).toHaveLength(1);
  });

  it("splits posts into upcoming and past by eventDate", () => {
    const { upcoming, past } = splitAssociationPostsByDate(
      [
        { id: "1", title: "Past", eventDate: "2026-01-01" } as never,
        { id: "2", title: "Soon", eventDate: "2026-12-20" } as never,
        { id: "3", title: "Today", eventDate: "2026-03-10" } as never,
        { id: "4", title: "No date" } as never,
      ],
      "2026-03-10",
    );
    expect(upcoming.map((p) => p.id)).toEqual(["3", "2"]);
    expect(past.map((p) => p.id)).toEqual(["1", "4"]);
  });
});