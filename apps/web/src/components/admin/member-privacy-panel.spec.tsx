/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const adminFetch = vi.fn();
const adminDownload = vi.fn();
const confirmDanger = vi.fn();

vi.mock("@/lib/admin-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin-api")>()),
  adminFetch: (...args: unknown[]) => adminFetch(...args),
}));
vi.mock("@/lib/billing", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/billing")>()),
  adminDownload: (...args: unknown[]) => adminDownload(...args),
}));
vi.mock("@/lib/admin-dialog", () => ({ confirmDanger: (...args: unknown[]) => confirmDanger(...args) }));

import { MemberPrivacyPanel } from "./member-privacy-panel";
import { AnonymiseMemberDialog } from "./anonymise-member-dialog";

const minor = {
  id: "m1",
  fullName: "Rui Silva",
  status: "ACTIVE",
  birthDate: "2015-03-10",
  guardianName: "Marta Silva",
};

beforeEach(() => {
  adminFetch.mockReset();
  adminDownload.mockReset();
  confirmDanger.mockReset();
});

afterEach(() => cleanup());

describe("MemberPrivacyPanel", () => {
  it("a minor can only be authorised by the guardian, prefilled", async () => {
    adminFetch.mockResolvedValueOnce({});
    const onChanged = vi.fn();
    render(<MemberPrivacyPanel member={minor} onChanged={onChanged} onAnonymise={() => undefined} today="2026-05-01" />);
    expect(screen.getByText(/Sem autorização registada/)).toBeTruthy();
    expect(screen.getByLabelText("O próprio atleta")).toHaveProperty("disabled", true);
    expect(screen.getByLabelText("O encarregado de educação")).toHaveProperty("checked", true);
    expect(screen.getByLabelText(/Nome de quem autorizou/)).toHaveProperty("value", "Marta Silva");
    fireEvent.click(screen.getByRole("button", { name: "Registar autorização" }));
    await waitFor(() =>
      expect(adminFetch).toHaveBeenCalledWith("/api/admin/members/m1/publication-consent", {
        method: "PUT",
        body: JSON.stringify({ granted: true, role: "GUARDIAN", by: "Marta Silva" }),
      }),
    );
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(screen.getByRole("status").textContent).toMatch(/registada/);
  });

  it("an empty name is a field error with aria-invalid, nothing is sent", async () => {
    render(
      <MemberPrivacyPanel
        member={{ ...minor, guardianName: null }}
        onChanged={() => undefined}
        onAnonymise={() => undefined}
        today="2026-05-01"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Registar autorização" }));
    const input = screen.getByLabelText(/Nome de quem autorizou/);
    await waitFor(() => expect(input.getAttribute("aria-invalid")).toBe("true"));
    expect(screen.getByRole("alert").textContent).toMatch(/quem deu a autorização/);
    expect(adminFetch).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "M" } });
    expect(input.getAttribute("aria-invalid")).toBeNull();
  });

  it("an adult switching to the guardian swaps the default name", () => {
    render(
      <MemberPrivacyPanel
        member={{ ...minor, birthDate: "1990-01-01" }}
        onChanged={() => undefined}
        onAnonymise={() => undefined}
        today="2026-05-01"
      />,
    );
    const input = screen.getByLabelText(/Nome de quem autorizou/);
    expect(input).toHaveProperty("value", "Rui Silva");
    fireEvent.click(screen.getByLabelText("O encarregado de educação"));
    expect(input).toHaveProperty("value", "Marta Silva");
    fireEvent.change(input, { target: { value: "Outro" } });
    fireEvent.click(screen.getByLabelText("O próprio atleta"));
    expect(input).toHaveProperty("value", "Outro");
  });

  it("withdraws a recorded consent after confirmation and shows API errors", async () => {
    confirmDanger.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    adminFetch.mockRejectedValueOnce(new Error("Falhou"));
    render(
      <MemberPrivacyPanel
        member={{ ...minor, publicationConsentAt: "2026-02-03T10:00:00Z", publicationConsentBy: "Marta Silva", publicationConsentRole: "GUARDIAN" }}
        onChanged={() => undefined}
        onAnonymise={() => undefined}
        today="2026-05-01"
      />,
    );
    expect(screen.getByText(/Autorização registada a 03\/02\/2026 por Marta Silva/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retirar autorização" }));
    await waitFor(() => expect(confirmDanger).toHaveBeenCalledTimes(1));
    expect(adminFetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Retirar autorização" }));
    await waitFor(() =>
      expect(adminFetch).toHaveBeenCalledWith("/api/admin/members/m1/publication-consent", {
        method: "PUT",
        body: JSON.stringify({ granted: false }),
      }),
    );
    expect((await screen.findByRole("alert")).textContent).toBe("Falhou");
  });

  it("downloads the export and only lets archived athletes be anonymised", async () => {
    adminDownload.mockResolvedValue({ truncated: false, filename: "x" });
    const onAnonymise = vi.fn();
    const { rerender } = render(
      <MemberPrivacyPanel member={minor} onChanged={() => undefined} onAnonymise={onAnonymise} today="2026-05-01" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Descarregar CSV" }));
    await waitFor(() =>
      expect(adminDownload).toHaveBeenCalledWith("/api/admin/members/m1/gdpr-export?format=csv", "dados-atleta.csv"),
    );
    expect(screen.getByText(/Arquiva o atleta antes/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Anonimizar atleta…" })).toHaveProperty("disabled", true);
    rerender(
      <MemberPrivacyPanel member={{ ...minor, status: "LEFT" }} onChanged={() => undefined} onAnonymise={onAnonymise} today="2026-05-01" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Anonimizar atleta…" }));
    expect(onAnonymise).toHaveBeenCalled();
  });

  it("an anonymised athlete only shows the notice", () => {
    render(
      <MemberPrivacyPanel
        member={{ ...minor, anonymisedAt: "2026-04-01T00:00:00Z" }}
        onChanged={() => undefined}
        onAnonymise={() => undefined}
      />,
    );
    expect(screen.getByText(/Atleta anonimizado a 01\/04\/2026/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("AnonymiseMemberDialog", () => {
  it("needs the exact name and posts the confirmation", async () => {
    adminFetch.mockResolvedValueOnce({ ok: true });
    const onAnonymised = vi.fn();
    render(<AnonymiseMemberDialog target={{ id: "m1", fullName: "Ana Teste" }} onClose={() => undefined} onAnonymised={onAnonymised} />);
    const button = screen.getByRole("button", { name: "Anonimizar" });
    expect(button).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByLabelText(/Escreva o nome do atleta/), { target: { value: " Ana Teste " } });
    fireEvent.click(button);
    await waitFor(() =>
      expect(adminFetch).toHaveBeenCalledWith("/api/admin/members/m1/anonymise", {
        method: "POST",
        body: JSON.stringify({ confirmName: "Ana Teste" }),
      }),
    );
    expect(onAnonymised).toHaveBeenCalledWith("Ana Teste");
  });

  it("shows the API error and lets the user retry", async () => {
    adminFetch.mockRejectedValueOnce(new Error("Só é possível anonimizar atletas arquivados."));
    render(<AnonymiseMemberDialog target={{ id: "m1", fullName: "Ana" }} onClose={() => undefined} onAnonymised={() => undefined} />);
    fireEvent.change(screen.getByLabelText(/Escreva o nome do atleta/), { target: { value: "Ana" } });
    fireEvent.click(screen.getByRole("button", { name: "Anonimizar" }));
    expect(await screen.findByText(/arquivados/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Anonimizar" })).toHaveProperty("disabled", false);
  });
});
