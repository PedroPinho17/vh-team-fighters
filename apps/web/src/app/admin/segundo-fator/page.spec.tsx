/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SecondFactorPage from "./page";

const replace = vi.fn();
const refresh = vi.fn();
const useSession = vi.fn();
const enable = vi.fn();
const verifyTotp = vi.fn();
const sendOtp = vi.fn();
const verifyOtp = vi.fn();
const addPasskey = vi.fn();
const signOut = vi.fn();
const getSession = vi.fn();
const adminFetch = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh }),
  usePathname: () => "/admin/segundo-fator",
}));

vi.mock("qrcode", () => ({
  default: { toDataURL: vi.fn(async () => "data:image/png;base64,QR") },
}));

vi.mock("@/lib/admin-api", () => ({
  adminFetch: (...args: unknown[]) => adminFetch(...args),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => useSession(),
    getSession: (...args: unknown[]) => getSession(...args),
    signOut: (...args: unknown[]) => signOut(...args),
    $store: { notify: vi.fn() },
    twoFactor: {
      enable: (...args: unknown[]) => enable(...args),
      verifyTotp: (...args: unknown[]) => verifyTotp(...args),
      sendOtp: (...args: unknown[]) => sendOtp(...args),
      verifyOtp: (...args: unknown[]) => verifyOtp(...args),
    },
    passkey: { addPasskey: (...args: unknown[]) => addPasskey(...args) },
  },
}));

const URI = "otpauth://totp/VH%20Team%20Fighters:ana%40vh.pt?secret=JBSWY3DPEHPK3PXPJBSW&issuer=VH";

function sessionFor(role: string, authMethod: string, twoFactorEnabled = false) {
  return {
    data: { user: { id: "u1", role, twoFactorEnabled }, session: { authMethod } },
    isPending: false,
  };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

beforeEach(() => {
  useSession.mockReturnValue(sessionFor("ADMIN", "password"));
  enable.mockResolvedValue({ data: { totpURI: URI, backupCodes: ["aaaaa-11111", "bbbbb-22222"] } });
  verifyTotp.mockResolvedValue({ error: null });
  sendOtp.mockResolvedValue({ data: { status: true }, error: null });
  verifyOtp.mockResolvedValue({ data: {}, error: null });
  adminFetch.mockResolvedValue({ ok: true });
  signOut.mockResolvedValue({});
  getSession.mockResolvedValue({});
});

describe("/admin/segundo-fator", () => {
  it("walks through password, QR code, 6-digit code and backup codes", async () => {
    render(<SecondFactorPage />);
    fireEvent.change(screen.getByLabelText(/Palavra-passe atual/), { target: { value: "pw" } });
    fireEvent.click(screen.getByRole("button", { name: /aplicação de autenticação/ }));

    await waitFor(() => expect(screen.getByTestId("manual-key").textContent).toBe("JBSW Y3DP EHPK 3PXP JBSW"));
    expect(enable).toHaveBeenCalledWith({ password: "pw" });
    await waitFor(() =>
      expect(screen.getByAltText(/Código QR/).getAttribute("src")).toBe("data:image/png;base64,QR"),
    );

    fireEvent.change(screen.getByLabelText(/Código de 6 dígitos/), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Ativar segundo fator" }));
    await waitFor(() => expect(screen.getByTestId("backup-codes")).toBeTruthy());
    expect(verifyTotp).toHaveBeenCalledWith({ code: "123456" });
    expect(adminFetch).toHaveBeenCalledWith("/api/admin/me/two-factor/enabled", { method: "POST" });
    expect(screen.getByText("aaaaa-11111")).toBeTruthy();

    // Must confirm the codes were saved before going on.
    fireEvent.click(screen.getByRole("button", { name: "Continuar para o backoffice" }));
    const saved = screen.getByLabelText("Guardei os códigos de recuperação");
    await waitFor(() => expect(saved.getAttribute("aria-invalid")).toBe("true"));
    expect(replace).not.toHaveBeenCalled();
    fireEvent.click(saved);
    fireEvent.click(screen.getByRole("button", { name: "Continuar para o backoffice" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin"));
  });

  it("flags a wrong password on the field", async () => {
    enable.mockResolvedValue({ data: null, error: { status: 400, message: "Invalid password" } });
    render(<SecondFactorPage />);
    const field = screen.getByLabelText(/Palavra-passe atual/);
    fireEvent.change(field, { target: { value: "wrong" } });
    fireEvent.click(screen.getByRole("button", { name: /aplicação de autenticação/ }));
    await waitFor(() => expect(field.getAttribute("aria-invalid")).toBe("true"));
    expect(screen.getByRole("alert").textContent).toBe("Palavra-passe incorreta.");
    expect(field.getAttribute("aria-describedby") ?? "").toContain("password-err");
  });

  it("flags an incomplete code without calling the server", async () => {
    render(<SecondFactorPage />);
    fireEvent.change(screen.getByLabelText(/Palavra-passe atual/), { target: { value: "pw" } });
    fireEvent.click(screen.getByRole("button", { name: /aplicação de autenticação/ }));
    const code = await screen.findByLabelText(/Código de 6 dígitos/);
    fireEvent.change(code, { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Ativar segundo fator" }));
    await waitFor(() => expect(code.getAttribute("aria-invalid")).toBe("true"));
    expect(verifyTotp).not.toHaveBeenCalled();
  });

  it("turns the second factor on with a code by email, without an app or password", async () => {
    render(<SecondFactorPage />);
    fireEvent.click(screen.getByRole("button", { name: "Receber um código por email" }));
    const code = await screen.findByLabelText(/Código do email/);
    expect(sendOtp).toHaveBeenCalledTimes(1);
    expect(enable).not.toHaveBeenCalled();

    // Incomplete: flagged on the field, nothing sent.
    fireEvent.change(code, { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Ativar segundo fator" }));
    await waitFor(() => expect(code.getAttribute("aria-invalid")).toBe("true"));
    expect(verifyOtp).not.toHaveBeenCalled();

    // Another code on request.
    fireEvent.click(screen.getByRole("button", { name: "Enviar outro código" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("código novo"));
    expect(sendOtp).toHaveBeenCalledTimes(2);

    fireEvent.change(code, { target: { value: "48 29 13" } });
    fireEvent.click(screen.getByRole("button", { name: "Ativar segundo fator" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin"));
    expect(verifyOtp).toHaveBeenCalledWith({ code: "482913" });
    expect(adminFetch).toHaveBeenCalledWith("/api/admin/me/two-factor/enabled", { method: "POST" });
  });

  it("explains a refused email code on the field", async () => {
    verifyOtp.mockResolvedValue({ data: null, error: { status: 400, code: "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE" } });
    render(<SecondFactorPage />);
    fireEvent.click(screen.getByRole("button", { name: "Receber um código por email" }));
    const code = await screen.findByLabelText(/Código do email/);
    fireEvent.change(code, { target: { value: "000000" } });
    fireEvent.click(screen.getByRole("button", { name: "Ativar segundo fator" }));
    await waitFor(() => expect(code.getAttribute("aria-invalid")).toBe("true"));
    expect(screen.getByText("Demasiadas tentativas com este código. Pede um código novo.")).toBeTruthy();
    expect(replace).not.toHaveBeenCalledWith("/admin");
  });

  it("offers a passkey as the second factor", async () => {
    addPasskey.mockResolvedValue({ data: { id: "pk1" }, error: null });
    render(<SecondFactorPage />);
    fireEvent.click(screen.getByRole("button", { name: /Registar uma chave de acesso/ }));
    await waitFor(() => expect(screen.getByText("Chave de acesso registada")).toBeTruthy());
    expect(adminFetch).toHaveBeenCalledWith(
      "/api/admin/me/passkeys/registered",
      expect.objectContaining({ method: "POST" }),
    );
    expect(signOut).toHaveBeenCalled();
  });

  it("asks to sign in again when 2FA is on but the session used only the password", () => {
    useSession.mockReturnValue(sessionFor("SUPER_ADMIN", "password", true));
    render(<SecondFactorPage />);
    expect(screen.getByRole("button", { name: "Terminar sessão e entrar de novo" })).toBeTruthy();
    expect(screen.queryByLabelText(/Palavra-passe atual/)).toBeNull();
  });

  it("leaves when the second factor is already on and nothing is pending", async () => {
    useSession.mockReturnValue(sessionFor("ADMIN", "passkey", true));
    render(<SecondFactorPage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin"));
  });

  it("lets an optional role turn it on by choice, without passkey nor sign out, and returns to Perfil", async () => {
    useSession.mockReturnValue(sessionFor("EDITOR", "password"));
    render(<SecondFactorPage />);
    expect(screen.getByText(/Podes desativá-lo no perfil/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Registar uma chave de acesso/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Terminar sessão" })).toBeNull();
    expect(screen.getByRole("link", { name: "Voltar ao perfil" }).getAttribute("href")).toBe("/admin/perfil");
    expect(replace).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("second-factor-email-start"));
    await waitFor(() => expect(screen.getByTestId("second-factor-email")).toBeTruthy());
    // The session now reports the second factor on: the flow must still end at Perfil.
    useSession.mockReturnValue(sessionFor("EDITOR", "password", true));
    fireEvent.change(screen.getByLabelText(/Código do email/), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Ativar segundo fator" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/perfil"));
  });

  it("lets a management account that came in by passkey add an app or email code", () => {
    useSession.mockReturnValue(sessionFor("ADMIN", "passkey"));
    render(<SecondFactorPage />);
    expect(screen.getByLabelText(/Palavra-passe atual/)).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });
});
