/** @vitest-environment jsdom */

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const useSession = vi.hoisted(() => vi.fn());
const adminFetch = vi.hoisted(() => vi.fn());
const dialog = vi.hoisted(() => ({
  confirm: vi.fn(async () => true),
  confirmDanger: vi.fn(async () => true),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  dismissAdminToast: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/admin/home",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth-client", () => ({ authClient: { useSession } }));
vi.mock("@/lib/admin-api", async () => ({
  ...(await vi.importActual<typeof import("@/lib/admin-api")>("@/lib/admin-api")),
  adminFetch,
}));
vi.mock("@/lib/admin-dialog", () => dialog);
vi.mock("@/lib/revalidate-site", () => ({ revalidateSite: vi.fn(async () => ({ ok: true, tags: [] })) }));
vi.mock("@/hooks/use-deepl-status", () => ({ useDeeplStatus: () => ({ deeplConfigured: false }) }));
vi.mock("@/components/admin/entity-translations-panel", () => ({
  EntityTranslationsPanel: () => null,
  UNSAVED_PT_REASON: "Guarda primeiro",
}));
vi.mock("@/components/krajee-file-input", () => ({ KrajeeFileInput: () => null }));
vi.mock("@/components/admin/home-hero-image-fields", () => ({ HomeHeroImageFields: () => null }));
vi.mock("@/components/admin/site-limits-card", () => ({
  SiteLimitsCard: () => null,
  SITE_LIMITS_COPY: new Proxy({}, { get: (_, key) => String(key) }),
}));

import { ApiError } from "@/lib/admin-api";
import AdminHomeContentPage from "./page";

const home = {
  id: "h1",
  heroTitle: "Treina com campeões",
  heroSubtitle: "Começa do zero",
  bodyText: "",
  ctaPrimaryLabel: "Inscrever",
  ctaPrimaryHref: "/contactos",
  ctaSecondaryLabel: "",
  ctaSecondaryHref: "",
  updatedAt: "2026-12-01T10:00:00Z",
};

let putResult: (body: Record<string, unknown>) => unknown;

beforeEach(() => {
  vi.clearAllMocks();
  useSession.mockReturnValue({ data: { user: { id: "u1", role: "ADMIN" } }, isPending: false });
  putResult = (body) => ({ ...home, ...body });
  adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path === "/api/admin/home" && (!init?.method || init.method === "GET")) return home;
    if (path === "/api/admin/home" && init?.method === "PUT") return putResult(JSON.parse(String(init.body)));
    throw new Error(`unexpected ${init?.method ?? "GET"} ${path}`);
  });
});
afterEach(cleanup);

// Whole forms typed key by key: keep headroom when the suite runs with coverage on a busy machine.
vi.setConfig({ testTimeout: 15_000 });

const puts = () => adminFetch.mock.calls.filter(([, init]) => init?.method === "PUT");

describe("Admin Página inicial — links dos botões", () => {
  it("refuses unsafe or missing links under the field and saves valid ones", async () => {
    const user = userEvent.setup({ delay: null });
    render(<AdminHomeContentPage />);
    const primary = (await screen.findByLabelText(/Botão principal: para onde leva/)) as HTMLInputElement;

    await user.clear(primary);
    await user.type(primary, "javascript:alert(1)");
    await user.type(screen.getByLabelText("Botão secundário: texto"), "Horários");
    await user.click(screen.getByRole("button", { name: /Guardar/ }));

    expect(await screen.findByText(/^Link inválido\./)).toBeTruthy();
    expect(primary.getAttribute("aria-invalid")).toBe("true");
    expect(primary.getAttribute("aria-describedby")).toBe("home-ctaPrimaryHref-err ctaPrimaryHref-hint");
    const secondary = screen.getByLabelText("Botão secundário: para onde leva");
    expect(secondary.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(/Indica para onde leva o botão secundário/)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(primary));
    expect(puts()).toHaveLength(0);

    await user.clear(primary);
    await user.type(primary, "/inscricao");
    expect(primary.getAttribute("aria-invalid")).toBeNull();
    await user.type(secondary, "https://clube.pt/horarios");
    await user.click(screen.getByRole("button", { name: /Guardar/ }));

    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(JSON.parse(String(puts()[0]![1].body))).toMatchObject({
      ctaPrimaryHref: "/inscricao",
      ctaSecondaryLabel: "Horários",
      ctaSecondaryHref: "https://clube.pt/horarios",
    });
  });

  it("puts the API link message under the field and says so in the toast", async () => {
    const message =
      "O link do botão principal tem de ser um caminho do site começado por / ou um endereço http(s).";
    putResult = () => {
      throw new ApiError(400, message, { message: [message] });
    };
    const user = userEvent.setup({ delay: null });
    render(<AdminHomeContentPage />);
    await user.type(await screen.findByDisplayValue("Treina com campeões"), "!");
    await user.click(screen.getByRole("button", { name: /Guardar/ }));

    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByLabelText(/Botão principal: para onde leva/).getAttribute("aria-invalid")).toBe("true");
    expect(dialog.toastError).toHaveBeenCalled();
  });

  it("reorders and hides sections, sent with the next save", async () => {
    const user = userEvent.setup({ delay: null });
    render(<AdminHomeContentPage />);
    await screen.findByDisplayValue("Treina com campeões");
    const down = screen.getAllByRole("button", { name: /^Descer / })[0]!;
    await user.click(down);
    const toggles = screen.getAllByRole("checkbox");
    await user.click(toggles[toggles.length - 1]!);
    await user.click(screen.getByRole("button", { name: /Guardar/ }));
    await waitFor(() => expect(puts()).toHaveLength(1));
    const body = JSON.parse(String(puts()[0]![1].body));
    expect(Array.isArray(body.sectionOrder)).toBe(true);
    expect(Object.values(body.sectionVisibility)).toContain(false);
  });
});
