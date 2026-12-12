/** @vitest-environment jsdom */

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PdfUpload } from "./pdf-upload";

afterEach(() => cleanup());

function setup(props: Partial<React.ComponentProps<typeof PdfUpload>> = {}) {
  const onSelect = vi.fn();
  const onRemove = vi.fn();
  render(
    <PdfUpload
      label="Carregar CV em PDF"
      value={null}
      onSelect={onSelect}
      onRemove={onRemove}
      hint="Só PDF, até 10 MB."
      {...props}
    />,
  );
  return { onSelect, onRemove };
}

async function pick(file: File) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  await act(async () => {
    fireEvent.change(input, { target: { files: [file] } });
  });
}

describe("PdfUpload", () => {
  it("shows the drop zone with pt-PT copy and a labelled PDF-only input", () => {
    setup();
    const input = screen.getByLabelText("Carregar CV em PDF") as HTMLInputElement;
    expect(input.type).toBe("file");
    expect(input.accept).toBe("application/pdf");
    expect(input.getAttribute("aria-describedby")).toContain("hint");
    expect(screen.getByText("Arrasta um PDF ou")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Escolher ficheiro" })).toBeTruthy();
    expect(screen.getByText("PDF · até 10 MB")).toBeTruthy();
    expect(screen.getByText("Só PDF, até 10 MB.")).toBeTruthy();
  });

  it("passes a valid PDF to onSelect", async () => {
    const { onSelect } = setup();
    const file = new File(["%PDF"], "cv.pdf", { type: "application/pdf" });
    await pick(file);
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(file));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("announces an error for a file that is not a PDF and does not upload it", async () => {
    const { onSelect } = setup();
    await pick(new File(["x"], "foto.png", { type: "image/png" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Formato não suportado. Usa um ficheiro PDF.");
    expect(onSelect).not.toHaveBeenCalled();
    const input = screen.getByLabelText("Carregar CV em PDF");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toContain(alert.id);
  });

  it("rejects an empty PDF and one above 10 MB, then clears the error on a valid pick", async () => {
    const { onSelect } = setup();
    await pick(new File([], "vazio.pdf", { type: "application/pdf" }));
    expect((await screen.findByRole("alert")).textContent).toBe("O ficheiro está vazio.");

    const big = new File(["x"], "grande.pdf", { type: "application/pdf" });
    Object.defineProperty(big, "size", { value: 10 * 1024 * 1024 + 1 });
    await pick(big);
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toBe("O PDF excede o limite de 10 MB."),
    );
    expect(onSelect).not.toHaveBeenCalled();

    await pick(new File(["%PDF"], "ok.pdf", { type: "application/pdf" }));
    await waitFor(() => expect(onSelect).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows an error coming from the caller", () => {
    setup({ error: "Não foi possível enviar o PDF. Tenta novamente." });
    expect(screen.getByRole("alert").textContent).toBe("Não foi possível enviar o PDF. Tenta novamente.");
  });

  it("with a current file shows its name, a link to open it, replace and remove", () => {
    const { onRemove } = setup({
      value: "cvs/p1/cv-ana.pdf",
      fileName: "cv-ana.pdf",
      sizeLabel: "120 KB",
    });
    expect(screen.getByText("cv-ana.pdf")).toBeTruthy();
    expect(screen.getByText("120 KB")).toBeTruthy();
    const link = screen.getByRole("link", { name: "Ver ficheiro" }) as HTMLAnchorElement;
    expect(link.href).toContain("cvs/p1/cv-ana.pdf");
    expect(link.target).toBe("_blank");
    expect(link.rel).toContain("noopener");
    expect(screen.getByRole("button", { name: "Trocar" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remover PDF" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("opens the file at a given address, or hides the open button when there is none", () => {
    setup({ value: "assistant-docs/x.pdf", fileName: "guia.pdf", href: "/api/admin/assistant/documents/d1/file", id: "doc-file" });
    const link = screen.getByRole("link", { name: "Ver ficheiro" }) as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/api/admin/assistant/documents/d1/file");
    expect(document.getElementById("doc-file")).toBeTruthy();
    cleanup();
    setup({ value: "assistant-docs/x.pdf", fileName: "guia.pdf", href: null });
    expect(screen.queryByRole("link", { name: "Ver ficheiro" })).toBeNull();
  });

  it("while busy blocks replace and remove and announces the upload", () => {
    setup({ value: "cvs/p1/cv.pdf", busy: true });
    expect((screen.getByRole("button", { name: "Trocar" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Remover PDF" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("status").textContent).toContain("A carregar");
  });
});
