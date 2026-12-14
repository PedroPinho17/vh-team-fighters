/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProfileTwoFactor, disableErrorText, twoFactorStatusText } from "./profile-two-factor";

const disable = vi.fn();
const generateBackupCodes = vi.fn();
const adminFetch = vi.fn();
const refreshAdminSession = vi.fn();

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    twoFactor: {
      disable: (...args: unknown[]) => disable(...args),
      generateBackupCodes: (...args: unknown[]) => generateBackupCodes(...args),
    },
  },
}));

vi.mock("@/lib/admin-api", () => ({
  adminFetch: (...args: unknown[]) => adminFetch(...args),
}));

vi.mock("@/lib/admin-profile", () => ({
  refreshAdminSession: (...args: unknown[]) => refreshAdminSession(...args),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

beforeEach(() => {
  disable.mockResolvedValue({ data: { status: true }, error: null });
  generateBackupCodes.mockResolvedValue({ data: { backupCodes: ["aaaaa-11111"] }, error: null });
  adminFetch.mockResolvedValue({ ok: true });
  refreshAdminSession.mockResolvedValue(undefined);
});

describe("twoFactorStatusText", () => {
  it("names the method in use", () => {
    expect(twoFactorStatusText(true, true, "app")).toMatch(/aplicação de autenticação/);
    expect(twoFactorStatusText(true, false, "email")).toMatch(/^Ativo, por email/);
    expect(twoFactorStatusText(false, false, null)).toMatch(/opcional/);
    expect(twoFactorStatusText(false, true, null)).toMatch(/chave de acesso/);
  });
});

describe("disableErrorText", () => {
  it("explains a refusal", () => {
    expect(disableErrorText({ status: 429 })).toMatch(/Demasiadas tentativas/);
    expect(disableErrorText({ status: 403, message: "Obrigatório." })).toBe("Obrigatório.");
    expect(disableErrorText({ status: 400 })).toMatch(/Palavra-passe incorreta/);
  });
});

describe("ProfileTwoFactor", () => {
  it("links to the setup page when it is off", () => {
    render(<ProfileTwoFactor twoFactorEnabled={false} method={null} mandatory={false} sectionClassName="" />);
    expect(screen.getByRole("link", { name: "Ativar segundo fator" }).getAttribute("href")).toBe("/admin/segundo-fator");
    expect(screen.queryByTestId("two-factor-disable")).toBeNull();
  });

  it("never offers to turn it off for a role that must keep it", () => {
    render(<ProfileTwoFactor twoFactorEnabled method="app" mandatory sectionClassName="" />);
    expect(screen.getByRole("button", { name: "Gerar novos códigos de recuperação" })).toBeTruthy();
    expect(screen.queryByTestId("two-factor-disable")).toBeNull();
  });

  it("hides backup codes when the code comes by email", () => {
    render(<ProfileTwoFactor twoFactorEnabled method="email" mandatory={false} sectionClassName="" />);
    expect(screen.getByTestId("two-factor-status").textContent).toMatch(/por email/);
    expect(screen.queryByRole("button", { name: "Gerar novos códigos de recuperação" })).toBeNull();
    expect(screen.getByTestId("two-factor-disable")).toBeTruthy();
  });

  it("asks for the password, turns it off, records it and reloads the methods", async () => {
    const onChanged = vi.fn();
    render(<ProfileTwoFactor twoFactorEnabled method="app" mandatory={false} sectionClassName="" onChanged={onChanged} />);
    fireEvent.click(screen.getByTestId("two-factor-disable"));
    const submit = screen.getByRole("button", { name: "Desativar segundo fator" });
    fireEvent.click(submit);
    expect(screen.getByText("Introduz a tua palavra-passe.")).toBeTruthy();
    expect(disable).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Palavra-passe atual/), { target: { value: "pw" } });
    fireEvent.click(submit);
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(disable).toHaveBeenCalledWith({ password: "pw" });
    expect(adminFetch).toHaveBeenCalledWith("/api/admin/me/two-factor/disabled", { method: "POST" });
    expect(screen.getByRole("status").textContent).toMatch(/Segundo fator desativado/);
  });

  it("shows a wrong password on the field", async () => {
    disable.mockResolvedValue({ data: null, error: { status: 400 } });
    render(<ProfileTwoFactor twoFactorEnabled method="email" mandatory={false} sectionClassName="" />);
    fireEvent.click(screen.getByTestId("two-factor-disable"));
    fireEvent.change(screen.getByLabelText(/Palavra-passe atual/), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Desativar segundo fator" }));
    await waitFor(() => expect(screen.getByText(/Palavra-passe incorreta/)).toBeTruthy());
    expect(screen.getByLabelText(/Palavra-passe atual/).getAttribute("aria-invalid")).toBe("true");
    expect(adminFetch).not.toHaveBeenCalled();
  });
});
