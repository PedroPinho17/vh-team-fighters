// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const adminFetch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin-api", () => ({ adminFetch }));
vi.mock("@/lib/admin-dialog", () => ({ confirmDanger: vi.fn(async () => true) }));

import { PersonMilestonesEditor } from "./person-milestones-editor";
import type { PersonMilestone } from "@/lib/people-form";

const ms = (id: string, year: number, title: string, sortOrder: number): PersonMilestone =>
  ({ id, year, title, detail: null, highlight: false, sortOrder }) as PersonMilestone;

const run = vi.fn(async (mutation: () => Promise<unknown>) => {
  try {
    await mutation();
    return true;
  } catch {
    return false;
  }
});

function Harness({ initial }: { initial: PersonMilestone[] }) {
  const [items, setItems] = useState(initial);
  return (
    <PersonMilestonesEditor personId="p1" items={items} onItemsChange={setItems} saving={false} run={run as never} />
  );
}

const titles = () =>
  screen.getAllByRole("listitem").map((li) => (li.querySelector("p.font-medium")?.textContent ?? "").replace(/^\d+ — /, "").replace(/Destaque$/, ""));

beforeEach(() => {
  adminFetch.mockReset();
  run.mockClear();
});
afterEach(cleanup);

describe("PersonMilestonesEditor: ordem manual", () => {
  it("«Mover para baixo» sends the new order (index as sortOrder) and shows what the API returns", async () => {
    const a = ms("a", 2024, "Campeão", 0);
    const b = ms("b", 2010, "Estreia", 1);
    const c = ms("c", 2018, "Final", 2);
    adminFetch.mockResolvedValueOnce([b, { ...a, sortOrder: 1 }, c].map((m, i) => ({ ...m, sortOrder: i })));
    render(<Harness initial={[a, b, c]} />);
    expect(titles()).toEqual(["Campeão", "Estreia", "Final"]);

    const firstRow = screen.getAllByRole("listitem")[0];
    fireEvent.click(within(firstRow).getByRole("button", { name: "Mover para baixo" }));

    await waitFor(() => expect(titles()).toEqual(["Estreia", "Campeão", "Final"]));
    expect(adminFetch).toHaveBeenCalledTimes(1);
    expect(adminFetch).toHaveBeenCalledWith("/api/admin/people/p1/milestones/reorder", {
      method: "PUT",
      body: JSON.stringify({
        items: [
          { id: "b", sortOrder: 0 },
          { id: "a", sortOrder: 1 },
          { id: "c", sortOrder: 2 },
        ],
      }),
    });
  });

  it("keeps the order the API returns even when it goes against the year", async () => {
    const old = ms("old", 2005, "Antigo", 0);
    const recent = ms("recent", 2024, "Recente", 1);
    adminFetch.mockResolvedValueOnce([
      { ...recent, sortOrder: 0 },
      { ...old, sortOrder: 1 },
    ]);
    render(<Harness initial={[old, recent]} />);
    fireEvent.click(within(screen.getAllByRole("listitem")[1]).getByRole("button", { name: "Mover para cima" }));
    await waitFor(() => expect(titles()).toEqual(["Recente", "Antigo"]));
  });

  it("goes back to the previous order when the API refuses the reorder", async () => {
    const a = ms("a", 2024, "Campeão", 0);
    const b = ms("b", 2010, "Estreia", 1);
    adminFetch.mockRejectedValueOnce(new Error("falhou"));
    render(<Harness initial={[a, b]} />);
    fireEvent.click(within(screen.getAllByRole("listitem")[0]).getByRole("button", { name: "Mover para baixo" }));
    await waitFor(() => expect(run).toHaveBeenCalled());
    await waitFor(() => expect(titles()).toEqual(["Campeão", "Estreia"]));
  });

  it("a new marco is placed where the API puts it (reloads the list after creating)", async () => {
    const a = ms("a", 2024, "Campeão", 0);
    const b = ms("b", 2010, "Estreia", 1);
    const created = ms("n", 2018, "Novo", 1);
    adminFetch
      .mockResolvedValueOnce(created)
      .mockResolvedValueOnce([a, created, { ...b, sortOrder: 2 }]);
    render(<Harness initial={[a, b]} />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar marco" }));
    fireEvent.change(screen.getByLabelText(/Ano/), { target: { value: "2018" } });
    fireEvent.change(screen.getByLabelText(/Título/), { target: { value: "Novo" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Adicionar marco" }).at(-1) as HTMLElement);
    await waitFor(() => expect(titles()).toEqual(["Campeão", "Novo", "Estreia"]));
    expect(adminFetch).toHaveBeenNthCalledWith(
      2,
      "/api/admin/people/p1/milestones",
    );
  });

  it("if the reload after creating fails, the new marco is still added at the end", async () => {
    const a = ms("a", 2024, "Campeão", 0);
    const created = ms("n", 2018, "Novo", 1);
    adminFetch.mockResolvedValueOnce(created).mockRejectedValueOnce(new Error("rede"));
    render(<Harness initial={[a]} />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar marco" }));
    fireEvent.change(screen.getByLabelText(/Ano/), { target: { value: "2018" } });
    fireEvent.change(screen.getByLabelText(/Título/), { target: { value: "Novo" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Adicionar marco" }).at(-1) as HTMLElement);
    await waitFor(() => expect(titles()).toEqual(["Campeão", "Novo"]));
  });
});
describe("PersonMilestonesEditor: variante de atleta", () => {
  function AthleteHarness({ initial }: { initial: PersonMilestone[] }) {
    const [items, setItems] = useState(initial);
    return (
      <PersonMilestonesEditor
        personId="f1"
        items={items}
        onItemsChange={setItems}
        saving={false}
        run={run as never}
        variant="athlete"
      />
    );
  }

  it("shows the athlete heading, the optional badge, the hint and the dashed empty state", () => {
    render(<AthleteHarness initial={[]} />);
    expect(screen.getByRole("heading", { name: /Percurso \/ Linha temporal/ }).textContent).toContain(
      "Opcional",
    );
    expect(screen.getByTestId("people-percurso-hint").textContent).toBe(
      "Mostrado no perfil público do atleta, em /lutadores, por ordem cronológica.",
    );
    const empty = screen.getByTestId("people-percurso-empty");
    expect(empty.className).toContain("border-dashed");
    expect(within(empty).getByText("Ainda sem marcos registados")).toBeTruthy();
    expect(
      within(empty).getByText(/Se ficar vazio, o perfil público não mostra esta secção\./),
    ).toBeTruthy();
    // A single way to start: the empty-state button (no second one in the header).
    expect(screen.getAllByRole("button", { name: "Adicionar marco" })).toHaveLength(1);
  });

  it("uses the athlete labels, limits and a live counter in the form", () => {
    render(<AthleteHarness initial={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar marco" }));
    const title = screen.getByLabelText(/Marco \/ Competição/) as HTMLInputElement;
    expect(title.maxLength).toBe(120);
    expect(screen.getByTestId("people-ms-title-count").textContent).toBe("0 / 120");
    fireEvent.change(title, { target: { value: "Campeonato Nacional" } });
    expect(screen.getByTestId("people-ms-title-count").textContent).toBe("19 / 120");
    const detail = screen.getByLabelText("Resultado ou nota (opcional)") as HTMLInputElement;
    expect(detail.tagName).toBe("INPUT");
    expect(detail.maxLength).toBe(200);
    expect(screen.getByLabelText("Destacar no perfil")).toBeTruthy();
    expect(screen.queryByLabelText("Título")).toBeNull();
    expect(screen.queryByLabelText("Detalhe")).toBeNull();
  });

  it("saves a new athlete milestone through the same routes", async () => {
    const saved = { ...ms("n1", 2024, "Campeã nacional", 0), detail: "−57 kg", highlight: true };
    adminFetch.mockResolvedValueOnce(saved).mockResolvedValueOnce([saved]);
    render(<AthleteHarness initial={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar marco" }));
    fireEvent.change(screen.getByLabelText(/Ano/), { target: { value: "2024" } });
    fireEvent.change(screen.getByLabelText(/Marco \/ Competição/), {
      target: { value: "Campeã nacional" },
    });
    fireEvent.change(screen.getByLabelText("Resultado ou nota (opcional)"), {
      target: { value: "−57 kg" },
    });
    fireEvent.click(screen.getByLabelText("Destacar no perfil"));
    fireEvent.click(screen.getAllByRole("button", { name: "Adicionar marco" }).at(-1)!);
    await waitFor(() => expect(screen.getByText(/Campeã nacional/)).toBeTruthy());
    expect(adminFetch).toHaveBeenNthCalledWith(1, "/api/admin/people/f1/milestones", {
      method: "POST",
      body: JSON.stringify({ year: 2024, title: "Campeã nacional", detail: "−57 kg", highlight: true }),
    });
  });

  it("asks for the marco when the title is empty", async () => {
    render(<AthleteHarness initial={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar marco" }));
    fireEvent.change(screen.getByLabelText(/Ano/), { target: { value: "2024" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Adicionar marco" }).at(-1)!);
    expect(await screen.findByText("Indica o marco ou a competição.")).toBeTruthy();
    expect(adminFetch).not.toHaveBeenCalled();
  });

  it("coach variant keeps its labels", () => {
    render(<Harness initial={[]} />);
    expect(screen.getByRole("heading", { name: "Percurso" })).toBeTruthy();
    expect(screen.getByText("Ainda não há marcos no percurso.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar marco" }));
    expect(screen.getByLabelText(/Título/)).toBeTruthy();
    expect(screen.getByLabelText("Detalhe").tagName).toBe("TEXTAREA");
    expect(screen.getByLabelText("Destaque")).toBeTruthy();
    expect(screen.queryByTestId("people-ms-title-count")).toBeNull();
  });
});
