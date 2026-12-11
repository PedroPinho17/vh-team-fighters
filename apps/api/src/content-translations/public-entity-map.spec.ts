import { describe, expect, it } from "vitest";
import { collectContentSlots } from "./public-entity-map";

const refs = (path: string, payload: unknown) =>
  collectContentSlots(path, payload).slots.map((s) => `${s.entityType}:${s.entityId}:${s.field}`);

describe("collectContentSlots", () => {
  it("maps the home row to site_home and skips empty or non-text fields", () => {
    expect(
      refs("/api/public/home", {
        id: "h1",
        heroTitle: "Título",
        heroSubtitle: "",
        ctaPrimaryHref: "/inscricao",
        clubIntro: null,
        ctaSecondaryLabel: "Ver mais",
      }),
    ).toEqual(["site_home:h1:heroTitle", "site_home:h1:ctaSecondaryLabel"]);
  });

  it("splits the site-content bundle into settings, pages, modalities and faq", () => {
    const refsList = refs("/api/public/site-content", {
      settings: { id: "s1", clubName: "VH Team Fighters", footerSlogan: "Lutamos juntos" },
      pages: {
        sobre: { id: "pg1", key: "sobre", title: "Sobre" },
        historia: { id: "pg2", key: "historia", title: "História" },
      },
      modalities: [{ id: "m1", slug: "boxe", name: "Boxe", description: "Aulas" }],
      faq: [{ id: "f1", question: "Quanto custa?", answer: "10€", category: "Preços" }],
    });
    expect(refsList).toEqual([
      "site_settings:s1:footerSlogan",
      "page_content:pg1:title",
      "history_page:historia:title",
      "modality:m1:name",
      "modality:m1:description",
      "faq_item:f1:question",
      "faq_item:f1:answer",
      "faq_item:f1:category",
    ]);
  });

  it("never exposes names of people or the club as slots", () => {
    const all = refs("/api/public/people", [{ id: "a", name: "Ana", bio: "Lutadora", photoKey: "x" }]);
    expect(all).toEqual(["person:a:bio"]);
    expect(refs("/api/public/site-content", { settings: { id: "s", clubName: "VH" } })).toEqual([]);
  });

  it("collects person career milestones and credentials nested under people", () => {
    expect(
      refs("/api/public/people", [
        {
          id: "a",
          bio: "Bio",
          rank: "Mestre",
          milestones: [{ id: "m1", title: "Início", detail: "Detalhe" }],
          credentials: [{ id: "c1", title: "CINT" }],
        },
      ]),
    ).toEqual([
      "person:a:bio",
      "person:a:rank",
      "person_milestone:m1:title",
      "person_milestone:m1:detail",
      "person_credential:c1:title",
    ]);
  });

  it("joins a list field into one text and writes it back as a list", () => {
    const person = { id: "a", titles: ["Campeã", "Faixa preta"] };
    const { slots } = collectContentSlots("/api/public/people", [person]);
    expect(slots).toHaveLength(1);
    expect(slots[0].pt).toBe("Campeã\nFaixa preta");
    slots[0].write("Champion\nBlack belt");
    expect(person.titles).toEqual(["Champion", "Black belt"]);
  });

  it("handles history, associacao posts, plans, gallery, events and a single post", () => {
    expect(
      refs("/api/public/history", {
        page: { id: "pg", key: "historia", title: "História" },
        foundedYear: 2010,
        milestones: [{ id: "ms1", year: 2011, title: "Início", body: "Texto" }],
      }),
    ).toEqual(["history_page:historia:title", "history_milestone:ms1:title", "history_milestone:ms1:body"]);
    expect(
      refs("/api/public/associacao", {
        association: { hours: "Seg-Sex" },
        posts: [{ id: "ap1", title: "Jantar", eventTimeLabel: "20h" }],
      }),
    ).toEqual(["association_post:ap1:title", "association_post:ap1:eventTimeLabel"]);
    expect(refs("/api/public/plans", [{ id: "pl", name: "Mensal", amountCents: 3000 }])).toEqual([
      "plan:pl:name",
    ]);
    expect(
      refs("/api/public/gallery", [
        { id: "g", alt: "Treino", album: { id: "al1", slug: "treinos", name: "Treinos" } },
        { id: "g2", alt: "", album: null },
      ]),
    ).toEqual(["gallery_item:g:alt", "gallery_album:al1:name"]);
    expect(refs("/api/public/events/e1", { id: "e1", title: "Torneio", opponent: "Rival" })).toEqual([
      "event:e1:title",
    ]);
    expect(refs("/api/public/posts/treino", { id: "p", slug: "treino", title: "Treino" })).toEqual([
      "post:p:title",
    ]);
  });

  it("collects menu labels of nested items and leaves keys and links alone", () => {
    const tree = [
      {
        id: "nav_club",
        key: "club",
        label: "O Clube",
        href: null,
        children: [{ id: "nav_history", key: "history", label: "História", href: "/historia", children: [] }],
      },
      { id: "nav_home", key: "home", label: "Início", href: "/", children: [] },
    ];
    expect(refs("/api/public/nav?lang=en", tree)).toEqual([
      "nav_item:nav_club:label",
      "nav_item:nav_history:label",
      "nav_item:nav_home:label",
    ]);
  });

  it("ignores unmapped routes and payloads without ids", () => {
    expect(refs("/api/public/contact", { id: "c", address: "Rua" })).toEqual([]);
    expect(refs("/api/public/sponsors", [{ id: "s", name: "X" }])).toEqual([]);
    expect(refs("/api/public/schedule", [{ id: "s", modality: "Boxe" }])).toEqual([]);
    expect(refs("/api/public/posts", [{ title: "sem id" }])).toEqual([]);
    expect(refs("/api/public/posts", null)).toEqual([]);
  });

  it("marks handled keys as covered, including empty ones", () => {
    const home = { id: "h", heroTitle: "A", heroSubtitle: "" };
    const { covered } = collectContentSlots("/api/public/home", home);
    expect(covered.get(home)).toEqual(new Set(["heroTitle", "heroSubtitle"]));
  });

  it("collects custom page block texts and writes translations back into blocks", () => {
    const page = {
      id: "cp1",
      slug: "equipa",
      title: "Equipa",
      intro: "Bem-vindos",
      blocks: [
        {
          id: "aaaaaaaa-1111-2222-3333-444444444444",
          type: "split",
          imagePosition: "left",
          content: "Texto lado a lado",
          imageUrl: "/media/pages/a.jpg",
          alt: "Foto do ginásio",
          buttonText: "Inscrever",
          buttonHref: "/inscricao",
        },
        {
          id: "bbbbbbbb-1111-2222-3333-444444444444",
          type: "faq",
          items: [{ id: "cccccccc-1111-2222-3333-444444444444", question: "Quando?", answer: "Já" }],
        },
        {
          id: "dddddddd-1111-2222-3333-444444444444",
          type: "stats",
          items: [{ id: "eeeeeeee-1111-2222-3333-444444444444", value: "15+", caption: "Anos" }],
        },
      ],
    };
    const { slots, covered } = collectContentSlots("/api/public/custom-pages/equipa", page);
    const fields = slots.map((slot) => slot.field);
    expect(fields).toEqual(
      expect.arrayContaining([
        "title",
        "intro",
        expect.stringMatching(/^b:[a-zA-Z0-9_-]+:content$/),
        expect.stringMatching(/^b:[a-zA-Z0-9_-]+:alt$/),
        expect.stringMatching(/^b:[a-zA-Z0-9_-]+:buttonText$/),
        expect.stringMatching(/^b:[a-zA-Z0-9_-]+:[a-zA-Z0-9_-]+:question$/),
        expect.stringMatching(/^b:[a-zA-Z0-9_-]+:[a-zA-Z0-9_-]+:answer$/),
        expect.stringMatching(/^b:[a-zA-Z0-9_-]+:[a-zA-Z0-9_-]+:caption$/),
      ]),
    );
    expect(fields.some((field) => field.endsWith(":value"))).toBe(false);
    expect(covered.get(page)?.has("blocks")).toBe(true);

    const contentSlot = slots.find((slot) => slot.field.endsWith(":content"));
    contentSlot?.write("Side by side");
    expect((page.blocks[0] as { content: string }).content).toBe("Side by side");
  });
});
