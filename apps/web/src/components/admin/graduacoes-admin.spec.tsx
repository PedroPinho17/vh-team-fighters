/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GraduacoesAdmin } from "./graduacoes-admin";
import { promotionBannerText } from "@/lib/graduacoes-admin";

const adminFetch = vi.hoisted(() => vi.fn());
const publishSite = vi.hoisted(() => vi.fn(async () => true));
const confirm = vi.hoisted(() => vi.fn(async () => true));

vi.mock("@/lib/admin-api", () => ({ adminFetch }));
vi.mock("@/hooks/use-admin-save", () => ({
  publishSite,
  useAdminSave: () => ({
    saving: false,
    run: async (mutation: () => Promise<unknown>) => {
      await mutation();
      return true;
    },
  }),
}));
vi.mock("@/lib/admin-dialog", () => ({
  confirm,
  confirmDanger: vi.fn(async () => true),
}));
vi.mock("@/components/admin/admin-toast", () => ({
  useAdminToast: () => ({
    showSuccess: vi.fn(),
    showError: vi.fn(),
    dismiss: vi.fn(),
    toast: null,
  }),
}));

const modality = { id: "mod1", name: "Kickboxing" };
const ranks = [
  { id: "r1", name: "Branco", colorHex: "#F8FAFC", sortOrder: 0 },
  { id: "r2", name: "Amarelo", colorHex: "#FACC15", sortOrder: 1 },
];
const athletes = [
  {
    memberId: "m1",
    fullName: "Ana Silva",
    currentRank: ranks[0],
    nextRank: { ...ranks[1], alreadyTopRank: false },
    promotedAt: "2025-01-01",
    showOnPublicPage: false,
    notes: null,
    passedSessionsCount: 1,
  },
  {
    memberId: "m2",
    fullName: "Bruno Costa",
    currentRank: null,
    nextRank: { ...ranks[0], alreadyTopRank: false },
    promotedAt: null,
    showOnPublicPage: false,
    notes: null,
    passedSessionsCount: 0,
  },
];

function mockFetch(pathname: string) {
  if (pathname === "/api/admin/modalities") return [modality];
  if (pathname.startsWith("/api/admin/graduations/ranks")) return ranks;
  if (pathname.startsWith("/api/admin/graduations/members")) {
    if (pathname.includes("/history")) return [];
    return athletes;
  }
  if (pathname.startsWith("/api/admin/graduations/sessions")) {
    if (pathname.endsWith("/results")) {
      return {
        passedCount: 1,
        failedCount: 0,
        absentCount: 0,
        pendingCount: 0,
        promotedMembers: [
          {
            memberId: "m1",
            memberName: "Ana Silva",
            newRankName: "Amarelo",
            colorHex: "#FACC15",
          },
        ],
      };
    }
    if (/\/sessions\/[^/?]+$/.test(pathname)) {
      return {
        id: "s1",
        title: "Exame maio",
        examDate: "2026-05-10",
        examTime: "10:00",
        location: null,
        priceCents: 0,
        status: "NOTIFIED",
        modalityId: "mod1",
        candidateCounts: { total: 1, passed: 0, failed: 0, absent: 0, pending: 1 },
        notes: null,
        notificationId: null,
        candidates: [
          {
            memberId: "m1",
            memberName: "Ana Silva",
            startingRank: ranks[0],
            targetRank: ranks[1],
            outcome: "PENDING",
            awardedRank: null,
            notes: null,
          },
        ],
      };
    }
    return [
      {
        id: "s1",
        title: "Exame maio",
        examDate: "2026-05-10",
        examTime: "10:00",
        location: null,
        priceCents: 0,
        status: "DRAFT",
        modalityId: "mod1",
        candidateCounts: { total: 2, passed: 0, failed: 0, absent: 0, pending: 2 },
      },
    ];
  }
  return {};
}

beforeEach(() => {
  adminFetch.mockReset();
  adminFetch.mockImplementation(async (path: string) => mockFetch(path));
  publishSite.mockClear();
  confirm.mockClear();
});

afterEach(() => {
  cleanup();
});

describe("GraduacoesAdmin", () => {
  it("shows the three tabs and switches to Convocatórias", async () => {
    render(<GraduacoesAdmin />);
    expect((await screen.findAllByRole("heading", { name: "Graduações" })).length).toBeGreaterThan(0);
    expect(screen.getByRole("tab", { name: "Atletas e graduações" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    fireEvent.click(screen.getByRole("tab", { name: "Convocatórias" }));
    expect(screen.getByRole("tab", { name: "Convocatórias" }).getAttribute("aria-selected")).toBe("true");
    expect(await screen.findByRole("button", { name: "Nova convocatória" })).toBeTruthy();
  });

  it("opens athlete edit and shows Sem graduação option", async () => {
    render(<GraduacoesAdmin />);
    expect((await screen.findAllByText("Ana Silva")).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole("button", { name: "Editar" })[0]!);
    expect(await screen.findByRole("heading", { name: /Editar — Ana Silva/i })).toBeTruthy();
    expect(screen.getByLabelText("Graduação")).toBeTruthy();
    expect(
      Array.from((screen.getByLabelText("Graduação") as HTMLSelectElement).options).some(
        (option) => option.textContent === "Sem graduação",
      ),
    ).toBe(true);
  });

  it("creates a session with Selecionar todos", async () => {
    render(<GraduacoesAdmin />);
    fireEvent.click(await screen.findByRole("tab", { name: "Convocatórias" }));
    fireEvent.click(await screen.findByRole("button", { name: "Nova convocatória" }));
    fireEvent.change(screen.getByLabelText("Data do exame"), { target: { value: "2026-05-10" } });
    fireEvent.click(screen.getByRole("button", { name: "Selecionar todos" }));
    fireEvent.click(screen.getByRole("button", { name: "Criar" }));
    await waitFor(() => {
      expect(adminFetch).toHaveBeenCalledWith(
        "/api/admin/graduations/sessions",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"memberIds":["m1","m2"]'),
        }),
      );
    });
  });

  it("«Nenhum» clears the called-up athletes and «Selecionar todos» ticks them again", async () => {
    render(<GraduacoesAdmin />);
    fireEvent.click(await screen.findByRole("tab", { name: "Convocatórias" }));
    fireEvent.click(await screen.findByRole("button", { name: "Nova convocatória" }));
    const all = screen.getByRole("button", { name: "Selecionar todos" });
    const none = screen.getByRole("button", { name: "Nenhum" });
    const boxes = () => screen.getAllByRole("checkbox").filter((b) => !(b as HTMLInputElement).disabled) as HTMLInputElement[];
    fireEvent.click(all);
    const ticked = boxes().filter((b) => b.checked).length;
    expect(ticked).toBeGreaterThanOrEqual(2);
    fireEvent.click(none);
    expect(boxes().filter((b) => b.checked)).toHaveLength(0);
    fireEvent.click(all);
    expect(boxes().filter((b) => b.checked).length).toBe(ticked);
  });

  it("records Passou and shows the promotion banner", async () => {
    expect(
      promotionBannerText([{ memberName: "Ana Silva", newRankName: "Amarelo" }]),
    ).toBe("Promovidos automaticamente: Ana Silva → Amarelo.");

    render(<GraduacoesAdmin />);
    fireEvent.click(await screen.findByRole("tab", { name: "Convocatórias" }));
    fireEvent.click(await screen.findByRole("button", { name: "Registar resultados" }));
    expect((await screen.findAllByText("Ana Silva")).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Passou" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar resultados" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("Promovidos automaticamente");
    });
  });
});
