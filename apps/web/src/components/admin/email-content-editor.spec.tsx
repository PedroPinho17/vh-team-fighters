/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withIds } from "@/lib/emails";
import { EmailContentEditor, wrapSelection, type EmailEditorContent } from "./email-content-editor";

vi.mock("@/lib/admin-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin-api")>()),
  uploadImage: vi.fn(async () => ({ key: "uploads/cartaz.png", publicUrl: "x" })),
}));

beforeEach(() => {
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:local-${++n}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => cleanup());

const VARS = [
  { key: "nome", label: "Nome", link: false },
  { key: "link", label: "Ligação para repor", link: true },
  { key: "clube", label: "Clube", link: false },
];

let latest: EmailEditorContent;

function Harness({ initial }: { initial: EmailEditorContent }) {
  const [content, setContent] = useState(initial);
  latest = content;
  return <EmailContentEditor content={content} onChange={setContent} variables={VARS} required={["link"]} />;
}

function setup() {
  const initial: EmailEditorContent = {
    subject: "Olá",
    preheader: "",
    signature: "Cumprimentos,\nVH Team Fighters",
    blocks: withIds([
      { type: "heading", text: "Primeiro" },
      { type: "paragraph", text: "Segundo" },
    ]),
  };
  render(<Harness initial={initial} />);
}

const cards = () => screen.getAllByRole("listitem").filter((li) => li.hasAttribute("data-block-id"));

describe("EmailContentEditor", () => {
  it("adds blocks of every type from «Adicionar bloco»", () => {
    setup();
    const group = screen.getByRole("group", { name: "Adicionar bloco" });
    for (const label of ["Título", "Parágrafo", "Imagem", "Botão", "Separador", "Caixa de destaque"]) {
      fireEvent.click(within(group).getByRole("button", { name: label }));
    }
    expect(latest.blocks.map((b) => b.type)).toEqual([
      "heading",
      "paragraph",
      "heading",
      "paragraph",
      "image",
      "button",
      "divider",
      "callout",
    ]);
    // a new button opens the email's link variable by default
    expect(latest.blocks[5]).toMatchObject({ type: "button", href: "{link}" });
  });

  it("reorders with the keyboard buttons, duplicates and removes", () => {
    setup();
    expect(screen.getByRole("button", { name: "Subir o bloco 1" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Descer o bloco 1" }));
    expect(latest.blocks.map((b) => (b as { text: string }).text)).toEqual(["Segundo", "Primeiro"]);
    fireEvent.click(screen.getByRole("button", { name: "Duplicar o bloco 2" }));
    expect(latest.blocks.map((b) => (b as { text: string }).text)).toEqual(["Segundo", "Primeiro", "Primeiro"]);
    fireEvent.click(screen.getByRole("button", { name: "Remover o bloco 1" }));
    expect(latest.blocks.map((b) => (b as { text: string }).text)).toEqual(["Primeiro", "Primeiro"]);
    expect(cards()).toHaveLength(2);
  });

  it("reorders by drag and drop", () => {
    setup();
    const [first, second] = cards();
    const handle = first.querySelector("[draggable]")!;
    fireEvent.dragStart(handle, { dataTransfer: { effectAllowed: "" } });
    fireEvent.dragOver(second);
    fireEvent.drop(second);
    expect(latest.blocks.map((b) => (b as { text: string }).text)).toEqual(["Segundo", "Primeiro"]);
  });

  it("variable chips insert at the caret of the last field used, only this email's variables", () => {
    setup();
    const chips = screen.getByRole("heading", { name: "Variáveis deste email" }).parentElement!;
    expect(within(chips).getAllByRole("button").map((b) => b.textContent)).toEqual(["{nome}", "{link}*", "{clube}"]);
    expect(chips.textContent).toContain("Obrigatórias: {link}.");

    const text = screen.getByLabelText("Texto") as HTMLTextAreaElement;
    fireEvent.focus(text);
    text.setSelectionRange(0, 0);
    fireEvent.click(screen.getByRole("button", { name: "Inserir {nome}: Nome" }));
    expect((latest.blocks[1] as { text: string }).text).toBe("{nome}Segundo");

    const subject = screen.getByLabelText(/Assunto/) as HTMLInputElement;
    fireEvent.focus(subject);
    subject.setSelectionRange(3, 3);
    fireEvent.click(screen.getByRole("button", { name: "Inserir {clube}: Clube" }));
    expect(latest.subject).toBe("Olá{clube}");
  });

  it("formats the selection as bold, italic or link (no HTML)", () => {
    expect(wrapSelection("Olá Ana", 4, 7, "bold")).toEqual({ text: "Olá **Ana**", selectionStart: 6, selectionEnd: 9 });
    expect(wrapSelection("Olá Ana", 4, 7, "italic").text).toBe("Olá *Ana*");
    expect(wrapSelection("Vê o site", 5, 9, "link").text).toBe("Vê o [site](https://)");
    expect(wrapSelection("", 0, 0, "bold").text).toBe("**negrito**");
    expect(wrapSelection("abc", 0, 3, "underline").text).toBe("__abc__");
  });

  it("image blocks need an upload and an alternative text", async () => {
    setup();
    fireEvent.click(within(screen.getByRole("group", { name: "Adicionar bloco" })).getByRole("button", { name: "Imagem" }));
    const card = cards()[2];
    const alt = within(card).getByLabelText(/Texto alternativo/);
    expect(alt.hasAttribute("required")).toBe(true);
    const file = new File(["x"], "cartaz.png", { type: "image/png" });
    fireEvent.change(within(card).getByLabelText(/^Imagem/), { target: { files: [file] } });
    fireEvent.click(await screen.findByRole("button", { name: "Usar original (sem cortar)" }));
    await vi.waitFor(() => expect(latest.blocks[2]).toMatchObject({ type: "image", key: "uploads/cartaz.png" }));
  });

  it("button blocks choose a link variable or another https address", () => {
    setup();
    fireEvent.click(within(screen.getByRole("group", { name: "Adicionar bloco" })).getByRole("button", { name: "Botão" }));
    const card = cards()[2];
    const select = within(card).getByLabelText(/^Abre/) as HTMLSelectElement;
    expect([...select.options].map((o) => o.text)).toEqual(["Ligação para repor ({link})", "Outro endereço"]);
    fireEvent.change(select, { target: { value: "__custom__" } });
    fireEvent.change(within(card).getByLabelText(/^Endereço/), { target: { value: "https://vhteamfighters.pt/horarios" } });
    expect(latest.blocks[2]).toMatchObject({ href: "https://vhteamfighters.pt/horarios" });
  });
});
