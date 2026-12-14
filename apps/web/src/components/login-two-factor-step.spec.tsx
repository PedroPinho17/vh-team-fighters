/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const verifyTotp = vi.fn();
const verifyBackupCode = vi.fn();
const sendOtp = vi.fn();
const verifyOtp = vi.fn();

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    twoFactor: {
      verifyTotp: (...a: unknown[]) => verifyTotp(...a),
      verifyBackupCode: (...a: unknown[]) => verifyBackupCode(...a),
      sendOtp: (...a: unknown[]) => sendOtp(...a),
      verifyOtp: (...a: unknown[]) => verifyOtp(...a),
    },
  },
}));

import { LoginTwoFactorStep, initialSecondFactorMode } from "./login-two-factor-step";

const onVerified = vi.fn();
const onCancel = vi.fn();

function form() {
  return screen.getByTestId("login-two-factor");
}

beforeEach(() => {
  verifyTotp.mockResolvedValue({ error: null });
  verifyBackupCode.mockResolvedValue({ error: null });
  sendOtp.mockResolvedValue({ data: { status: true }, error: null });
  verifyOtp.mockResolvedValue({ data: {}, error: null });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("LoginTwoFactorStep — code by email", () => {
  it("sends a code, switches to the email field and signs in with it", async () => {
    render(<LoginTwoFactorStep onVerified={onVerified} onCancel={onCancel} />);
    expect(form().getAttribute("data-mode")).toBe("app");
    fireEvent.click(screen.getByRole("button", { name: "Receber código por email" }));
    const field = await screen.findByLabelText(/Código do email/);
    expect(sendOtp).toHaveBeenCalledTimes(1);
    expect(form().getAttribute("data-mode")).toBe("email");
    expect(screen.getByText(/válido durante 5 minutos/)).toBeTruthy();

    fireEvent.change(field, { target: { value: "482913" } });
    fireEvent.click(screen.getByTestId("login-two-factor-submit"));
    await waitFor(() => expect(onVerified).toHaveBeenCalled());
    expect(verifyOtp).toHaveBeenCalledWith({ code: "482913" });
    expect(verifyTotp).not.toHaveBeenCalled();
  });

  it("asks for another code and says so", async () => {
    render(<LoginTwoFactorStep onVerified={onVerified} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole("button", { name: "Receber código por email" }));
    await screen.findByLabelText(/Código do email/);
    fireEvent.click(screen.getByTestId("login-two-factor-resend"));
    await waitFor(() => expect(screen.getByTestId("login-two-factor-notice").textContent).toContain("código novo"));
    expect(sendOtp).toHaveBeenCalledTimes(2);
  });

  it("flags an incomplete code without calling the server", async () => {
    render(<LoginTwoFactorStep onVerified={onVerified} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole("button", { name: "Receber código por email" }));
    const field = await screen.findByLabelText(/Código do email/);
    fireEvent.change(field, { target: { value: "12" } });
    fireEvent.click(screen.getByTestId("login-two-factor-submit"));
    await waitFor(() => expect(field.getAttribute("aria-invalid")).toBe("true"));
    expect(screen.getByText("Introduz os 6 dígitos do email.")).toBeTruthy();
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it("explains a refused or expired code", async () => {
    verifyOtp.mockResolvedValue({ data: null, error: { status: 400, code: "OTP_HAS_EXPIRED" } });
    render(<LoginTwoFactorStep onVerified={onVerified} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole("button", { name: "Receber código por email" }));
    const field = await screen.findByLabelText(/Código do email/);
    fireEvent.change(field, { target: { value: "000000" } });
    fireEvent.click(screen.getByTestId("login-two-factor-submit"));
    await waitFor(() => expect(field.getAttribute("aria-invalid")).toBe("true"));
    expect(screen.getByText("O código expirou ou já foi usado. Pede um código novo.")).toBeTruthy();
    expect(onVerified).not.toHaveBeenCalled();
  });

  it("stays on the app code when sending fails (too many requests)", async () => {
    sendOtp.mockResolvedValue({ data: null, error: { status: 429 } });
    render(<LoginTwoFactorStep onVerified={onVerified} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole("button", { name: "Receber código por email" }));
    await waitFor(() =>
      expect(screen.getByText("Já pediste vários códigos. Espera um minuto antes de pedir outro.")).toBeTruthy(),
    );
    expect(form().getAttribute("data-mode")).toBe("app");
  });

  it("moves between app, email and backup codes", async () => {
    render(<LoginTwoFactorStep onVerified={onVerified} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole("button", { name: "Receber código por email" }));
    await screen.findByLabelText(/Código do email/);
    fireEvent.click(screen.getByRole("button", { name: "Usar um código de recuperação" }));
    expect(form().getAttribute("data-mode")).toBe("backup");
    fireEvent.click(screen.getByRole("button", { name: "Usar a aplicação de autenticação" }));
    expect(form().getAttribute("data-mode")).toBe("app");
    expect(screen.getByLabelText(/Código de 6 dígitos/)).toBeTruthy();
  });
});

describe("LoginTwoFactorStep — follows the account's methods", () => {
  it("picks the starting mode from the sign-in methods", () => {
    expect(initialSecondFactorMode(undefined)).toBe("app");
    expect(initialSecondFactorMode(["totp", "otp"])).toBe("app");
    expect(initialSecondFactorMode(["otp"])).toBe("email");
    expect(initialSecondFactorMode([])).toBe("backup");
  });

  it("an account set up by email gets the code by email at once, with no app option", async () => {
    render(<LoginTwoFactorStep methods={["otp"]} onVerified={onVerified} onCancel={onCancel} />);
    expect(form().getAttribute("data-mode")).toBe("email");
    await waitFor(() => expect(sendOtp).toHaveBeenCalledTimes(1));
    expect(screen.getByLabelText(/Código do email/)).toBeTruthy();
    expect(screen.queryByText("Usar a aplicação de autenticação")).toBeNull();
    expect(screen.queryByTestId("login-two-factor-toggle")).toBeNull();
    expect(screen.queryByTestId("login-two-factor-notice")).toBeNull();
    expect(screen.getByTestId("login-two-factor-resend")).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Código do email/), { target: { value: "123456" } });
    fireEvent.click(screen.getByTestId("login-two-factor-submit"));
    await waitFor(() => expect(verifyOtp).toHaveBeenCalledWith({ code: "123456" }));
    expect(verifyTotp).not.toHaveBeenCalled();
  });

  it("an account with the app starts on the app and sends nothing by itself", () => {
    render(<LoginTwoFactorStep methods={["totp", "otp"]} onVerified={onVerified} onCancel={onCancel} />);
    expect(form().getAttribute("data-mode")).toBe("app");
    expect(sendOtp).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Receber código por email" })).toBeTruthy();
  });
});
