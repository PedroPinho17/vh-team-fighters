import { describe, expect, it } from "vitest";
import { assertNoFunctions, formatMoreLabel } from "./serializable-props";

describe("assertNoFunctions", () => {
  it("accepts plain serializable props", () => {
    expect(
      assertNoFunctions({
        locale: "pt",
        copy: { title: "Lutadores", of: "{n} de {m}" },
        moreLabelTemplate: "+{n}",
        items: [{ id: "1", name: "Ana" }],
      }),
    ).toBe(true);
  });

  it("rejects function props (RSC Server → Client hazard)", () => {
    expect(() =>
      assertNoFunctions({
        moreLabel: (n: number) => `+${n}`,
      }),
    ).toThrow(/moreLabel/);
    expect(() =>
      assertNoFunctions({
        albumCopy: { openAlbum: "Abrir" },
        formatDate: (v: string) => v,
      }),
    ).toThrow(/formatDate/);
  });
});

describe("formatMoreLabel", () => {
  it("fills {n} in the template", () => {
    expect(formatMoreLabel("+{n}", 5)).toBe("+5");
    expect(formatMoreLabel("mais {n}", 2)).toBe("mais 2");
  });
});

describe("PersonRoster / GalleryAlbums client props", () => {
  it("PersonRoster copy uses a string template, not a function", () => {
    const rosterCopy = {
      modalitiesLabel: "Modalidades",
      moreLabelTemplate: "+{n}",
      readMore: "Ver mais",
      readLess: "Ver menos",
      roleBadge: "Coach",
    };
    expect(assertNoFunctions(rosterCopy)).toBe(true);
  });

  it("GalleryAlbums props use locale instead of formatDate", () => {
    const galleryProps = {
      items: [] as Array<{ id: string; imageKey: string }>,
      labels: {
        empty: "",
        photoAlt: "",
        enlarged: "",
        close: "",
        previous: "",
        next: "",
        position: "",
      },
      albumCopy: {
        photoCount: "{count} fotos",
        photoCountOne: "1 foto",
        albumsLabel: "Álbuns",
        allAlbums: "Todos",
        openAlbum: "Abrir",
      },
      clubName: "VH Team Fighters",
      locale: "pt" as const,
    };
    expect(assertNoFunctions(galleryProps)).toBe(true);
  });

  it("FightersRoster copy has no function fields", () => {
    const fightersCopy = {
      modalitiesLabel: "Modalidades",
      modalitiesHeading: "Modalidades",
      titlesHeading: "Títulos",
      alsoTrains: "Também treina",
      viewProfile: "Ver perfil completo",
      competeTitle: "Queres competir?",
      competeBody: "Começa nos treinos.",
      competeCta: "Marcar aula grátis",
      closeProfile: "Fechar perfil",
      previous: "Anterior",
      next: "Seguinte",
      of: "{n} de {m}",
    };
    expect(assertNoFunctions(fightersCopy)).toBe(true);
  });
});
