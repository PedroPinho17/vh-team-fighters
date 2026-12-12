/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AssistantSources } from "./assistant-sources";

afterEach(() => cleanup());

const props = { title: "Fontes", pageShort: "p.", opensNewWindow: "(abre numa nova janela)" };

describe("AssistantSources", () => {
  it("renders nothing without sources", () => {
    const { container } = render(<AssistantSources sources={[]} {...props} />);
    expect(container.innerHTML).toBe("");
  });

  it("links each cited page in a new window", () => {
    render(
      <AssistantSources
        sources={[{ documentId: "d1", title: "Regulamento", page: 4, url: "/api/public/assistant-documents/d1/file#page=4" }]}
        {...props}
      />,
    );
    expect(screen.getByText("Fontes")).toBeTruthy();
    const link = screen.getByRole("link", { name: /Regulamento, p\. 4/ }) as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/api/public/assistant-documents/d1/file#page=4");
    expect(link.target).toBe("_blank");
    expect(link.rel).toContain("noopener");
    expect(link.textContent).toContain("(abre numa nova janela)");
  });
});
