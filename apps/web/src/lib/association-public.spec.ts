import { describe, expect, it } from "vitest";
import {
  associationCategoryPublicLabel,
  associationPostSection,
  groupAssociationPosts,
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
});