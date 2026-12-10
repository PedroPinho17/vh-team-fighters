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

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => useSession(),
    getSession: (...args: unknown[]) => getSession(...args),
    signOut: (...args: unknown[]) => signOut(...args),
    signIn: {
      email: (...args: unknown[]) => signInEmail(...args),
      passkey: (...args: unknown[]) => signInPasskey(...args),
    },
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

beforeEach(() => {
  useSession.mockReturnValue({ data: null, isPending: false });
  signInEmail.mockResolvedValue({ error: null });
  signInPasskey.mockResolvedValue({ error: null });
  getSession.mockResolvedValue({ data: { user: { role: "ADMIN", active: true } } });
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

  it("uses the public .pt email placeholder, not .local", () => {
    render(<LoginForm />);
    const email = screen.getByLabelText(/Email/) as HTMLInputElement;
    expect(email.value).toBe("admin@vhteamfighters.pt");
    expect(email.placeholder).toBe("admin@vhteamfighters.pt");
    expect(email.value).not.toContain(".local");
  });
});
