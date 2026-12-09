/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { adminFetch, confirmDanger } = vi.hoisted(() => ({ adminFetch: vi.fn(), confirmDanger: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/lib/auth-client", () => ({
  authClient: { useSession: () => ({ data: { user: { role: "ADMIN", email: "eu@vhteamfighters.pt" } }, isPending: false }) },
}));
vi.mock("@/lib/admin-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin-api")>()),
  adminFetch: (...args: unknown[]) => adminFetch(...args),
}));
vi.mock("@/lib/admin-dialog", () => ({
  confirm: vi.fn(),
  confirmDanger: (...a: unknown[]) => confirmDanger(...a),
  toastSuccess: vi.fn(),
}));

import Page from "../../app/admin/(panel)/emails/aparencia/page";

const VIEW = {
  logoKey: null,
  headerImageKey: null,
  primaryColor: "#e11d2e",
  footerText: "Rua do Clube, 1",
  instagramUrl: "https://instagram.com/vhteamfighters",
  facebookUrl: null,
  websiteUrl: null,
  whatsappNumber: "351912345678",
  legalNote: null,
  customised: false,
  siteLogoKey: "branding/logo.png",
  updatedAt: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path.endsWith("/preview")) return { subject: "s", preheader: "", html: "<p>x</p>", text: "x", errors: [] };
    if (init?.method === "PUT") return { ...VIEW, ...JSON.parse(String(init.body)), customised: true };
    return VIEW;
  });
});
afterEach(() => cleanup());

describe("/admin/emails/aparencia", () => {
  it("defaults to the site logo and contacts, with a live contrast check", async () => {
    render(<Page />);
    expect(await screen.findByText("A usar o logótipo do site.")).toBeTruthy();
    expect((screen.getByLabelText("Rodapé") as HTMLTextAreaElement).value).toBe("Rua do Clube, 1");
    expect(screen.getByText(/Bom contraste com o texto branco dos botões/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Cor principal/), { target: { value: "#ffd700" } });
    expect(screen.getByText(/Pouco contraste com o texto branco dos botões \(1,4:1\)/)).toBeTruthy();
    expect(screen.getByLabelText(/^Cor principal/).getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("button", { name: "Repor original" })).toHaveProperty("disabled", true);
  });

  it("saves the look and previews the draft", async () => {
    render(<Page />);
    fireEvent.change(await screen.findByLabelText(/^Cor principal/), { target: { value: "#1d4ed8" } });
    await waitFor(() =>
      expect(
        adminFetch.mock.calls.some((c) => String(c[0]).endsWith("/layout/preview") && String(c[1]?.body).includes("#1d4ed8")),
      ).toBe(true),
    );
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(adminFetch.mock.calls.some((c) => c[1]?.method === "PUT")).toBe(true));
    const put = adminFetch.mock.calls.find((c) => c[1]?.method === "PUT");
    expect(JSON.parse(String(put?.[1].body))).toMatchObject({ primaryColor: "#1d4ed8", logoKey: null });
    await waitFor(() => expect(screen.getByRole("button", { name: "Repor original" })).toHaveProperty("disabled", false));
  });
});
