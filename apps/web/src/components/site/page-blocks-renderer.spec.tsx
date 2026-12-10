// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PageBlock } from "@vh/shared";
import { PageBlocksRenderer } from "./page-blocks-renderer";

vi.mock("@/lib/markdown", () => ({
  markdownToHtml: (text: string) => `<p>${text}</p>`,
}));

vi.mock("@/lib/utils", () => ({
  mediaUrl: (key?: string | null) => (key ? `/media-resolved/${key}` : null),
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
  {
    id: "c2",
    type: "callout",
    text: "Ligação perigosa",
    buttonText: "Abrir",
    buttonHref: "javascript:alert(1)",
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
});
