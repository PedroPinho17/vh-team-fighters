/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AssistantTableCard } from "./assistant-table-card";
import type { AssistantTable } from "@/lib/assistant";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: React.ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const table: AssistantTable = {
  title: "Pagamentos 2026-03",
  columns: ["Nome", "Estado", "Valor (€)"],
  rows: [
    {
      Nome: "Ana Silva",
      Estado: "PAID",
      "Valor (€)": "35,00",
      _registo: "mem-1",
    },
    {
      Nome: "Bruno",
      Estado: "OVERDUE",
      "Valor (€)": "40,00",
      _registo: "mem-2",
    },
  ],
};

describe("AssistantTableCard", () => {
  it("shows KPI pills, localized status, athlete deep-link and export control", () => {
    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:x"),
      revokeObjectURL: vi.fn(),
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<AssistantTableCard table={table} />);

    expect(screen.getByText("Pagamentos 2026-03")).toBeTruthy();
    expect(screen.getByText("Registos")).toBeTruthy();
    expect(screen.getAllByText("Pago").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Em atraso").length).toBeGreaterThan(0);
    expect(screen.queryByText("PAID")).toBeNull();
    expect(screen.queryByText(/ferramentas/i)).toBeNull();

    const athlete = screen.getAllByRole("link", { name: "Ana Silva" })[0]!;
    expect(athlete.getAttribute("href")).toBe("/admin/atletas?registo=mem-1");

    fireEvent.click(screen.getByRole("button", { name: "Exportar CSV" }));
    expect(clickSpy).toHaveBeenCalled();
  });

  it("renders a mini chart for revenue breakdowns", () => {
    render(
      <AssistantTableCard
        table={{
          title: "Receitas",
          columns: ["Mês", "Pagamentos", "Total (€)"],
          rows: [
            { Mês: "2026-01", Pagamentos: 4, "Total (€)": "100,00" },
            { Mês: "2026-02", Pagamentos: 6, "Total (€)": "150,00" },
          ],
        }}
      />,
    );
    expect(screen.getByText("Visão rápida")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Receitas" })).toBeTruthy();
  });
});

describe("AssistantTableCard with a free question (SQL)", () => {
  const sqlTable: AssistantTable = {
    title: "Atletas por modalidade",
    columns: ["modalidade", "atletas"],
    rows: [
      { modalidade: "Muay Thai", atletas: 12 },
      { modalidade: "Boxe", atletas: 7 },
    ],
    sql: "SELECT modalidade, count(*) AS atletas FROM atletas GROUP BY 1",
    truncated: true,
  };

  it("shows the query behind it collapsed, the truncation note and a chart", () => {
    const { container } = render(<AssistantTableCard table={sqlTable} />);
    const details = container.querySelector("details")!;
    expect(details.open).toBe(false);
    expect(screen.getByText("Ver SQL usado")).toBeTruthy();
    expect(details.querySelector("pre")!.textContent).toBe(sqlTable.sql);
    expect(screen.getByText(/Há mais resultados do que os 2 mostrados/)).toBeTruthy();
    expect(container.querySelector('svg[role="img"]')).toBeTruthy();
  });

  it("says when the query found nothing", () => {
    render(<AssistantTableCard table={{ ...sqlTable, rows: [], truncated: false }} />);
    expect(screen.getAllByText("A consulta não encontrou nenhum registo.").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Há mais resultados/)).toBeNull();
  });
});
