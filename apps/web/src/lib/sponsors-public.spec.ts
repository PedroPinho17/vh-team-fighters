import { describe, expect, it } from "vitest";
import type { PublicSponsor } from "./site-content";
import {
  groupSponsorsByTier,
  publicSponsorFields,
  sortSponsors,
  sponsorDossierMailto,
  sponsorLayoutMode,
} from "./sponsors-public";

const s = (id: string, tier: PublicSponsor["tier"], order = 0, name = id): PublicSponsor => ({
  id,
  name,
  logoUrl: `sponsors/${id}.png`,
  tier,
  order,
});

describe("sponsorLayoutMode", () => {
  it("uses tiers only when the active sponsors have more than one tier", () => {
    expect(sponsorLayoutMode([s("a", "OURO"), s("b", "PRATA")])).toBe("tiers");
    expect(sponsorLayoutMode([s("a", "BRONZE"), s("b", "BRONZE")])).toBe("flat");
    expect(sponsorLayoutMode([s("a", "OURO")])).toBe("flat");
    expect(sponsorLayoutMode([])).toBe("flat");
  });
});

describe("groupSponsorsByTier", () => {
  it("returns the non-empty tiers in Ouro, Prata, Bronze order, each sorted by order then name", () => {
    const groups = groupSponsorsByTier([
      s("b1", "BRONZE", 2),
      s("o2", "OURO", 1, "Zeta"),
      s("o1", "OURO", 1, "Alfa"),
      s("b0", "BRONZE", 0),
    ]);
    expect(groups.map((g) => g.tier)).toEqual(["OURO", "BRONZE"]);
    expect(groups[0].items.map((x) => x.id)).toEqual(["o1", "o2"]);
    expect(groups[1].items.map((x) => x.id)).toEqual(["b0", "b1"]);
  });

  it("sortSponsors does not change the input", () => {
    const input = [s("b", "OURO", 2), s("a", "OURO", 1)];
    expect(sortSponsors(input).map((x) => x.id)).toEqual(["a", "b"]);
    expect(input.map((x) => x.id)).toEqual(["b", "a"]);
  });
});

describe("publicSponsorFields", () => {
  it("never keeps amounts or internal notes", () => {
    const leaked = {
      ...s("a", "OURO"),
      websiteUrl: "https://a.pt",
      amountCents: 50000,
      counterpartNotes: "Logo na t-shirt",
      startsAt: "2026-01-01",
    } as PublicSponsor;
    const clean = publicSponsorFields(leaked);
    expect(clean).toEqual({
      id: "a",
      name: "a",
      logoUrl: "sponsors/a.png",
      websiteUrl: "https://a.pt",
      tier: "OURO",
      order: 0,
    });
    expect(JSON.stringify(clean)).not.toMatch(/amountCents|counterpartNotes|50000|t-shirt/);
  });
});

describe("sponsorDossierMailto", () => {
  it("builds a mailto with the subject, or null without an email", () => {
    expect(sponsorDossierMailto("geral@clube.pt", "Pedido de dossiê de patrocínio")).toBe(
      "mailto:geral@clube.pt?subject=Pedido%20de%20dossi%C3%AA%20de%20patroc%C3%ADnio",
    );
    expect(sponsorDossierMailto("  ", "x")).toBeNull();
    expect(sponsorDossierMailto(null, "x")).toBeNull();
  });
});
