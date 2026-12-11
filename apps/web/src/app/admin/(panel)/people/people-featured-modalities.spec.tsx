// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const adminFetch = vi.hoisted(() => vi.fn());
const useSession = vi.hoisted(() =>
  vi.fn(() => ({ data: { user: { id: "u1", role: "EDITOR" } }, isPending: false })),
);

vi.mock("@/lib/auth-client", () => ({ authClient: { useSession } }));
vi.mock("@/lib/admin-api", () => {
  class ApiError extends Error {
    constructor(
      readonly status: number,
      message: string,
      readonly body: unknown = null,
    ) {
      super(message);
    }
  }
  return { adminFetch, ApiError };
});
vi.mock("@/lib/admin-dialog", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin-dialog")>()),
  confirm: vi.fn(async () => true),
  confirmDanger: vi.fn(async () => true),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock("@/components/krajee-file-input", () => ({ KrajeeFileInput: () => null }));
vi.mock("@/components/admin/entity-translations-panel", () => ({
  EntityTranslationsPanel: () => null,
  UNSAVED_PT_REASON: "",
}));
vi.mock("@/hooks/use-translation-summary", () => ({
  useTranslationSummary: () => ({ summary: null, refresh: async () => undefined }),
}));
vi.mock("@/hooks/use-deepl-status", () => ({ useDeeplStatus: () => ({ deeplConfigured: false }) }));

import AdminPeoplePage from "./page";

const MODS = [
  { id: "m1", name: "Boxe", slug: "boxe", published: true },
  { id: "m2", name: "Muay Thai", slug: "muay-thai", published: true },
  { id: "m3", name: "Jiu-Jitsu", slug: "jiu-jitsu", published: true },
];

const person = (id: string, role: "COACH" | "FIGHTER", featuredOnHome: boolean, name = id) => ({
  id,
  role,
  name,
  bio: "Bio",
  published: true,
  publicationConsent: true,
  featuredOnHome,
  sortOrder: 0,
  modalityIds: [],
  modalities: [],
  titles: [],
  milestones: [],
  credentials: [],
});

function mockApi(people: unknown[]) {
  adminFetch.mockImplementation(async (url: string) => {
    if (url === "/api/admin/people") return people;
    if (url === "/api/admin/modalities") return MODS;
    if (url === "/api/admin/site-limits") return {};
    return null;
  });
}

async function openNewForm() {
  fireEvent.click(await screen.findByRole("button", { name: "Novo registo" }));
  return screen.findByRole("group", { name: "Atalhos para modalidades" });
}

const principal = () => document.getElementById("people-primary-modality") as HTMLElement | null;
const tick = (name: string) => screen.getByRole("checkbox", { name }) as HTMLInputElement;

beforeEach(() => {
  adminFetch.mockReset();
  sessionStorage.clear();
  useSession.mockReturnValue({ data: { user: { id: "u1", role: "EDITOR" } }, isPending: false });
});
afterEach(cleanup);

describe("Lutadores / Treinadores: Modalidades", () => {
  it("«Selecionar todas» ticks every modality and «Nenhuma» clears them and the principal", async () => {
    mockApi([]);
    render(<AdminPeoplePage />);
    const shortcuts = await openNewForm();
    const all = within(shortcuts).getByRole("button", { name: "Selecionar todas" });
    const none = within(shortcuts).getByRole("button", { name: "Nenhuma" });
    expect(all.getAttribute("type")).toBe("button");
    expect(none.getAttribute("type")).toBe("button");
    expect((none as HTMLButtonElement).disabled).toBe(true);
    expect(principal()).toBeNull();

    fireEvent.click(all);
    expect(["Boxe", "Muay Thai", "Jiu-Jitsu"].map((n) => tick(n).checked)).toEqual([true, true, true]);
    expect((all as HTMLButtonElement).disabled).toBe(true);
    // Several selected and no principal yet: the select asks for one (existing rule).
    expect((principal() as HTMLSelectElement).value).toBe("");

    fireEvent.change(principal() as HTMLSelectElement, { target: { value: "m2" } });
    expect((principal() as HTMLSelectElement).value).toBe("m2");

    fireEvent.click(none);
    expect(["Boxe", "Muay Thai", "Jiu-Jitsu"].map((n) => tick(n).checked)).toEqual([false, false, false]);
    // No modality → no principal field at all.
    expect(principal()).toBeNull();
    expect((none as HTMLButtonElement).disabled).toBe(true);
  });

  it("«Selecionar todas» keeps the principal that was already chosen", async () => {
    mockApi([]);
    render(<AdminPeoplePage />);
    const shortcuts = await openNewForm();
    fireEvent.click(tick("Muay Thai"));
    // One selected: the principal is that one.
    expect(principal()?.textContent).toBe("Muay Thai");
    fireEvent.click(tick("Boxe"));
    fireEvent.change(principal() as HTMLSelectElement, { target: { value: "m2" } });
    fireEvent.click(within(shortcuts).getByRole("button", { name: "Selecionar todas" }));
    expect((principal() as HTMLSelectElement).value).toBe("m2");
    expect(tick("Jiu-Jitsu").checked).toBe(true);
  });

  it("clearing the one selected modality (or one by one) leaves no stale principal", async () => {
    mockApi([]);
    render(<AdminPeoplePage />);
    const shortcuts = await openNewForm();
    fireEvent.click(tick("Boxe"));
    fireEvent.click(tick("Jiu-Jitsu"));
    fireEvent.change(principal() as HTMLSelectElement, { target: { value: "m3" } });
    fireEvent.click(within(shortcuts).getByRole("button", { name: "Nenhuma" }));
    fireEvent.click(tick("Boxe"));
    // Only «Boxe» again: it is the principal, not the old «Jiu-Jitsu».
    expect(principal()?.textContent).toBe("Boxe");
  });
});

describe("Lutadores / Treinadores: Mostrar na página inicial (sem limite)", () => {
  it("shows the count of featured people with no «de 3» limit and lets the 4th be ticked", async () => {
    const featured = ["c1", "c2", "c3"].map((id) => person(id, "COACH", true));
    mockApi([...featured, person("c4", "COACH", false, "Quarto")]);
    render(<AdminPeoplePage />);
    const summary = await screen.findByText(/treinadores em destaque: 3/);
    expect(summary.textContent).not.toMatch(/ de 3/);
    expect(summary.textContent).toMatch(/lutadores em destaque: 0 \(sem nenhum marcado, mostra os 3 primeiros publicados\)/);

    await openNewForm();
    const box = screen.getByRole("checkbox", { name: "Mostrar na página inicial" }) as HTMLInputElement;
    fireEvent.click(box);
    expect(box.checked).toBe(true);
    expect(screen.queryByText(/Só é possível destacar/)).toBeNull();
    const hint = document.getElementById("people-home-hint") as HTMLElement;
    expect(hint.textContent).toMatch(/Todos os que marcares aparecem no carrossel/);
    expect(hint.textContent).not.toMatch(/Até 3/);
  });

  it("the list toggle sends the PATCH for a 4th featured coach without any local refusal", async () => {
    const featured = ["c1", "c2", "c3"].map((id) => person(id, "COACH", true));
    mockApi([...featured, person("c4", "COACH", false, "Quarto")]);
    render(<AdminPeoplePage />);
    const toggle = await screen.findByRole("button", { name: "Mostrar Quarto na página inicial" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(adminFetch).toHaveBeenCalledWith(
        "/api/admin/people/c4/home",
        expect.objectContaining({ method: "PATCH", body: JSON.stringify({ featuredOnHome: true }) }),
      ),
    );
  });
});