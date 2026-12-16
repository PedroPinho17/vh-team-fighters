/** @vitest-environment jsdom */

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { t } from "@/lib/i18n";
import type { PublicSponsor } from "@/lib/site-content";

const state = vi.hoisted(() => ({
  sponsorsOn: true,
  sponsors: [] as unknown[],
  bodyMarkdown: "" as string,
  contact: { phone: "917 673 853", email: "geral@clube.pt" } as Record<string, string> | null,
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/lib/modules", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/modules")>();
  return {
    ...actual,
    getPublicModules: async () => ({ ...actual.PUBLIC_MODULE_DEFAULTS, sponsors: state.sponsorsOn }),
  };
});
vi.mock("@/lib/locale-server", () => ({ getRequestLocale: async () => "pt" }));
vi.mock("@/lib/api", () => ({
  publicGet: async (path: string) => {
    if (path === "/api/public/sponsors") return state.sponsors;
    if (path === "/api/public/contact") return state.contact;
    throw new Error(`unexpected ${path}`);
  },
}));
vi.mock("@/lib/site-content", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/site-content")>();
  return {
    ...actual,
    getSiteContent: async () => ({
      settings: { associationWhatsapp: null },
      pages: {
        patrocinadores: {
          title: "Patrocinadores",
          intro: "Obrigado a quem acredita nos nossos atletas.",
          bodyMarkdown: state.bodyMarkdown,
        },
      },
    }),
  };
});
vi.mock("@/components/ui/media-image", () => ({
  MediaImage: ({ src, alt, className }: { src: string; alt: string; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element -- test stub for next/image
    <img src={src} alt={alt} className={className} />
  ),
}));

import PatrocinadoresPage from "./page";

const sp = (id: string, tier: PublicSponsor["tier"], extra: Partial<PublicSponsor> = {}) => ({
  id,
  name: `Empresa ${id}`,
  logoUrl: `sponsors/${id}.png`,
  tier,
  order: 0,
  ...extra,
});

async function renderPage() {
  render(await PatrocinadoresPage());
}

beforeEach(() => {
  state.sponsorsOn = true;
  state.sponsors = [];
  state.bodyMarkdown = "";
  state.contact = { phone: "917 673 853", email: "geral@clube.pt" };
});
afterEach(cleanup);

describe("/patrocinadores", () => {
  it("is a 404 with the module off", async () => {
    state.sponsorsOn = false;
    await expect(PatrocinadoresPage()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("with no active sponsors shows the empty message and still the «become a sponsor» block", async () => {
    await renderPage();
    expect(screen.getByText(t("pt").sponsors.empty)).toBeTruthy();
    expect(screen.queryByTestId("sponsors-page")).toBeNull();
    expect(screen.getByTestId("become-sponsor").id).toBe("ser-patrocinador");
  });

  it("with tiers: Ouro cards (170px, name, «Visitar site»), Prata 3 columns (110px), Bronze 5 columns (72px)", async () => {
    state.sponsors = [
      sp("o1", "OURO", { websiteUrl: "https://o1.pt" }),
      sp("o2", "OURO"),
      sp("p1", "PRATA"),
      sp("b1", "BRONZE"),
      sp("b2", "BRONZE"),
    ];
    await renderPage();
    expect(screen.getByTestId("sponsors-page").getAttribute("data-mode")).toBe("tiers");
    expect(screen.getByText("Parceiros principais")).toBeTruthy();

    const gold = screen.getByTestId("sponsors-gold");
    expect(gold.className).toContain("md:grid-cols-2");
    expect(within(gold).getAllByTestId("sponsor-plate").map((p) => p.getAttribute("data-height"))).toEqual([
      "170",
      "170",
    ]);
    expect(within(gold).getByText("Empresa o1")).toBeTruthy();
    const visit = within(gold).getAllByRole("link", { name: /Visitar site/ });
    expect(visit).toHaveLength(1);
    expect(visit[0].getAttribute("href")).toBe("https://o1.pt");

    const silver = screen.getByTestId("sponsors-silver");
    expect(silver.className).toContain("grid-cols-2");
    expect(silver.className).toContain("lg:grid-cols-3");
    expect(within(silver).getByTestId("sponsor-plate").getAttribute("data-height")).toBe("110");

    const bronze = screen.getByTestId("sponsors-bronze");
    expect(bronze.className).toContain("grid-cols-2");
    expect(bronze.className).toContain("lg:grid-cols-5");
    expect(within(bronze).getAllByTestId("sponsor-plate").map((p) => p.getAttribute("data-height"))).toEqual([
      "72",
      "72",
    ]);
  });

  it("all in one tier: one grid of 110px plates in 3 columns, no tier sections", async () => {
    state.sponsors = [sp("a", "PRATA"), sp("b", "PRATA"), sp("c", "PRATA")];
    await renderPage();
    expect(screen.getByTestId("sponsors-page").getAttribute("data-mode")).toBe("flat");
    expect(screen.getByRole("heading", { name: "Os nossos patrocinadores" })).toBeTruthy();
    const grid = screen.getByTestId("sponsors-flat");
    expect(grid.className).toContain("lg:grid-cols-3");
    expect(within(grid).getAllByTestId("sponsor-plate").every((p) => p.getAttribute("data-height") === "110")).toBe(
      true,
    );
    expect(screen.queryByTestId("sponsors-gold")).toBeNull();
    expect(screen.queryByText("Prata")).toBeNull();
  });

  it("never shows amounts or internal notes, even if the API sent them", async () => {
    state.sponsors = [
      sp("a", "OURO", { amountCents: 123456, counterpartNotes: "Nota interna secreta" } as Partial<PublicSponsor>),
      sp("b", "PRATA"),
    ];
    await renderPage();
    const html = document.body.innerHTML;
    expect(html).not.toContain("123456");
    expect(html).not.toContain("1234,56");
    expect(html).not.toContain("Nota interna secreta");
  });

  it("«become a sponsor»: benefits from the page body, WhatsApp and dossier buttons", async () => {
    state.sponsors = [sp("a", "OURO")];
    state.bodyMarkdown = "1. **Equipamento**: o teu logótipo nos equipamentos.\n2. **Site e redes**: destaque.";
    await renderPage();
    const block = screen.getByTestId("become-sponsor");
    expect(within(block).getByText("Torna-te patrocinador")).toBeTruthy();
    expect(within(block).getByText(/Temos opções para todos os orçamentos/)).toBeTruthy();
    expect(within(block).getByTestId("become-sponsor-benefits").textContent).toContain("Equipamento");
    expect(within(block).getByTestId("become-sponsor-talk").getAttribute("href")).toMatch(
      /^https:\/\/wa\.me\/917673853\?text=/,
    );
    expect(within(block).getByTestId("become-sponsor-dossier").getAttribute("href")).toBe(
      "mailto:geral@clube.pt?subject=Pedido%20de%20dossi%C3%AA%20de%20patroc%C3%ADnio",
    );
  });

  it("«become a sponsor» with an empty page body: only the title and the buttons", async () => {
    state.sponsors = [sp("a", "OURO")];
    state.contact = null;
    await renderPage();
    const block = screen.getByTestId("become-sponsor");
    expect(within(block).getByRole("heading", { name: "Apoia atletas da tua terra" })).toBeTruthy();
    expect(within(block).queryByTestId("become-sponsor-benefits")).toBeNull();
    expect(within(block).queryByText("Torna-te patrocinador")).toBeNull();
    expect(within(block).queryByText(/Temos opções/)).toBeNull();
    // No WhatsApp number: the contact page. No email: no dossier button.
    expect(within(block).getByTestId("become-sponsor-talk").getAttribute("href")).toBe("/contactos");
    expect(within(block).queryByTestId("become-sponsor-dossier")).toBeNull();
  });
});
