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