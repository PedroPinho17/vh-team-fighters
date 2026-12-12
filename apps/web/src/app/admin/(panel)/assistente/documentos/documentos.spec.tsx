// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const adminFetch = vi.hoisted(() => vi.fn());
const confirmDanger = vi.hoisted(() => vi.fn());
const toastSuccess = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());
const useSession = vi.hoisted(() =>
  vi.fn(() => ({ data: { user: { id: "u1", role: "ADMIN" } }, isPending: false })),
);

vi.mock("@/lib/auth-client", () => ({ authClient: { useSession } }));
vi.mock("@/lib/admin-dialog", () => ({ confirmDanger, toastSuccess, toastError }));
vi.mock("@/lib/admin-api", () => {
  class ApiError extends Error {
    constructor(
      readonly status: number,
      message: string,
      readonly body: unknown = null,
    ) {
      super(message);
    }
  }
  return { adminFetch, ApiError };
});

import { ApiError } from "@/lib/admin-api";
import type { AssistantDocument } from "@/lib/assistant-documents";
import { t } from "@/lib/i18n";
import AssistantDocumentsPage from "./page";

const COPY = t("pt").assistantDocuments;

const DOC: AssistantDocument = {
  id: "d1",
  name: "Regulamento Interno",
  visibility: "INTERNAL",
  fileName: "regulamento.pdf",
  sizeBytes: 2_400_000,
  pageCount: 12,
  textPages: 12,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-02T10:00:00.000Z",
};

function pdf(name = "guia.pdf") {
  return new File(["%PDF-1.4 conteúdo"], name, { type: "application/pdf" });
}

function chooseFile(file: File, root: ParentNode = document) {
  const input = root.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
}

describe("Documentos do assistente", () => {
  beforeEach(() => {
    adminFetch.mockReset();
    confirmDanger.mockReset();
    toastSuccess.mockReset();
    toastError.mockReset();
    useSession.mockReturnValue({ data: { user: { id: "u1", role: "ADMIN" } }, isPending: false });
  });
  afterEach(cleanup);

  it("shows the personal data warning, the list and the empty state", async () => {
    adminFetch.mockResolvedValueOnce([DOC, { ...DOC, id: "d2", name: "Digitalizado", textPages: 0, visibility: "PUBLIC", updatedAt: "2026-12-03T10:00:00.000Z" }]);
    render(<AssistantDocumentsPage />);
    expect(screen.getByRole("note")?.textContent).toContain(COPY.warningTitle);
    await screen.findAllByText("Digitalizado");
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items[0]?.textContent).toContain("Digitalizado");
    expect(items[0]?.textContent).toContain(COPY.noText);
    expect(items[1]?.textContent).toContain("Regulamento Interno");
    expect(items[1]?.textContent).toContain("12 páginas");
    expect(within(items[1]!).getByRole("link", { name: /Abrir PDF/ }).getAttribute("href")).toBe(
      "/api/admin/assistant/documents/d1/file",
    );

    cleanup();
    adminFetch.mockResolvedValueOnce([]);
    render(<AssistantDocumentsPage />);
    expect(await screen.findByText(COPY.empty)).toBeTruthy();
  });

  it("shows a retry when the list fails, and no access for «Membro»", async () => {
    adminFetch.mockRejectedValueOnce(new ApiError(500, "x")).mockResolvedValueOnce([DOC]);
    render(<AssistantDocumentsPage />);
    fireEvent.click(await screen.findByRole("button", { name: COPY.retry }));
    expect((await screen.findAllByText("Regulamento Interno")).length).toBeGreaterThan(0);

    cleanup();
    useSession.mockReturnValue({ data: { user: { id: "u2", role: "EDITOR" } }, isPending: false });
    adminFetch.mockReset();
    render(<AssistantDocumentsPage />);
    expect(screen.getByText(COPY.noPermission)).toBeTruthy();
    expect(adminFetch).not.toHaveBeenCalled();
  });

  it("asks for a name and a file, then sends the PDF with the visibility", async () => {
    adminFetch.mockResolvedValueOnce([]);
    render(<AssistantDocumentsPage />);
    await screen.findByText(COPY.empty);
    fireEvent.click(screen.getByRole("button", { name: COPY.add }));
    expect(await screen.findByText(COPY.nameRequired)).toBeTruthy();
    expect(screen.getByLabelText(new RegExp(COPY.nameLabel)).getAttribute("aria-invalid")).toBe("true");

    fireEvent.change(screen.getByLabelText(new RegExp(COPY.nameLabel)), { target: { value: "  Guia do Atleta " } });
    fireEvent.click(screen.getByRole("button", { name: COPY.add }));
    expect(await screen.findByText(COPY.fileRequired)).toBeTruthy();

    fireEvent.click(screen.getByLabelText(new RegExp(`^${COPY.public}`)));
    chooseFile(pdf());
    adminFetch.mockResolvedValueOnce({ ...DOC, id: "d3", name: "Guia do Atleta", visibility: "PUBLIC" });
    fireEvent.click(await screen.findByRole("button", { name: COPY.add }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith(COPY.added, { link: false }));
    const [path, init] = adminFetch.mock.calls.at(-1)!;
    expect(path).toBe("/api/admin/assistant/documents");
    const body = (init as RequestInit).body as FormData;
    expect(body.get("name")).toBe("Guia do Atleta");
    expect(body.get("visibility")).toBe("PUBLIC");
    expect((body.get("file") as File).name).toBe("guia.pdf");
    expect((await screen.findAllByText("Guia do Atleta")).length).toBeGreaterThan(0);
  });

  it("shows the API reason under the file when the PDF is refused", async () => {
    adminFetch.mockResolvedValueOnce([]);
    render(<AssistantDocumentsPage />);
    await screen.findByText(COPY.empty);
    fireEvent.change(screen.getByLabelText(new RegExp(COPY.nameLabel)), { target: { value: "Atas" } });
    chooseFile(pdf());
    adminFetch.mockRejectedValueOnce(new ApiError(400, "O ficheiro não é um PDF válido."));
    fireEvent.click(await screen.findByRole("button", { name: COPY.add }));
    expect(await screen.findByText("O ficheiro não é um PDF válido.")).toBeTruthy();
  });

  it("edits name and visibility, replaces the file and deletes with confirmation", async () => {
    adminFetch.mockResolvedValueOnce([DOC]);
    render(<AssistantDocumentsPage />);
    fireEvent.click(await screen.findByRole("button", { name: /Editar/ }));
    const dialog = await screen.findByRole("dialog");
    const nameInput = within(dialog).getByLabelText(new RegExp(COPY.nameLabel));
    fireEvent.change(nameInput, { target: { value: "" } });
    fireEvent.click(within(dialog).getByRole("button", { name: COPY.save }));
    expect(await within(dialog).findByText(COPY.nameRequired)).toBeTruthy();

    fireEvent.change(nameInput, { target: { value: "Regulamento 2026" } });
    fireEvent.click(within(dialog).getByLabelText(new RegExp(`^${COPY.public}`)));
    adminFetch.mockResolvedValueOnce({ ...DOC, name: "Regulamento 2026", visibility: "PUBLIC" });
    fireEvent.click(within(dialog).getByRole("button", { name: COPY.save }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith(COPY.saved, { link: false }));
    expect(adminFetch).toHaveBeenLastCalledWith("/api/admin/assistant/documents/d1", {
      method: "PATCH",
      body: JSON.stringify({ name: "Regulamento 2026", visibility: "PUBLIC" }),
    });
    expect((await screen.findAllByText("Regulamento 2026")).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /Editar/ }));
    const again = await screen.findByRole("dialog");
    adminFetch.mockResolvedValueOnce({ ...DOC, name: "Regulamento 2026", pageCount: 14 });
    chooseFile(pdf("novo.pdf"), again);
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith(COPY.replaced, { link: false }));
    expect(adminFetch.mock.calls.at(-1)![0]).toBe("/api/admin/assistant/documents/d1/file");

    adminFetch.mockRejectedValueOnce(new ApiError(400, "O PDF tem mais de 300 páginas."));
    chooseFile(pdf("grande.pdf"), again);
    expect(await within(again).findByText("O PDF tem mais de 300 páginas.")).toBeTruthy();

    confirmDanger.mockResolvedValueOnce(true);
    adminFetch.mockResolvedValueOnce({ ok: true });
    fireEvent.click(within(again).getByRole("button", { name: /Remover PDF/ }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith(COPY.deleted, { link: false }));
    expect(confirmDanger).toHaveBeenCalledWith(expect.objectContaining({ text: expect.stringContaining("Regulamento 2026") }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await screen.findByText(COPY.empty)).toBeTruthy();
  });

  it("deletes from the list only after confirmation and reports failures", async () => {
    adminFetch.mockResolvedValueOnce([DOC]);
    render(<AssistantDocumentsPage />);
    const del = await screen.findByRole("button", { name: /Apagar/ });
    confirmDanger.mockResolvedValueOnce(false);
    fireEvent.click(del);
    await waitFor(() => expect(confirmDanger).toHaveBeenCalledTimes(1));
    expect(adminFetch).toHaveBeenCalledTimes(1);

    confirmDanger.mockResolvedValueOnce(true);
    adminFetch.mockRejectedValueOnce(new TypeError("offline"));
    fireEvent.click(del);
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(COPY.errorGeneric));

    confirmDanger.mockResolvedValueOnce(true);
    adminFetch.mockResolvedValueOnce({ ok: true });
    fireEvent.click(del);
    expect(await screen.findByText(COPY.empty)).toBeTruthy();
  });
});
