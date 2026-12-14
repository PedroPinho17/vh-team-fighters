"use client";

import Link from "next/link";
import { ResponsiveTable } from "@/components/admin/responsive-table";
import { Button } from "@/components/ui/button";
import type { AssistantTable } from "@/lib/assistant";
import {
  deriveAssistantChart,
  deriveAssistantKpis,
  deriveSqlChart,
  downloadAssistantCsv,
  formatAssistantCell,
  localizeAssistantHeader,
  visibleAssistantColumns,
  type AssistantCellTone,
  type AssistantChart,
  type AssistantDisplayCell,
} from "@/lib/admin-assistant-format";

const PILL_CLASS: Record<AssistantCellTone, string> = {
  neutral: "border-line-strong bg-ink/60 text-cream/85",
  success: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200",
  warning: "border-amber-500/40 bg-amber-500/15 text-amber-100",
  danger: "border-accent/50 bg-accent/15 text-accent",
  info: "border-orange-400/40 bg-orange-400/15 text-orange-100",
  muted: "border-line bg-panel text-muted",
};

function renderCell(cell: AssistantDisplayCell) {
  if (cell.kind === "pill") {
    return (
      <span
        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium tracking-wide ${PILL_CLASS[cell.tone]}`}
      >
        {cell.text}
      </span>
    );
  }
  if (cell.kind === "link") {
    return (
      <Link
        href={cell.href}
        className="font-medium text-cream underline decoration-accent/50 underline-offset-2 transition hover:text-accent hover:decoration-accent"
      >
        {cell.text}
      </Link>
    );
  }
  return <span>{cell.text}</span>;
}

function AssistantMiniChart({ chart }: { chart: AssistantChart }) {
  const max = Math.max(...chart.bars.map((b) => b.value), 1);
  const barW = 28;
  const gap = 14;
  const padX = 8;
  const padTop = 18;
  const chartH = 88;
  const labelH = 36;
  const width = padX * 2 + chart.bars.length * barW + Math.max(0, chart.bars.length - 1) * gap;
  const height = padTop + chartH + labelH;

  return (
    <div className="overflow-x-auto rounded-md border border-line bg-ink/40 px-3 py-3">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-muted">
        Visão rápida
      </p>
      <svg
        role="img"
        aria-label={chart.title}
        viewBox={`0 0 ${width} ${height}`}
        className="mx-auto h-auto max-h-40 w-full max-w-full"
        preserveAspectRatio="xMidYMid meet"
      >
        {chart.bars.map((bar, i) => {
          const h = Math.max(4, (bar.value / max) * chartH);
          const x = padX + i * (barW + gap);
          const y = padTop + chartH - h;
          return (
            <g key={`${bar.label}-${i}`}>
              <rect
                x={x}
                y={y}
                width={barW}
                height={h}
                rx={4}
                className="fill-accent/85"
              />
              <text
                x={x + barW / 2}
                y={y - 6}
                textAnchor="middle"
                className="fill-cream/80"
                style={{ fontSize: 9 }}
              >
                {bar.display}
              </text>
              <text
                x={x + barW / 2}
                y={padTop + chartH + 14}
                textAnchor="middle"
                className="fill-muted"
                style={{ fontSize: 9 }}
              >
                {bar.label.length > 10 ? `${bar.label.slice(0, 9)}…` : bar.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * `embedded`: the reply shows «Exportar CSV» and the query in its own action row and
 * «Como cheguei a esta resposta», so the card leaves them out.
 */
export function AssistantTableCard({ table, embedded = false }: { table: AssistantTable; embedded?: boolean }) {
  const columns = visibleAssistantColumns(table.columns);
  const kpis = deriveAssistantKpis(table);
  const chart = deriveAssistantChart(table) ?? deriveSqlChart(table);

  return (
    <div className="mt-4 space-y-3 rounded-md border border-line-strong/80 bg-ink/30 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">{table.title}</p>
        {embedded ? null : (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => downloadAssistantCsv(table)}
        >
          Exportar CSV
        </Button>
        )}
      </div>

      {kpis.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {kpis.map((kpi) => (
            <span
              key={`${kpi.label}-${kpi.value}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-panel px-2.5 py-1 text-[11px] text-cream/85"
            >
              <span className="text-muted">{kpi.label}</span>
              <span className="font-semibold tabular-nums text-cream">{kpi.value}</span>
            </span>
          ))}
        </div>
      )}

      {chart ? <AssistantMiniChart chart={chart} /> : null}

      <ResponsiveTable
        label={table.title}
        rows={table.rows.map((row, index) => ({ row, index }))}
        rowKey={(r) => String(r.index)}
        minTableWidth={480}
        columns={columns.map((col, colIndex) => ({
          key: col,
          header: localizeAssistantHeader(col),
          card: colIndex === 0 ? ("title" as const) : ("field" as const),
          className: "whitespace-nowrap",
          cell: (r: { row: AssistantTable["rows"][number] }) =>
            renderCell(formatAssistantCell(col, r.row[col], r.row)),
        }))}
        empty={
          <p className="rounded-lg border border-line bg-panel px-3 py-6 text-center text-muted">
            {table.sql ? "A consulta não encontrou nenhum registo." : "Sem linhas."}
          </p>
        }
      />

      {table.truncated ? (
        <p className="text-xs text-muted">
          Há mais resultados do que os {table.rows.length} mostrados. Faz uma pergunta mais concreta para ver o resto.
        </p>
      ) : null}

      {table.sql && !embedded ? (
        <details className="group rounded-md border border-line bg-ink/40">
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-xs font-semibold uppercase tracking-widest text-muted hover:text-cream">
            Ver SQL usado
          </summary>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words border-t border-line px-3 py-2 font-mono text-xs text-cream/80">
            {table.sql}
          </pre>
        </details>
      ) : null}
    </div>
  );
}
