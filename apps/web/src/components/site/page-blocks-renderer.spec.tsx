// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PageBlock } from "@vh/shared";
import { PageBlocksRenderer } from "./page-blocks-renderer";

afterEach(cleanup);

vi.mock("@/lib/markdown", () => ({
  markdownToHtml: (text: string) => `<p>${text}</p>`,
}));

vi.mock("@/lib/utils", () => ({
  mediaUrl: (key?: string | null) => (key ? `/media-resolved/${key}` : null),
  isConfiguredMediaUrl: () => false,
  cn: (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" "),
}));

const blocks: PageBlock[] = [
  { id: "h1", type: "heading", level: 2, text: "Título principal" },
  { id: "h2", type: "heading", level: 3, text: "Subtítulo" },
  { id: "t1", type: "text", content: "Corpo do texto" },
  {
    id: "i1",
    type: "image",
    imageUrl: "pages/foto.jpg",
    alt: "Treino",
    caption: "Sala principal",
  },
  {
    id: "c1",
    type: "callout",
    title: "Junta-te",
    text: "Vem treinar connosco.",
    buttonText: "Inscrever",
    buttonHref: "/inscricao",
  },
];

describe("PageBlocksRenderer", () => {
  it("renders the four foundational block types", () => {
    render(<PageBlocksRenderer blocks={blocks} />);
    expect(screen.getByRole("heading", { level: 2, name: "Título principal" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "Subtítulo" })).toBeTruthy();
    expect(screen.getByText("Corpo do texto")).toBeTruthy();
    expect(screen.getByAltText("Treino")).toBeTruthy();
    expect(screen.getByText("Sala principal")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Inscrever" }).getAttribute("href")).toBe(
      "/inscricao",
    );
  });

  it("blocks unsafe callout destinations", () => {
    const { container } = render(
      <PageBlocksRenderer
        blocks={[
          {
            id: "c2",
            type: "callout",
            text: "Ligação perigosa",
            buttonText: "Abrir",
            buttonHref: "javascript:alert(1)",
          },
        ]}
      />,
    );
    expect(screen.queryByRole("link", { name: "Abrir" })).toBeNull();
    expect(container.textContent).toContain("Ligação perigosa");
  });

  it("renders split with image on the left or right and blocks unsafe buttons", () => {
    const { rerender, container } = render(
      <PageBlocksRenderer
        blocks={[
          {
            id: "s1",
            type: "split",
            imagePosition: "left",
            title: "Lado a lado",
            content: "Texto do split",
            imageUrl: "pages/a.jpg",
            alt: "Foto A",
            buttonText: "Inscrever",
            buttonHref: "/inscricao",
          },
        ]}
      />,
    );
    const view = within(container);
    expect(view.getByRole("heading", { name: "Lado a lado" })).toBeTruthy();
    expect(view.getByAltText("Foto A")).toBeTruthy();
    expect(view.getByRole("link", { name: "Inscrever" })).toBeTruthy();
    expect(container.querySelector("section")?.className).toContain("md:grid-cols-2");

    rerender(
      <PageBlocksRenderer
        blocks={[
          {
            id: "s2",
            type: "split",
            imagePosition: "right",
            content: "Só texto",
            imageUrl: "pages/b.jpg",
            alt: "Foto B",
            buttonText: "Abrir",
            buttonHref: "javascript:alert(1)",
          },
        ]}
      />,
    );
    expect(within(container).getByAltText("Foto B")).toBeTruthy();
    expect(within(container).queryByRole("link", { name: "Abrir" })).toBeNull();
  });

  it("renders gallery with 2 or 3 columns", () => {
    const { rerender, container } = render(
      <PageBlocksRenderer
        blocks={[
          {
            id: "g1",
            type: "gallery",
            columns: 2,
            items: [
              { id: "i1", imageUrl: "pages/1.jpg", alt: "Um", caption: "Legenda 1" },
              { id: "i2", imageUrl: "pages/2.jpg", alt: "Dois" },
            ],
          },
        ]}
      />,
    );
    expect(screen.getByAltText("Um")).toBeTruthy();
    expect(screen.getByText("Legenda 1")).toBeTruthy();
    expect(container.querySelector("section")?.className).toContain("sm:grid-cols-2");

    rerender(
      <PageBlocksRenderer
        blocks={[
          {
            id: "g2",
            type: "gallery",
            columns: 3,
            items: [{ id: "i3", imageUrl: "pages/3.jpg", alt: "Três" }],
          },
        ]}
      />,
    );
    expect(container.querySelector("section")?.className).toContain("sm:grid-cols-3");
  });

  it("renders faq accordion items", () => {
    render(
      <PageBlocksRenderer
        blocks={[
          {
            id: "f1",
            type: "faq",
            title: "Perguntas",
            items: [
              { id: "q1", question: "Quando começamos?", answer: "Amanhã." },
              { id: "q2", question: "Onde?", answer: "No ginásio." },
            ],
          },
        ]}
      />,
    );
    expect(screen.getByRole("heading", { name: "Perguntas" })).toBeTruthy();
    expect(screen.getByText("Quando começamos?")).toBeTruthy();
    expect(screen.getByText("Amanhã.")).toBeTruthy();
    expect(screen.getAllByRole("group").length + document.querySelectorAll("details").length).toBeGreaterThan(
      0,
    );
    expect(document.querySelectorAll("details")).toHaveLength(2);
  });

  it("renders stats cards", () => {
    render(
      <PageBlocksRenderer
        blocks={[
          {
            id: "n1",
            type: "stats",
            title: "Em números",
            items: [
              { id: "s1", value: "15+", caption: "Anos", note: "Desde 2010" },
              { id: "s2", value: "300", caption: "Atletas" },
            ],
          },
        ]}
      />,
    );
    expect(screen.getByRole("heading", { name: "Em números" })).toBeTruthy();
    expect(screen.getByText("15+")).toBeTruthy();
    expect(screen.getByText("Anos")).toBeTruthy();
    expect(screen.getByText("Desde 2010")).toBeTruthy();
    expect(screen.getByText("300")).toBeTruthy();
  });
});
