/** @vitest-environment jsdom */

import { useState } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { AdminDrawer } from "./admin-drawer";
import { AdminModal, ModalActions } from "./admin-modal";

afterEach(() => {
  cleanup();
  document.body.style.overflow = "";
});

function Harness() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Detalhe
      </button>
      {open && (
        <AdminDrawer
          title="Maria Albuquerque"
          onClose={() => setOpen(false)}
          active={!editing}
          footer={
            <>
              <button type="button" onClick={() => setEditing(true)}>
                Editar
              </button>
              <button type="button">Arquivar</button>
            </>
          }
        >
          <p>Resumo</p>
        </AdminDrawer>
      )}
      {editing && (
        <AdminModal title="Editar registo" onClose={() => setEditing(false)} size="xl">
          <form>
            <input aria-label="Nome completo" />
            <ModalActions>
              <button type="button" onClick={() => setEditing(false)}>
                Cancelar
              </button>
              <button type="submit">Guardar</button>
            </ModalActions>
          </form>
        </AdminModal>
      )}
    </>
  );
}

describe("AdminDrawer (member detail)", () => {
  it("is a labelled modal sheet with the actions pinned in its footer", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Detalhe" }));
    const drawer = await screen.findByRole("dialog", { name: "Maria Albuquerque" });
    expect(drawer.getAttribute("aria-modal")).toBe("true");
    // Full-screen on phones, side panel from sm up.
    expect(drawer.className).toContain("w-full");
    expect(drawer.className).toContain("sm:max-w-md");
    const footer = within(drawer).getByRole("button", { name: "Arquivar" }).parentElement!;
    expect(footer.className).toContain("shrink-0");
    await waitFor(() => expect(within(drawer).getByRole("button", { name: "Fechar" })).toBe(document.activeElement));
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("closes on Escape and returns focus to the opener", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Detalhe" });
    await user.click(opener);
    await screen.findByRole("dialog", { name: "Maria Albuquerque" });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(opener);
    expect(document.body.style.overflow).toBe("");
  });

  it("hands Escape to a modal opened on top, then takes it back", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Detalhe" }));
    const drawer = await screen.findByRole("dialog", { name: "Maria Albuquerque" });
    const edit = within(drawer).getByRole("button", { name: "Editar" });
    await user.click(edit);
    const modal = await screen.findByRole("dialog", { name: "Editar registo" });
    await waitFor(() => expect(document.activeElement).toBe(within(modal).getByLabelText("Nome completo")));
    // Main action pinned at the bottom of the modal body.
    expect(within(modal).getByRole("button", { name: "Guardar" }).parentElement!.className).toContain("sticky bottom-0");

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Editar registo" })).toBeNull());
    expect(screen.getByRole("dialog", { name: "Maria Albuquerque" })).toBeTruthy();
    expect(document.activeElement).toBe(edit);
    expect(document.body.style.overflow).toBe("hidden");

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
