/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EmailPreviewPane } from "./email-preview";

afterEach(() => cleanup());

const PREVIEW = {
  subject: "Repor palavra-passe — VH Team Fighters",
  preheader: "Pedido para repor",
  html: "<!DOCTYPE html><p>Olá</p>",
  text: "Olá\n\n--\nVH Team Fighters",
  errors: [],
};

describe("EmailPreviewPane", () => {
  it("switches between Computador and Telemóvel", () => {
    render(<EmailPreviewPane preview={PREVIEW} loading={false} error="" />);
    const frame = screen.getByTitle("Pré-visualização do email") as HTMLIFrameElement;
    expect(frame.getAttribute("sandbox")).toBe("");
    expect(frame.style.width).toBe("680px");
    const mobile = screen.getByRole("button", { name: "Telemóvel" });
    fireEvent.click(mobile);
    expect(mobile.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Computador" }).getAttribute("aria-pressed")).toBe("false");
    expect(frame.style.width).toBe("375px");
    expect(screen.getByTestId("preview-subject").textContent).toBe(PREVIEW.subject);
  });

  it("shows the plain-text version on demand", () => {
    render(<EmailPreviewPane preview={PREVIEW} loading={false} error="" />);
    fireEvent.click(screen.getByRole("button", { name: "Ver versão em texto simples" }));
    expect(screen.getByText(/VH Team Fighters/, { selector: "pre" })).toBeTruthy();
  });

  it("loading and error states", () => {
    const { rerender } = render(<EmailPreviewPane preview={null} loading error="" />);
    expect(screen.getByRole("status", { name: "A preparar a pré-visualização" })).toBeTruthy();
    rerender(<EmailPreviewPane preview={null} loading={false} error="Sem ligação." />);
    expect(screen.getByRole("alert").textContent).toBe("Sem ligação.");
  });
});
