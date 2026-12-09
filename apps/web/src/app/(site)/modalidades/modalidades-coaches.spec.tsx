// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/locale-server", () => ({
  getRequestLocale: vi.fn(async () => "pt"),
}));

vi.mock("@/lib/site-content", () => ({
  getSiteContent: vi.fn(async () => ({
    modalities: [
      {
        id: "m1",
        name: "Boxe",
        slug: "boxe",
        published: true,
        shortDescription: "Sacos e ringue.",
        imageUrl: null,
      },
      {
        id: "m2",
        name: "Kick",
        slug: "kick",
        published: true,
        shortDescription: null,
        imageUrl: null,
      },
    ],
  })),
}));

vi.mock("@/lib/api", () => ({
  publicGet: vi.fn(async (path: string) => {
    if (String(path).includes("people")) return [];
    if (String(path).includes("schedule")) return [];
    return [];
  }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ModalidadesPage coaches and schedule", () => {
  it("lists coaches of that modality and hides the block when empty", async () => {
    const { publicGet } = await import("@/lib/api");
    vi.mocked(publicGet).mockImplementation(async (path: string) => {
      if (String(path).includes("people")) {
        return [
          {
            id: "c1",
            name: "Ana",
            bio: "Bio",
            modalities: [{ id: "m1", name: "Boxe", slug: "boxe" }],
          },
        ];
      }
      return [];
    });
    const { default: ModalidadesPage } = await import("./page");
    const ui = await ModalidadesPage();
    render(ui);
    expect(screen.getByText("Treinadores desta modalidade")).toBeTruthy();
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getAllByTestId("modality-coaches")).toHaveLength(1);
    expect(screen.queryByTestId("modality-schedule")).toBeNull();
  });

  it("shows schedule grouped by day and hides when empty", async () => {
    const { publicGet } = await import("@/lib/api");
    vi.mocked(publicGet).mockImplementation(async (path: string) => {
      if (String(path).includes("schedule")) {
        return [
          {
            id: "s1",
            day: "MONDAY",
            startTime: "19:00",
            endTime: "20:30",
            modality: "Boxe",
            modalities: [{ id: "m1", name: "Boxe", slug: "boxe" }],
          },
        ];
      }
      return [];
    });
    const { default: ModalidadesPage } = await import("./page");
    const ui = await ModalidadesPage();
    render(ui);
    expect(screen.getByTestId("modality-schedule")).toBeTruthy();
    expect(screen.getByText("Horário")).toBeTruthy();
    expect(screen.getByText(/19:00–20:30/)).toBeTruthy();
  });

  it("hides the coaches heading when nobody teaches that modality", async () => {
    const { publicGet } = await import("@/lib/api");
    vi.mocked(publicGet).mockResolvedValue([]);
    const { default: ModalidadesPage } = await import("./page");
    const ui = await ModalidadesPage();
    render(ui);
    expect(screen.queryByText("Treinadores desta modalidade")).toBeNull();
    expect(screen.queryByTestId("modality-coaches")).toBeNull();
    expect(screen.queryByTestId("modality-schedule")).toBeNull();
  });
});
