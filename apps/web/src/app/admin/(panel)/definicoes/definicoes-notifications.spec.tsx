// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const adminFetch = vi.hoisted(() => vi.fn());
const useSession = vi.hoisted(() =>
  vi.fn(() => ({ data: { user: { id: "u1", role: "SUPER_ADMIN" } } })),
);

vi.mock("@/lib/auth-client", () => ({ authClient: { useSession } }));
vi.mock("@/lib/admin-api", () => ({ adminFetch }));
vi.mock("@/hooks/use-deepl-status", () => ({ useDeeplStatus: () => ({ deeplConfigured: false }) }));
vi.mock("@/hooks/use-admin-save", () => ({
  useAdminSave: () => ({
    toast: null,
    dismiss: vi.fn(),
    saving: false,
    run: vi.fn(),
    showError: vi.fn(),
    showSuccess: vi.fn(),
  }),
}));
vi.mock("@/components/admin/admin-toast", () => ({ AdminToast: () => null }));
vi.mock("@/components/admin/entity-translations-panel", () => ({
  EntityTranslationsPanel: () => null,
  UNSAVED_PT_REASON: "",
}));
vi.mock("@/components/krajee-file-input", () => ({ KrajeeFileInput: () => null }));

import AdminDefinicoesPage from "./page";

afterEach(cleanup);

const row = {
  id: "s1",
  clubName: "VH Team Fighters",
  navigationLinks: [],
  associationBarDaysBefore: 10,
  appShortName: "Clube VH",
  enrollmentNotifyEmail: null,
};

describe("Definições › Notificações", () => {
  beforeEach(() => {
    adminFetch.mockReset();
    useSession.mockReturnValue({ data: { user: { id: "u1", role: "SUPER_ADMIN" } } });
  });

  it("hides the whole block from roles other than Super Admin", async () => {
    useSession.mockReturnValue({ data: { user: { id: "u1", role: "ADMIN" } } });
    adminFetch.mockResolvedValue({ ...row });
    render(<AdminDefinicoesPage />);
    expect(await screen.findByLabelText("Nome curto da app")).toBeTruthy();
    expect(screen.queryByTestId("settings-notifications")).toBeNull();
    expect(screen.queryByLabelText("Email que recebe os pedidos de inscrição")).toBeNull();
    expect(screen.queryByText("Nenhum email recebe os pedidos de inscrição.")).toBeNull();
  });

  it("warns in pt-PT when no email receives enrollment requests", async () => {
    adminFetch.mockResolvedValue({ ...row, enrollmentNotifyReady: false });
    render(<AdminDefinicoesPage />);
    expect(await screen.findByText("Nenhum email recebe os pedidos de inscrição.")).toBeTruthy();
    expect((screen.getByLabelText(/Dias de aviso do próximo evento/) as HTMLInputElement).value).toBe("10");
    expect((screen.getByLabelText("Nome curto da app") as HTMLInputElement).value).toBe("Clube VH");
  });

  it("shows no warning when a recipient exists", async () => {
    adminFetch.mockResolvedValue({ ...row, enrollmentNotifyEmail: "a@clube.pt", enrollmentNotifyReady: true });
    render(<AdminDefinicoesPage />);
    const input = (await screen.findByLabelText("Email que recebe os pedidos de inscrição")) as HTMLInputElement;
    expect(input.value).toBe("a@clube.pt");
    expect(screen.queryByTestId("enrollment-notify-missing")).toBeNull();
  });
});
