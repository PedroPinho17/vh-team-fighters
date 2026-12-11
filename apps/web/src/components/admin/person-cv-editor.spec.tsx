/** @vitest-environment jsdom */

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const adminFetch = vi.hoisted(() => vi.fn());
const uploadPdf = vi.hoisted(() => vi.fn());
const confirmDanger = vi.hoisted(() => vi.fn(async () => true));

vi.mock("@/lib/admin-api", () => ({ adminFetch, uploadPdf }));
vi.mock("@/lib/admin-dialog", () => ({ confirmDanger }));

import { PersonCvEditor } from "./person-cv-editor";

const run = vi.fn(async (mutation: () => Promise<unknown>) => {
  await mutation();
  return true;
});

function setup(cvPdfKey: string | null) {
  const onCvKeyChange = vi.fn();
  const showError = vi.fn();
  render(
    <PersonCvEditor
      personId="p1"
      cvPdfKey={cvPdfKey}
      onCvKeyChange={onCvKeyChange}
      saving={false}
      run={run}
      showError={showError}
    />,
  );
  return { onCvKeyChange, showError };
}

beforeEach(() => {
  adminFetch.mockReset();
  uploadPdf.mockReset();
  confirmDanger.mockClear();
  run.mockClear();
});
afterEach(() => cleanup());

describe("PersonCvEditor", () => {
  it("uses the upload component instead of the native file input text", () => {
    setup(null);
    expect(screen.getByRole("heading", { name: "CV (PDF)" })).toBeTruthy();
    expect(screen.queryByText("Nenhum CV carregado.")).toBeNull();
    expect(screen.getByRole("button", { name: "Escolher ficheiro" })).toBeTruthy();
    expect(screen.getByText("Arrasta um PDF ou")).toBeTruthy();
    expect(screen.getByText("Só PDF, até 10 MB.")).toBeTruthy();
  });

  it("uploads the PDF, confirms it on the API and reports the new key", async () => {
    uploadPdf.mockResolvedValue({ key: "cvs/p1/novo.pdf", publicUrl: "x" });
    adminFetch.mockResolvedValue({ cvPdfKey: "cvs/p1/novo.pdf" });
    const { onCvKeyChange } = setup(null);
    const file = new File(["%PDF"], "novo.pdf", { type: "application/pdf" });
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });
    await waitFor(() => expect(onCvKeyChange).toHaveBeenCalledWith("cvs/p1/novo.pdf"));
    expect(uploadPdf).toHaveBeenCalledWith(file, "p1");
    expect(adminFetch).toHaveBeenCalledWith("/api/admin/people/p1/cv/confirm", {
      method: "POST",
      body: JSON.stringify({ key: "cvs/p1/novo.pdf" }),
    });
  });

  it("shows and announces the error when the upload fails", async () => {
    uploadPdf.mockRejectedValue(new Error("Não foi possível enviar o PDF. Tenta novamente."));
    const { showError } = setup(null);
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    await act(async () => {
      fireEvent.change(input, {
        target: { files: [new File(["%PDF"], "a.pdf", { type: "application/pdf" })] },
      });
    });
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Não foi possível enviar o PDF. Tenta novamente.",
    );
    expect(showError).toHaveBeenCalled();
  });

  it("shows the current CV with a link, and removes it after confirming", async () => {
    adminFetch.mockResolvedValue({});
    const { onCvKeyChange } = setup("cvs/p1/cv-ana.pdf");
    expect(screen.getByText("cv-ana.pdf")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver ficheiro" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remover PDF" }));
    await waitFor(() => expect(onCvKeyChange).toHaveBeenCalledWith(null));
    expect(confirmDanger).toHaveBeenCalledWith({
      text: "Remover o CV em PDF deste perfil? Esta ação não se pode anular.",
    });
    expect(adminFetch).toHaveBeenCalledWith("/api/admin/people/p1/cv", { method: "DELETE" });
  });

  it("keeps the CV when the removal is not confirmed", async () => {
    confirmDanger.mockResolvedValueOnce(false);
    const { onCvKeyChange } = setup("cvs/p1/cv-ana.pdf");
    fireEvent.click(screen.getByRole("button", { name: "Remover PDF" }));
    await waitFor(() => expect(confirmDanger).toHaveBeenCalled());
    expect(adminFetch).not.toHaveBeenCalled();
    expect(onCvKeyChange).not.toHaveBeenCalled();
  });
});
