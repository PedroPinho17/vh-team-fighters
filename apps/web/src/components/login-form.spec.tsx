/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm, mapLoginError } from "./login-form";

const replace = vi.fn();
const refresh = vi.fn();
const signInEmail = vi.fn();
const signInPasskey = vi.fn();
const getSession = vi.fn();
const signOut = vi.fn();
const verifyTotp = vi.fn();
const verifyBackupCode = vi.fn();
const useSession = vi.fn(() => ({ data: null, isPending: false }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: React.ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

const sendOtp = vi.fn();

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => useSession(),
    getSession: (...args: unknown[]) => getSession(...args),
    signOut: (...args: unknown[]) => signOut(...args),
    signIn: {
      email: (...args: unknown[]) => signInEmail(...args),
      passkey: (...args: unknown[]) => signInPasskey(...args),
    },
    twoFactor: {
      verifyTotp: (...args: unknown[]) => verifyTotp(...args),
      verifyBackupCode: (...args: unknown[]) => verifyBackupCode(...args),
      sendOtp: (...args: unknown[]) => sendOtp(...args),
    },
  },
}));

/** The email field starts empty: type the account like a person would. */
function typeEmail(value = "admin@vhteamfighters.pt") {
  fireEvent.change(screen.getByLabelText(/^Email/), { target: { value } });
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

beforeEach(() => {
  useSession.mockReturnValue({ data: null, isPending: false });
  signInEmail.mockResolvedValue({ error: null });
  signInPasskey.mockResolvedValue({ error: null });
  getSession.mockResolvedValue({
    data: { user: { role: "ADMIN", active: true }, session: { authMethod: "second-factor" } },
  });
  verifyTotp.mockResolvedValue({ error: null });
  verifyBackupCode.mockResolvedValue({ error: null });
});

describe("mapLoginError", () => {
  it("maps invalid credentials and rate limits", () => {
    expect(mapLoginError({ message: "Invalid email or password", status: 401 }, "email")).toEqual({
      kind: "error",
      title: "Email ou palavra-passe incorretos",
      helper: "Confirma os dados e tenta outra vez.",
      invalidCredentials: true,
    });
    expect(mapLoginError({ status: 429 }, "email")).toEqual({
      kind: "error",
      title: "Demasiadas tentativas",
      helper: "Espera alguns minutos antes de tentar de novo.",
    });
    expect(mapLoginError({ message: "Failed to fetch" }, "email").title).toBe(
      "Sem ligação ao servidor",
    );
    expect(mapLoginError({ message: "The operation was aborted." }, "passkey")).toEqual({
      kind: "neutral",
      title: "Autenticação com passkey cancelada.",
    });
  });
});

describe("LoginForm", () => {
  it("shows the invalid-credentials alert and highlights the password field", async () => {
    signInEmail.mockResolvedValue({
      error: { message: "Invalid email or password", status: 401 },
    });
    render(<LoginForm />);
    fireEvent.change(screen.getByLabelText(/Email/), {
      target: { value: "admin@vhteamfighters.pt" },
    });
    fireEvent.change(screen.getByLabelText(/Palavra-passe/), {
      target: { value: "wrong" },
    });
    fireEvent.click(screen.getByTestId("login-submit"));

    await waitFor(() => {
      expect(screen.getByTestId("login-alert").textContent).toContain(
        "Email ou palavra-passe incorretos",
      );
    });
    expect(screen.getByTestId("login-alert").getAttribute("role")).toBe("alert");
    expect(screen.getByLabelText(/Palavra-passe/).getAttribute("aria-invalid")).toBe("true");
    const alertId = screen.getByTestId("login-alert").id;
    expect(alertId).toBeTruthy();
    for (const field of [screen.getByLabelText(/^Email/), screen.getByLabelText(/Palavra-passe/)]) {
      expect(field.getAttribute("aria-invalid")).toBe("true");
      expect(field.getAttribute("aria-describedby") ?? "").toContain(alertId);
    }
  });

  it("shows the 429 rate-limit alert", async () => {
    signInEmail.mockResolvedValue({ error: { status: 429, message: "Too many requests" } });
    render(<LoginForm />);
    typeEmail();
    fireEvent.change(screen.getByLabelText(/Palavra-passe/), { target: { value: "x" } });
    fireEvent.click(screen.getByTestId("login-submit"));
    await waitFor(() => {
      expect(screen.getByTestId("login-alert").textContent).toContain("Demasiadas tentativas");
    });
  });

  it("submits rememberMe with the email sign-in call", async () => {
    render(<LoginForm />);
    const remember = screen.getByTestId("login-remember") as HTMLInputElement;
    expect(remember.checked).toBe(true);
    fireEvent.click(remember);
    expect(remember.checked).toBe(false);
    typeEmail();
    fireEvent.change(screen.getByLabelText(/Palavra-passe/), { target: { value: "secret" } });
    fireEvent.click(screen.getByTestId("login-submit"));
    await waitFor(() => expect(signInEmail).toHaveBeenCalled());
    expect(signInEmail.mock.calls[0][0]).toMatchObject({
      email: "admin@vhteamfighters.pt",
      password: "secret",
      rememberMe: false,
    });
  });

  it("shows loading spinners on both buttons without changing labels width", async () => {
    let resolveEmail!: (v: unknown) => void;
    signInEmail.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveEmail = resolve;
        }),
    );
    render(<LoginForm />);
    typeEmail();
    fireEvent.change(screen.getByLabelText(/Palavra-passe/), { target: { value: "secret" } });
    fireEvent.click(screen.getByTestId("login-submit"));
    await waitFor(() => expect(screen.getByTestId("login-submit-spinner")).toBeTruthy());
    expect(screen.getByTestId("login-submit")).toHaveProperty("disabled", true);
    expect(screen.getByTestId("login-passkey")).toHaveProperty("disabled", true);
    resolveEmail({ error: null });
    await waitFor(() => expect(signInEmail).toHaveBeenCalled());
  });

  it("exposes an accessible password visibility toggle", () => {
    render(<LoginForm />);
    const toggle = screen.getByRole("button", { name: "Mostrar palavra-passe" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Esconder palavra-passe" })).toBeTruthy();
  });

  it("starts with an empty email field and a neutral example placeholder", () => {
    render(<LoginForm />);
    const email = screen.getByLabelText(/^Email/) as HTMLInputElement;
    expect(email.value).toBe("");
    expect(email.placeholder).toBe("o.teu.email@exemplo.pt");
    expect(email.getAttribute("autocomplete")).toBe("username webauthn");
  });
});

describe("LoginForm — second factor", () => {
  async function signInToCodeStep() {
    signInEmail.mockResolvedValue({ data: { twoFactorRedirect: true }, error: null });
    render(<LoginForm />);
    typeEmail();
    fireEvent.change(screen.getByLabelText(/Palavra-passe/), { target: { value: "secret" } });
    fireEvent.click(screen.getByTestId("login-submit"));
    await waitFor(() => expect(screen.getByTestId("login-two-factor")).toBeTruthy());
  }

  it("an account set up by email gets the code by email, not the app", async () => {
    sendOtp.mockResolvedValue({ data: { status: true }, error: null });
    signInEmail.mockResolvedValue({ data: { twoFactorRedirect: true, twoFactorMethods: ["otp"] }, error: null });
    render(<LoginForm />);
    typeEmail();
    fireEvent.change(screen.getByLabelText(/Palavra-passe/), { target: { value: "secret" } });
    fireEvent.click(screen.getByTestId("login-submit"));
    await waitFor(() => expect(screen.getByTestId("login-two-factor").getAttribute("data-mode")).toBe("email"));
    await waitFor(() => expect(sendOtp).toHaveBeenCalledTimes(1));
  });

  it("asks for the 6-digit code after the password and opens the backoffice once it is accepted", async () => {
    await signInToCodeStep();
    expect(getSession).not.toHaveBeenCalled();
    const field = screen.getByTestId("login-two-factor-code") as HTMLInputElement;
    expect(field.getAttribute("inputmode")).toBe("numeric");
    expect(field.getAttribute("autocomplete")).toBe("one-time-code");
    fireEvent.change(field, { target: { value: "12 34 56" } });
    expect(field.value).toBe("123456");
    fireEvent.click(screen.getByTestId("login-two-factor-submit"));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin"));
    expect(verifyTotp).toHaveBeenCalledWith({ code: "123456" });
  });

  it("flags the field when the code is incomplete or refused", async () => {
    await signInToCodeStep();
    const field = screen.getByTestId("login-two-factor-code");
    fireEvent.change(field, { target: { value: "123" } });
    fireEvent.click(screen.getByTestId("login-two-factor-submit"));
    await waitFor(() => expect(field.getAttribute("aria-invalid")).toBe("true"));
    expect(screen.getByRole("alert").textContent).toContain("6 dígitos");
    expect(verifyTotp).not.toHaveBeenCalled();

    verifyTotp.mockResolvedValue({ error: { status: 401, message: "Invalid code" } });
    fireEvent.change(field, { target: { value: "654321" } });
    fireEvent.click(screen.getByTestId("login-two-factor-submit"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Código inválido"));
    expect(field.getAttribute("aria-describedby") ?? "").toContain("totpCode-err");
    expect(replace).not.toHaveBeenCalled();
  });

  it("accepts a backup code instead", async () => {
    await signInToCodeStep();
    fireEvent.click(screen.getByTestId("login-two-factor-toggle"));
    expect(screen.getByLabelText(/Código de recuperação/)).toBeTruthy();
    fireEvent.change(screen.getByTestId("login-two-factor-code"), {
      target: { value: "AbC12-dEf34" },
    });
    fireEvent.click(screen.getByTestId("login-two-factor-submit"));
    await waitFor(() => expect(verifyBackupCode).toHaveBeenCalledWith({ code: "AbC12-dEf34" }));
    expect(verifyTotp).not.toHaveBeenCalled();
  });

  it("sends a management account without a second factor to the setup page", async () => {
    getSession.mockResolvedValue({
      data: { user: { role: "PRESIDENT", active: true }, session: { authMethod: "password" } },
    });
    render(<LoginForm />);
    typeEmail();
    fireEvent.change(screen.getByLabelText(/Palavra-passe/), { target: { value: "secret" } });
    fireEvent.click(screen.getByTestId("login-submit"));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/segundo-fator"));
  });

  it("lets an editor in with the password alone", async () => {
    getSession.mockResolvedValue({
      data: { user: { role: "EDITOR", active: true }, session: { authMethod: "password" } },
    });
    render(<LoginForm />);
    typeEmail();
    fireEvent.change(screen.getByLabelText(/Palavra-passe/), { target: { value: "secret" } });
    fireEvent.click(screen.getByTestId("login-submit"));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin"));
  });
});
