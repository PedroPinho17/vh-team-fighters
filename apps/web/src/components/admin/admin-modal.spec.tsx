/** @vitest-environment jsdom */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { useState } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { AdminModal } from "./admin-modal";

afterEach(() => {
  cleanup();
});

describe("AdminModal", () => {
  it("is the shared modal used by utilizadores (no local Modal copy)", () => {
    const users = readFileSync(
      join(process.cwd(), "src/app/admin/(panel)/utilizadores/page.tsx"),
      "utf8",
    );
    expect(users).toContain('from "@/components/admin/admin-modal"');
    expect(users).not.toMatch(/function Modal\(/);
  });

  it("puts initial focus on the first field, not the close button", async () => {
    render(
      <AdminModal title="Novo registo" onClose={() => undefined}>
        <label>
          Nome completo
          <input aria-label="Nome completo" />
        </label>
      </AdminModal>,
    );
    const field = await screen.findByLabelText("Nome completo");
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(screen.getByRole("button", { name: "Fechar" })).not.toBe(document.activeElement);
  });

  it("keeps focus on the first field while typing across parent re-renders", async () => {
    const user = userEvent.setup();

    function Harness() {
      const [name, setName] = useState("");
      return (
        <AdminModal title="Novo registo" onClose={() => undefined}>
          <label>
            Nome completo
            <input
              aria-label="Nome completo"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        </AdminModal>
      );
    }

    render(<Harness />);
    const field = await screen.findByLabelText("Nome completo");
    await waitFor(() => expect(document.activeElement).toBe(field));
    await user.type(field, "Teste");
    expect((field as HTMLInputElement).value).toBe("Teste");
    expect(document.activeElement).toBe(field);
  });

  it("closes via the Fechar icon button and restores focus to the opener", async () => {
    const user = userEvent.setup();

    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Abrir
          </button>
          {open ? (
            <AdminModal title="Novo registo" onClose={() => setOpen(false)}>
              <input aria-label="Nome completo" />
            </AdminModal>
          ) : null}
        </>
      );
    }

    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Abrir" });
    await user.click(opener);
    await screen.findByRole("dialog", { name: "Novo registo" });
    await user.click(screen.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(opener);
  });

  it("closes on Escape and restores focus to the opener", async () => {
    const user = userEvent.setup();

    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Abrir
          </button>
          {open ? (
            <AdminModal title="Novo registo" onClose={() => setOpen(false)}>
              <input aria-label="Nome completo" />
            </AdminModal>
          ) : null}
        </>
      );
    }

    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Abrir" });
    await user.click(opener);
    await screen.findByRole("dialog", { name: "Novo registo" });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(opener);
  });
});
