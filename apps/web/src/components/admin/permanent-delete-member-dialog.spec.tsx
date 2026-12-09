/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const adminFetch = vi.fn();

vi.mock("@/lib/admin-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin-api")>()),
  adminFetch: (...args: unknown[]) => adminFetch(...args),
}));

import { PermanentDeleteMemberDialog } from "./permanent-delete-member-dialog";

beforeEach(() => {
  adminFetch.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("PermanentDeleteMemberDialog", () => {
  it("keeps the confirm button disabled until the typed name matches", () => {
    render(
      <PermanentDeleteMemberDialog
        target={{ id: "m1", fullName: "Ana Teste" }}
        onClose={() => undefined}
        onDeleted={() => undefined}
      />,
    );
    const confirmBtn = screen.getByRole("button", { name: "Eliminar definitivamente" });
    expect(confirmBtn).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByLabelText(/Escreva o nome do atleta/), {
      target: { value: "Ana" },
    });
    expect(confirmBtn).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByLabelText(/Escreva o nome do atleta/), {
      target: { value: " Ana Teste " },
    });
    expect(confirmBtn).toHaveProperty("disabled", false);
  });

  it("calls the permanent delete API and notifies on success", async () => {
    adminFetch.mockResolvedValueOnce({ ok: true });
    const onDeleted = vi.fn();
    render(
      <PermanentDeleteMemberDialog
        target={{ id: "m1", fullName: "Ana Teste" }}
        onClose={() => undefined}
        onDeleted={onDeleted}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Escreva o nome do atleta/), {
      target: { value: "Ana Teste" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Eliminar definitivamente" }));
    await waitFor(() => {
      expect(adminFetch).toHaveBeenCalledWith(
        "/api/admin/members/m1/permanent",
        expect.objectContaining({
          method: "DELETE",
          body: JSON.stringify({ confirmName: "Ana Teste" }),
        }),
      );
      expect(onDeleted).toHaveBeenCalledWith("Ana Teste");
    });
  });

  it("shows an inline error when the API fails", async () => {
    adminFetch.mockRejectedValueOnce(new Error("Só é possível eliminar definitivamente atletas arquivados."));
    render(
      <PermanentDeleteMemberDialog
        target={{ id: "m1", fullName: "Ana Teste" }}
        onClose={() => undefined}
        onDeleted={() => undefined}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Escreva o nome do atleta/), {
      target: { value: "Ana Teste" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Eliminar definitivamente" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/arquivados/);
  });
});
