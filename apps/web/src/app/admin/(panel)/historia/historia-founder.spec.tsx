/** @vitest-environment jsdom */

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const useSession = vi.hoisted(() => vi.fn());
const adminFetch = vi.hoisted(() => vi.fn());
const getPublicModules = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/auth-client", () => ({
  authClient: { useSession },
}));
vi.mock("@/lib/admin-api", () => ({ adminFetch }));
vi.mock("@/lib/modules", () => ({ getPublicModules }));
vi.mock("@/hooks/use-admin-save", () => ({
  useAdminSave: () => ({
    toast: null,
    dismiss: vi.fn(),
    saving: false,
    run: async (fn: () => Promise<unknown>) => fn(),
    showError: vi.fn(),
    showSuccess: vi.fn(),
  }),
}));
vi.mock("@/hooks/use-admin-list-load", () => ({
  useListLoading: () => ({ loading: false, runLoad: async (fn: () => Promise<void>) => fn() }),
}));
vi.mock("@/hooks/use-unsaved-changes", () => ({
  useDirtyState: () => ({ dirty: false, markClean: vi.fn() }),
  useUnsavedChangesWarning: vi.fn(),
}));
vi.mock("@/hooks/use-admin-form-draft", () => ({
  useAdminFormDraft: vi.fn(),
  clearAdminFormDraft: vi.fn(),
}));
vi.mock("@/hooks/use-translation-summary", () => ({
  useTranslationSummary: () => ({ summary: {}, refresh: vi.fn() }),
}));
vi.mock("@/hooks/use-deepl-status", () => ({
  useDeeplStatus: () => ({ deeplConfigured: false }),
}));
vi.mock("@/hooks/use-admin-edit-query", () => ({
  useAdminEditQuery: vi.fn(),
  scrollToTranslationsSection: vi.fn(),
}));

describe("Admin História — Fundador select", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    useSession.mockReturnValue({
      data: { user: { id: "u1", role: "ADMIN" } },
      isPending: false,
    });
    getPublicModules.mockResolvedValue({ history: true });
    adminFetch.mockImplementation(async (path: string) => {
      if (path === "/api/admin/history") {
        return {
          page: { title: "História" },
          foundedYear: 2010,
          founderPersonId: null,
          founderName: null,
          founder: null,
          milestones: [],
        };
      }
      if (path === "/api/admin/people") {
        return [
          {
            id: "c1",
            name: "Ana Costa",
            role: "COACH",
            published: true,
            modality: { name: "Boxe" },
          },
          {
            id: "c2",
            name: "Rui Silva",
            role: "COACH",
            published: false,
            modalities: [{ name: "Kick" }],
          },
          { id: "f1", name: "Lutador", role: "FIGHTER", published: true },
        ];
      }
      return {};
    });
  });

  it("lists coaches with Nenhum and unpublished tag", async () => {
    const { default: Page } = await import("./page");
    render(<Page />);
    await waitFor(() => expect(screen.getByText(/Ana Costa/)).toBeTruthy());
    const select = screen.getByTestId("hist-founder-select");
    const options = Array.from(select.querySelectorAll("option")).map((o) => o.textContent);
    expect(options[0]).toBe("Nenhum");
    expect(options.some((t) => t?.includes("Ana Costa") && t?.includes("Boxe"))).toBe(true);
    expect(options.some((t) => t?.includes("Rui Silva") && t?.includes("não publicado"))).toBe(
      true,
    );
    expect(options.some((t) => t?.includes("Lutador"))).toBe(false);
  });

  it("chooses a coach and can clear to Nenhum", async () => {
    const { default: Page } = await import("./page");
    render(<Page />);
    await waitFor(() => expect(screen.getByText(/Ana Costa/)).toBeTruthy());
    const select = screen.getByTestId("hist-founder-select") as HTMLSelectElement;
    await userEvent.selectOptions(select, "c1");
    expect(select.value).toBe("c1");
    expect(screen.getByText(/Editar perfil do treinador/i)).toBeTruthy();
    await userEvent.selectOptions(select, "");
    expect(select.value).toBe("");
  });
});

