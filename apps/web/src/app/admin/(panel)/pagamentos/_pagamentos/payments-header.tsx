"use client";

import Link from "next/link";
import { plural } from "@vh/shared";
import { Button } from "@/components/ui/button";
import { currentPeriodYear } from "@/lib/billing";
import { chargesExportDescriptor, formatEuroDisplay } from "@/lib/billing-ui";
import type { PagamentosState } from "./use-pagamentos";

/** Title, main actions, the page message and the summary cards. */
export function PaymentsHeader({ screen }: { screen: PagamentosState }) {
  const {
    period,
    status,
    overdueOnly,
    summary,
    openNew,
    access,
    setNotifyOpen,
    busy,
    msg,
    setModalError,
    setGenOpen,
    setGenPeriod,
    onExport,
    previewReminders,
  } = screen;
  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl">Pagamentos</h1>
          <p className="mt-2 text-sm text-muted">
            Cobranças, registo manual em 2 cliques, exportações e lembretes.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
          <Button type="button" size="sm" onClick={openNew}>
            Nova cobrança
          </Button>
          {access.membership && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setModalError("");
                setGenPeriod(currentPeriodYear());
                setGenOpen(true);
              }}
            >
              Gerar quotas
            </Button>
          )}
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => onExport("csv")}>
            {chargesExportDescriptor({ period, status, overdueOnly, format: "csv" }).label}
          </Button>
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => onExport("pdf")}>
            {chargesExportDescriptor({ period, status, overdueOnly, format: "pdf" }).label}
          </Button>
          {access.emailReminders && (
            <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={previewReminders}>
              Enviar lembretes por email
            </Button>
          )}
          <Button type="button" size="sm" variant="secondary" onClick={() => setNotifyOpen(true)}>
            Enviar notificação
          </Button>
          {access.payments && (
            <Link
              href="/admin/definicoes/pagamentos"
              className="inline-flex h-11 items-center justify-center rounded-md border border-line-strong bg-field px-3 text-xs font-semibold text-cream transition hover:bg-white/5 sm:pointer-fine:h-8"
            >
              Regras e preços
            </Link>
          )}
        </div>
      </div>

      {msg && <p className="text-sm text-cream/70">{msg}</p>}

      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total previsto", value: formatEuroDisplay(summary.totals.amountCents), hint: plural(summary.totals.count, "cobrança", "cobranças") },
            { label: "Pago", value: formatEuroDisplay(summary.totals.paidCents) },
            { label: "Pendente", value: formatEuroDisplay(summary.totals.outstandingCents) },
            {
              label: "Em atraso",
              value: formatEuroDisplay(summary.totals.overdueCents),
              hint: plural(summary.totals.overdueCount, "cobrança", "cobranças"),
              accent: true,
            },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className={`rounded-md border p-4 ${kpi.accent ? "border-accent/40 bg-accent/10" : "border-line bg-panel"}`}
            >
              <p className="text-xs uppercase tracking-widest text-muted">{kpi.label}</p>
              <p className="mt-2 font-display text-3xl text-cream">{kpi.value}</p>
              {kpi.hint && <p className="mt-1 text-xs text-muted">{kpi.hint}</p>}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
