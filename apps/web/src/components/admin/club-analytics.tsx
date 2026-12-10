"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import {
  analyticsPath,
  formatDelta,
  formatEuroKpi,
  formatRate,
  formatSharePercent,
  hasAnalyticsData,
  shortMonthLabel,
  type AnalyticsMonths,
  type ClubAnalytics,
} from "@/lib/club-analytics";

function KpiCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-lg border border-line bg-panel px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-cream">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

function ChartEmpty({ label }: { label: string }) {
  return (
    <p className="flex h-40 items-center justify-center text-sm text-muted" role="status">
      {label}
    </p>
  );
}

function GrowthBars({ data }: { data: ClubAnalytics["athleteGrowth"] }) {
  const max = Math.max(1, ...data.map((p) => Math.max(p.newAthletes, p.activeCumulative)));
  if (!data.some((p) => p.newAthletes > 0 || p.activeCumulative > 0)) {
    return <ChartEmpty label="Ainda não há entradas de atletas neste período." />;
  }
  return (
    <div className="space-y-3" role="img" aria-label="Crescimento mensal de atletas">
      <ul className="flex h-44 items-end gap-1.5 sm:gap-2">
        {data.map((p) => {
          const newH = Math.round((p.newAthletes / max) * 100);
          const cumH = Math.round((p.activeCumulative / max) * 100);
          const title = `${shortMonthLabel(p.period)}: ${p.newAthletes} novos, ${p.activeCumulative} ativos`;
          return (
            <li key={p.period} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <div className="relative flex h-36 w-full items-end justify-center gap-0.5" title={title}>
                <span
                  className="w-[45%] rounded-t bg-accent/40"
                  style={{ height: `${Math.max(p.activeCumulative > 0 ? 4 : 0, cumH)}%` }}
                  aria-hidden
                />
                <span
                  className="w-[45%] rounded-t bg-accent"
                  style={{ height: `${Math.max(p.newAthletes > 0 ? 4 : 0, newH)}%` }}
                  aria-hidden
                />
              </div>
              <span className="truncate text-[10px] uppercase text-muted">{shortMonthLabel(p.period)}</span>
              <span className="sr-only">{title}</span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted">
        Barras claras: ativos acumulados. Barras fortes: novos no mês.
      </p>
    </div>
  );
}

function RevenueBars({ data }: { data: ClubAnalytics["revenueBreakdown"] }) {
  const max = Math.max(
    1,
    ...data.map((p) => p.paidCents + p.pendingCents + p.overdueCents),
  );
  if (!data.some((p) => p.paidCents + p.pendingCents + p.overdueCents > 0)) {
    return <ChartEmpty label="Ainda não há pagamentos neste período." />;
  }
  return (
    <div className="space-y-3" role="img" aria-label="Receita mensal por estado">
      <ul className="flex h-44 items-end gap-1.5 sm:gap-2">
        {data.map((p) => {
          const total = p.paidCents + p.pendingCents + p.overdueCents;
          const h = Math.round((total / max) * 100);
          const paidPct = total ? (p.paidCents / total) * 100 : 0;
          const pendingPct = total ? (p.pendingCents / total) * 100 : 0;
          const overduePct = total ? (p.overdueCents / total) * 100 : 0;
          const title = `${shortMonthLabel(p.period)}: pago ${formatEuroKpi(p.paidCents)}, pendente ${formatEuroKpi(p.pendingCents)}, em atraso ${formatEuroKpi(p.overdueCents)}`;
          return (
            <li key={p.period} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <div
                className="flex h-36 w-full flex-col justify-end"
                title={title}
              >
                <div
                  className="mx-auto flex w-[70%] flex-col-reverse overflow-hidden rounded-t"
                  style={{ height: `${Math.max(total > 0 ? 4 : 0, h)}%` }}
                >
                  <span className="bg-accent" style={{ height: `${paidPct}%` }} aria-hidden />
                  <span className="bg-amber-500/70" style={{ height: `${pendingPct}%` }} aria-hidden />
                  <span className="bg-rose-500/80" style={{ height: `${overduePct}%` }} aria-hidden />
                </div>
              </div>
              <span className="truncate text-[10px] uppercase text-muted">{shortMonthLabel(p.period)}</span>
              <span className="sr-only">{title}</span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted">
        Verde: pago. Âmbar: pendente. Vermelho: em atraso.
      </p>
    </div>
  );
}

function ModalityBars({ data }: { data: ClubAnalytics["athletesByModality"] }) {
  if (!data.length) {
    return <ChartEmpty label="Ainda não há atletas ativos por modalidade." />;
  }
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <ul className="space-y-2" aria-label="Atletas por modalidade">
      {data.map((row) => (
        <li key={row.name} className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-cream">{row.name}</span>
            <span className="shrink-0 tabular-nums text-muted">
              {row.count} ({formatSharePercent(row.percent)})
            </span>
          </div>
          <div
            className="h-2 overflow-hidden rounded bg-panel-2"
            role="meter"
            aria-valuenow={row.count}
            aria-valuemin={0}
            aria-valuemax={max}
            aria-label={`${row.name}: ${row.count} atletas`}
          >
            <div
              className="h-full rounded bg-accent"
              style={{ width: `${Math.max(4, (row.count / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function RetentionBlock({ data }: { data: ClubAnalytics["retention"] }) {
  const statusTotal = data.active + data.inactive + data.suspended;
  const enrollTotal = data.enrollmentsConverted + data.enrollmentsPending;
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <div>
        <h3 className="text-sm font-medium text-cream">Estado dos atletas</h3>
        {statusTotal === 0 ? (
          <ChartEmpty label="Ainda não há atletas registados." />
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            <li className="flex justify-between gap-3">
              <span className="text-muted">Ativos</span>
              <span className="tabular-nums text-cream">{data.active}</span>
            </li>
            <li className="flex justify-between gap-3">
              <span className="text-muted">Suspensos</span>
              <span className="tabular-nums text-cream">{data.suspended}</span>
            </li>
            <li className="flex justify-between gap-3">
              <span className="text-muted">Inativos</span>
              <span className="tabular-nums text-cream">{data.inactive}</span>
            </li>
          </ul>
        )}
      </div>
      <div>
        <h3 className="text-sm font-medium text-cream">Pedidos de inscrição</h3>
        {enrollTotal === 0 ? (
          <ChartEmpty label="Ainda não há pedidos de inscrição." />
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            <li className="flex justify-between gap-3">
              <span className="text-muted">Convertidos em atletas</span>
              <span className="tabular-nums text-cream">{data.enrollmentsConverted}</span>
            </li>
            <li className="flex justify-between gap-3">
              <span className="text-muted">Ainda por tratar</span>
              <span className="tabular-nums text-cream">{data.enrollmentsPending}</span>
            </li>
          </ul>
        )}
      </div>
    </div>
  );
}

function AnalyticsSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="A carregar estatísticas">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-lg border border-line bg-panel-2" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-64 animate-pulse rounded-lg border border-line bg-panel-2" />
        <div className="h-64 animate-pulse rounded-lg border border-line bg-panel-2" />
      </div>
    </div>
  );
}

export function ClubAnalyticsPanel() {
  const [months, setMonths] = useState<AnalyticsMonths>(12);
  const [data, setData] = useState<ClubAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (window: AnalyticsMonths) => {
    setLoading(true);
    setError("");
    try {
      const next = await adminFetch<ClubAnalytics>(analyticsPath(window));
      setData(next);
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : "Não foi possível carregar as estatísticas.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(months);
  }, [load, months]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-cream">Estatísticas</h1>
          <p className="mt-1 text-sm text-muted">
            Crescimento do clube, receita e retenção num só lugar.
          </p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Período">
          {([6, 12] as const).map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={months === value ? "default" : "outline"}
              className={months === value ? undefined : "border-line-strong text-cream"}
              aria-pressed={months === value}
              onClick={() => setMonths(value)}
            >
              Últimos {value} meses
            </Button>
          ))}
        </div>
      </div>

      {loading ? <AnalyticsSkeleton /> : null}

      {!loading && error ? (
        <div className="rounded-lg border border-line bg-panel px-4 py-6 text-center">
          <p className="text-sm text-cream">{error}</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-3 border-line-strong text-cream"
            onClick={() => void load(months)}
          >
            Tentar novamente
          </Button>
        </div>
      ) : null}

      {!loading && !error && data ? (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Atletas ativos"
              value={String(data.kpis.activeAthletes)}
              hint={`${formatDelta(data.kpis.activeAthletesDelta)} vs. mês anterior`}
            />
            <KpiCard
              label="Receita deste mês"
              value={formatEuroKpi(data.kpis.revenueCollectedCents)}
            />
            <KpiCard
              label="Pagamentos a tempo"
              value={formatRate(data.kpis.onTimePaymentRate)}
            />
            <KpiCard
              label="Em atraso"
              value={formatEuroKpi(data.kpis.pendingOverdueCents)}
            />
          </div>

          {!hasAnalyticsData(data) ? (
            <div className="rounded-lg border border-line bg-panel px-4 py-10 text-center text-sm text-muted">
              Ainda não há dados suficientes para mostrar estatísticas. Quando houver atletas e
              pagamentos, esta página preenche-se sozinha.
            </div>
          ) : (
            <>
              <div className="grid gap-4 lg:grid-cols-2">
                <section className="rounded-lg border border-line bg-panel p-4">
                  <h2 className="text-base font-medium text-cream">Crescimento de atletas</h2>
                  <p className="mt-1 text-xs text-muted">Novos por mês e tendência de ativos.</p>
                  <div className="mt-4">
                    <GrowthBars data={data.athleteGrowth} />
                  </div>
                </section>
                <section className="rounded-lg border border-line bg-panel p-4">
                  <h2 className="text-base font-medium text-cream">Receita mensal</h2>
                  <p className="mt-1 text-xs text-muted">Pago, pendente e em atraso por mês.</p>
                  <div className="mt-4">
                    <RevenueBars data={data.revenueBreakdown} />
                  </div>
                </section>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <section className="rounded-lg border border-line bg-panel p-4">
                  <h2 className="text-base font-medium text-cream">Atletas por modalidade</h2>
                  <p className="mt-1 text-xs text-muted">Contagem e peso relativo dos ativos.</p>
                  <div className="mt-4">
                    <ModalityBars data={data.athletesByModality} />
                  </div>
                </section>
                <section className="rounded-lg border border-line bg-panel p-4">
                  <h2 className="text-base font-medium text-cream">Retenção e pedidos</h2>
                  <p className="mt-1 text-xs text-muted">
                    Estado dos atletas e conversão dos pedidos do site.
                  </p>
                  <div className="mt-4">
                    <RetentionBlock data={data.retention} />
                  </div>
                </section>
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
