/** @vitest-environment jsdom */

import { useState } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ResponsiveTable, type ResponsiveColumn, type TableSort } from "./responsive-table";

afterEach(() => {
  cleanup();
});

type Row = { id: string; name: string; status: string; plan: string; debt: string };

const ROWS: Row[] = [
  { id: "a", name: "Maria Albuquerque", status: "Ativo", plan: "Adultos", debt: "35,00 €" },
  { id: "b", name: "João Silva", status: "Suspenso", plan: "Juniores", debt: "—" },
];

const COLUMNS: ResponsiveColumn<Row>[] = [
  { key: "name", header: "Nome", card: "title", cell: (r) => r.name, sortable: true },
  { key: "status", header: "Estado", card: "badge", cell: (r) => <span data-testid={`badge-${r.id}`}>{r.status}</span> },
  { key: "plan", header: "Plano", cell: (r) => r.plan },
  { key: "debt", header: "Em dívida", cell: (r) => r.debt, sortable: true },
  { key: "internal", header: "Interno", card: "hidden", cell: () => "só na tabela" },
];

function layouts(container: HTMLElement) {
  const table = container.querySelector<HTMLElement>('[data-layout="table"]');
  const cards = container.querySelector<HTMLElement>('[data-layout="cards"]');
  if (!table || !cards) throw new Error("both layouts must render");
  return { table, cards };
}

describe("ResponsiveTable", () => {
  it("renders the full table from md up and the cards below md", () => {
    const { container } = render(
      <ResponsiveTable label="Atletas" rows={ROWS} rowKey={(r) => r.id} columns={COLUMNS} />,
    );
    const { table, cards } = layouts(container);
    // CSS decides which one shows: table hidden under md, cards hidden from md.
    expect(table.className).toMatch(/(^|\s)hidden(\s|$)/);
    expect(table.className).toContain("md:block");
    expect(cards.className).toContain("md:hidden");
    expect(within(table).getByRole("table", { name: "Atletas" })).toBeTruthy();
    expect(within(table).getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Nome",
      "Estado",
      "Plano",
      "Em dívida",
      "Interno",
    ]);
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(cards).getByRole("list", { name: "Atletas" })).toBeTruthy();
    expect(within(cards).getAllByRole("listitem")).toHaveLength(2);
  });

  it("switches at lg when asked", () => {
    const { container } = render(
      <ResponsiveTable label="Inscrições" rows={ROWS} rowKey={(r) => r.id} columns={COLUMNS} breakpoint="lg" />,
    );
    const { table, cards } = layouts(container);
    expect(table.className).toContain("lg:block");
    expect(cards.className).toContain("lg:hidden");
  });

  it("switches at xl when asked (wide tables next to the sidebar)", () => {
    const { container } = render(
      <ResponsiveTable label="Atletas" rows={ROWS} rowKey={(r) => r.id} columns={COLUMNS} breakpoint="xl" />,
    );
    const { table, cards } = layouts(container);
    expect(table.className).toContain("xl:block");
    expect(cards.className).toContain("xl:hidden");
  });

  it.each([
    "src/components/admin/members-grid.tsx",
    "src/app/admin/(panel)/pagamentos/page.tsx",
  ])("%s keeps cards up to 1280 px (breakpoint xl)", async (file) => {
    const { readFeatureSource } = await import("@/test-support/feature-source");
    const { resolve } = await import("node:path");
    const src = readFeatureSource(resolve(__dirname, "../../..", file));
    expect(src).toMatch(/<ResponsiveTable\s+breakpoint="xl"/);
  });

  it("puts the key fields in each card: title, status and labelled values, not table-only columns", () => {
    const { container } = render(
      <ResponsiveTable label="Atletas" rows={ROWS} rowKey={(r) => r.id} columns={COLUMNS} />,
    );
    const card = within(layouts(container).cards).getAllByRole("listitem")[0];
    expect(within(card).getByText("Maria Albuquerque")).toBeTruthy();
    expect(within(card).getByTestId("badge-a").textContent).toBe("Ativo");
    const terms = within(card).getAllByRole("term").map((dt) => dt.textContent);
    expect(terms).toEqual(["Plano", "Em dívida"]);
    expect(within(card).getByText("35,00 €")).toBeTruthy();
    expect(within(card).queryByText("só na tabela")).toBeNull();
  });

  it("keeps the row actions reachable in both layouts", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const { container } = render(
      <ResponsiveTable
        label="Atletas"
        rows={ROWS}
        rowKey={(r) => r.id}
        columns={COLUMNS}
        actions={(r) => (
          <>
            <button type="button" onClick={() => onEdit(r.id)}>
              Editar
            </button>
            <button type="button">Detalhe</button>
          </>
        )}
      />,
    );
    const { table, cards } = layouts(container);
    expect(within(table).getByRole("columnheader", { name: "Ações" })).toBeTruthy();
    await user.click(within(table).getAllByRole("button", { name: "Editar" })[1]);
    const secondCard = within(cards).getAllByRole("listitem")[1];
    await user.click(within(secondCard).getByRole("button", { name: "Editar" }));
    expect(onEdit.mock.calls).toEqual([["b"], ["b"]]);
    // Card actions are full-width buttons (two per row, wrapping).
    const actionBar = within(secondCard).getByRole("button", { name: "Detalhe" }).parentElement!;
    expect(actionBar.className).toContain("[&>*]:flex-1");
  });

  it("pins the actions column on the right when the table can scroll sideways", () => {
    const actions = () => <button type="button">Editar</button>;
    const { container, rerender } = render(
      <ResponsiveTable label="Atletas" rows={ROWS} rowKey={(r) => r.id} columns={COLUMNS} actions={actions} minTableWidth={720} />,
    );
    const cell = container.querySelector<HTMLElement>("td[data-actions]")!;
    expect(cell.className).toContain("sticky right-0");
    expect(container.querySelector("table")!.style.minWidth).toBe("720px");
    rerender(<ResponsiveTable label="Atletas" rows={ROWS} rowKey={(r) => r.id} columns={COLUMNS} actions={actions} />);
    expect(container.querySelector<HTMLElement>("td[data-actions]")!.className).not.toContain("sticky");
  });

  it("scrolls a focused control out from under the pinned actions column", () => {
    const columns: ResponsiveColumn<Row>[] = [
      { key: "name", header: "Nome", cell: (r) => <a href={`#${r.id}`}>{r.name}</a> },
    ];
    const { container } = render(
      <ResponsiveTable
        label="Atletas"
        rows={ROWS}
        rowKey={(r) => r.id}
        columns={columns}
        minTableWidth={720}
        onSelect={() => undefined}
        actions={() => <button type="button">Editar</button>}
      />,
    );
    const box = layouts(container).table;
    const link = within(box).getByRole("link", { name: "Maria Albuquerque" });
    const pinned = link.closest("tr")!.querySelector<HTMLElement>("[data-actions]")!;
    const rect = (left: number, right: number) => ({ left, right }) as DOMRect;
    vi.spyOn(link, "getBoundingClientRect").mockReturnValue(rect(500, 620));
    vi.spyOn(pinned, "getBoundingClientRect").mockReturnValue(rect(600, 700));

    fireEvent.focus(link);
    expect(box.scrollLeft).toBe(28);

    // Actions themselves and the selectable row (focus outline spans it) do not scroll.
    box.scrollLeft = 0;
    fireEvent.focus(within(pinned).getByRole("button", { name: "Editar" }));
    fireEvent.focus(link.closest("tr")!);
    expect(box.scrollLeft).toBe(0);
  });

  it("shows the empty state instead of both layouts when there are no rows", () => {
    const { container } = render(
      <ResponsiveTable
        label="Atletas"
        rows={[]}
        rowKey={(r: Row) => r.id}
        columns={COLUMNS}
        empty={<p>Sem registos.</p>}
      />,
    );
    expect(screen.getByText("Sem registos.")).toBeTruthy();
    expect(container.querySelector('[data-layout="table"]')).toBeNull();
    expect(container.querySelector('[data-layout="cards"]')).toBeNull();
  });

  it("selects a row by click, Enter or the card button", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [selected, setSelected] = useState<string | null>(null);
      return (
        <>
          <ResponsiveTable
            label="Inscrições"
            rows={ROWS}
            rowKey={(r) => r.id}
            columns={COLUMNS}
            onSelect={(r) => setSelected(r.id)}
            isSelected={(r) => r.id === selected}
            selectLabel="Ver inscrição"
          />
          <output>{selected ?? "nenhuma"}</output>
        </>
      );
    }
    const { container } = render(<Harness />);
    const { table, cards } = layouts(container);
    const rows = within(table).getAllByRole("row").slice(1);
    await user.click(rows[1]);
    expect(screen.getByRole("status").textContent).toBe("b");
    expect(rows[1].getAttribute("aria-selected")).toBe("true");
    rows[0].focus();
    fireEvent.keyDown(rows[0], { key: "Enter" });
    expect(screen.getByRole("status").textContent).toBe("a");
    await user.click(within(cards).getAllByRole("button", { name: "Ver inscrição" })[1]);
    expect(screen.getByRole("status").textContent).toBe("b");
    expect(within(cards).getAllByRole("listitem")[1].getAttribute("aria-current")).toBe("true");
  });

  it("sorts from the table headers and from the card sort menu", async () => {
    const user = userEvent.setup();
    const changes: TableSort[] = [];
    function Harness() {
      const [sort, setSort] = useState<TableSort | null>({ key: "name", direction: "asc" });
      return (
        <ResponsiveTable
          label="Atletas"
          rows={ROWS}
          rowKey={(r) => r.id}
          columns={COLUMNS}
          sort={sort}
          onSortChange={(next) => {
            changes.push(next);
            setSort(next);
          }}
        />
      );
    }
    const { container } = render(<Harness />);
    const { table, cards } = layouts(container);
    const nameHeader = within(table).getByRole("columnheader", { name: /Nome/ });
    expect(nameHeader.getAttribute("aria-sort")).toBe("ascending");
    await user.click(within(nameHeader).getByRole("button"));
    expect(changes.at(-1)).toEqual({ key: "name", direction: "desc" });
    expect(nameHeader.getAttribute("aria-sort")).toBe("descending");
    expect(within(table).getByRole("columnheader", { name: "Plano" }).getAttribute("aria-sort")).toBeNull();

    await user.selectOptions(within(cards).getByLabelText("Ordenar por"), "debt:asc");
    expect(changes.at(-1)).toEqual({ key: "debt", direction: "asc" });
  });
});
