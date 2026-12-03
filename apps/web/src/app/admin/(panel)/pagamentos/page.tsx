"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { formatCentsAsEuros } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  BillingAccessGate,
  ChargeStatusBadge,
  useBillingAccess,
} from "@/components/admin/billing-access";
import {
  adminDownload,
  currentPeriodMonth,
  currentPeriodYear,
  formatDatePt,
  type ChargeRow,
  type ChargeStatus,
  type PaymentMethod,
  type PlanKind,
  PAYMENT_METHOD_LABEL,
  PLAN_KIND_LABEL,
} from "@/lib/billing";
import {
  buildPaymentBody,
  chargesExportDescriptor,
  exportTruncatedMessage,
  formatEuroDisplay,
  isWhatsAppActionVisible,
  reminderQueueCount,
} from "@/lib/billing-ui";
import { Pager } from "@/components/admin/pager";

type ChargesList = { items: ChargeRow[]; total: number; page: number; limit: number };
type Summary = {
  period: string | null;
  kind: string | null;
  totals: {
    count: number;
    amountCents: number;
    paidCents: number;
    outstandingCents: number;
    overdueCount: number;
    overdueCents: number;
  };
};
type GenerateResult = { period: string; kind: PlanKind; created: number; skipped: number };
type ReminderResult = {
  dryRun: boolean;
  daysBeforeDue: number;
  beforeDue: number;
  overdue: number;
  enqueued: number;
  skippedAlreadySent: number;
  skippedNoEmail: number;
};
type PaymentRow = {
  id: string;
  amountCents: number;
  method: PaymentMethod;
  paidAt: string;
  reference?: string | null;
  notes?: string | null;
};

const METHODS = Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[];
const PAGE_SIZE = 50;

export default function AdminPagamentosPage() {
  const access = useBillingAccess({ requireEither: true });
  const [period, setPeriod] = useState(currentPeriodMonth());
  const [kind, setKind] = useState<"" | PlanKind>("");
  const [status, setStatus] = useState<"" | ChargeStatus>("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<ChargeRow[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  /** Error for the open modal, rendered inside it (the page message sits behind the overlay). */
  const [modalError, setModalError] = useState("");
  const [page, setPage] = useState(1);

  const [genOpen, setGenOpen] = useState(false);
  const [genKind, setGenKind] = useState<PlanKind>("TRAINING");
  const [genPeriod, setGenPeriod] = useState(currentPeriodMonth());

  const [payCharge, setPayCharge] = useState<ChargeRow | null>(null);
  const [payEuros, setPayEuros] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("CASH");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");

  const [waiveCharge, setWaiveCharge] = useState<ChargeRow | null>(null);
  const [waiveReason, setWaiveReason] = useState("");

  const [voidCharge, setVoidCharge] = useState<ChargeRow | null>(null);
  const [voidPayments, setVoidPayments] = useState<PaymentRow[]>([]);

  const [remindPreview, setRemindPreview] = useState<ReminderResult | null>(null);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (period.trim()) params.set("period", period.trim());
    if (kind) params.set("kind", kind);
    if (status) params.set("status", status);
    if (overdueOnly) params.set("overdueOnly", "true");
    if (search.trim()) params.set("search", search.trim());
    return params.toString();
  }, [period, kind, status, overdueOnly, search]);

  // Back to the first page whenever the filters change.
  useEffect(() => {
    setPage(1);
  }, [queryString]);

  const load = useCallback(async () => {
    const [list, sum] = await Promise.all([
      adminFetch<ChargesList>(
        `/api/admin/charges?${queryString}${queryString ? "&" : ""}page=${page}&limit=${PAGE_SIZE}`,
      ),
      adminFetch<Summary>(
        `/api/admin/charges/summary?${new URLSearchParams({
          ...(period.trim() ? { period: period.trim() } : {}),
          ...(kind ? { kind } : {}),
        }).toString()}`,
      ),
    ]);
    setItems(list.items);
    setTotal(list.total);
    setSummary(sum);
  }, [queryString, page, period, kind]);

  useEffect(() => {
    if (!access.ready || !access.roleOk) return;
    load().catch((err) => setMsg(err instanceof Error ? err.message : "Erro ao carregar."));
  }, [access.ready, access.roleOk, load]);

  useEffect(() => {
    if (!access.ready) return;
    if (access.payments) setGenKind("TRAINING");
    else if (access.membership) setGenKind("MEMBERSHIP");
  }, [access.ready, access.payments, access.membership]);

  async function onGenerate(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    setModalError("");
    try {
      const result = await adminFetch<GenerateResult>("/api/admin/charges/generate", {
        method: "POST",
        body: JSON.stringify({ period: genPeriod.trim(), kind: genKind }),
      });
      setMsg(
        `Período ${result.period}: ${result.created} criadas, ${result.skipped} ignoradas (já existiam ou plano incompatível).`,
      );
      setGenOpen(false);
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao gerar.");
    } finally {
      setBusy(false);
    }
  }

  async function onExport(format: "csv" | "pdf") {
    setBusy(true);
    setMsg("");
    const descriptor = chargesExportDescriptor({ period, status, overdueOnly, format });
    try {
      const params = new URLSearchParams(queryString);
      params.set("format", format);
      if (!status && !overdueOnly) params.set("status", "all");
      const { truncated } = await adminDownload(
        `/api/admin/charges/export?${params}`,
        descriptor.filename,
      );
      const warn = exportTruncatedMessage(truncated);
      setMsg(warn ?? `Exportação ${format.toUpperCase()} descarregada.`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro na exportação.");
    } finally {
      setBusy(false);
    }
  }

  async function previewReminders() {
    setBusy(true);
    setMsg("");
    try {
      const preview = await adminFetch<ReminderResult>("/api/admin/reminders/run", {
        method: "POST",
        body: JSON.stringify({ dryRun: true }),
      });
      setModalError("");
      setRemindPreview(preview);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro ao pré-visualizar lembretes.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmReminders() {
    setBusy(true);
    setMsg("");
    setModalError("");
    try {
      const result = await adminFetch<ReminderResult>("/api/admin/reminders/run", {
        method: "POST",
        body: JSON.stringify({ dryRun: false }),
      });
      setRemindPreview(null);
      setMsg(
        `Lembretes: ${result.enqueued} na fila · ${result.skippedAlreadySent} já enviados · ${result.skippedNoEmail} sem email.`,
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao enviar lembretes.");
    } finally {
      setBusy(false);
    }
  }

  function openPay(c: ChargeRow) {
    setModalError("");
    setPayCharge(c);
    setPayEuros(formatCentsAsEuros(c.remainingCents));
    setPayMethod("CASH");
    setPayRef("");
    setPayNotes("");
  }

  async function submitPay(e: FormEvent) {
    e.preventDefault();
    if (!payCharge) return;
    const body = buildPaymentBody({
      euros: payEuros,
      method: payMethod,
      remainingCents: payCharge.remainingCents,
      reference: payRef,
      notes: payNotes,
    });
    if (!body) {
      setModalError("Valor inválido. Indica um montante até ao em falta.");
      return;
    }
    setBusy(true);
    setMsg("");
    setModalError("");
    try {
      await adminFetch(`/api/admin/charges/${payCharge.id}/payments`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setPayCharge(null);
      setMsg("Pagamento registado.");
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao registar pagamento.");
    } finally {
      setBusy(false);
    }
  }

  async function submitWaive(e: FormEvent) {
    e.preventDefault();
    if (!waiveCharge) return;
    const reason = waiveReason.trim();
    if (!reason) {
      setModalError("Indica o motivo da isenção.");
      return;
    }
    setBusy(true);
    setMsg("");
    setModalError("");
    try {
      await adminFetch(`/api/admin/charges/${waiveCharge.id}/waive`, {
        method: "PATCH",
        body: JSON.stringify({ waivedReason: reason }),
      });
      setWaiveCharge(null);
      setWaiveReason("");
      setMsg("Cobrança isenta.");
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao isentar.");
    } finally {
      setBusy(false);
    }
  }

  async function openVoid(c: ChargeRow) {
    setBusy(true);
    setMsg("");
    try {
      const data = await adminFetch<{ items: PaymentRow[] }>(
        `/api/admin/payments?chargeId=${c.id}&limit=50`,
      );
      setModalError("");
      setVoidCharge(c);
      setVoidPayments(data.items ?? []);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro ao carregar pagamentos.");
    } finally {
      setBusy(false);
    }
  }

  async function voidPayment(id: string) {
    if (!confirm("Anular este pagamento? A ação fica registada na auditoria.")) return;
    setBusy(true);
    setMsg("");
    setModalError("");
    try {
      await adminFetch(`/api/admin/payments/${id}`, { method: "DELETE" });
      setMsg("Pagamento anulado.");
      setVoidCharge(null);
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao anular.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <BillingAccessGate access={access} title="Pagamentos">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-5xl">Pagamentos</h1>
            <p className="mt-2 text-sm text-muted">
              Cobranças, registo manual em 2 cliques, exportações e lembretes.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={() => {
                setModalError("");
                setGenOpen(true);
              }}
            >
              Gerar período
            </Button>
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
          </div>
        </div>

        {msg && <p className="text-sm text-cream/70">{msg}</p>}

        {summary && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Total previsto", value: formatEuroDisplay(summary.totals.amountCents), hint: `${summary.totals.count} cobranças` },
              { label: "Pago", value: formatEuroDisplay(summary.totals.paidCents) },
              { label: "Pendente", value: formatEuroDisplay(summary.totals.outstandingCents) },
              {
                label: "Em atraso",
                value: formatEuroDisplay(summary.totals.overdueCents),
                hint: `${summary.totals.overdueCount} cobranças`,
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

        <div className="grid gap-3 rounded-md border border-line bg-panel p-4 md:grid-cols-2 lg:grid-cols-6">
          <div className="space-y-1 lg:col-span-1">
            <Label className="text-cream/70">Período</Label>
            <Input
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              placeholder="YYYY-MM ou YYYY"
              className="border-line-strong bg-ink text-cream"
            />
            <div className="flex flex-wrap gap-1 pt-1">
              <button type="button" className="text-[11px] text-accent-bright" onClick={() => setPeriod(currentPeriodMonth())}>
                Mês atual
              </button>
              <button type="button" className="text-[11px] text-accent-bright" onClick={() => setPeriod(currentPeriodYear())}>
                Ano atual
              </button>
              <button type="button" className="text-[11px] text-accent-bright" onClick={() => setPeriod("")}>
                Todos
              </button>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-cream/70">Tipo</Label>
            <select
              className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
              value={kind}
              onChange={(e) => setKind(e.target.value as "" | PlanKind)}
            >
              <option value="">Todos</option>
              {access.payments && <option value="TRAINING">Mensalidades</option>}
              {access.membership && <option value="MEMBERSHIP">Quotas</option>}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-cream/70">Estado</Label>
            <select
              className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
              value={status}
              onChange={(e) => setStatus(e.target.value as "" | ChargeStatus)}
            >
              <option value="">Todos</option>
              <option value="PENDING">Pendente</option>
              <option value="PARTIAL">Parcial</option>
              <option value="PAID">Pago</option>
              <option value="WAIVED">Isento</option>
            </select>
          </div>
          <div className="space-y-1 lg:col-span-2">
            <Label className="text-cream/70">Pesquisar</Label>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nome, email, telefone, n.º sócio"
              className="border-line-strong bg-ink text-cream"
            />
          </div>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-cream/70">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => setOverdueOnly(e.target.checked)}
            />
            Só em atraso
          </label>
        </div>

        <div className="overflow-x-auto rounded-lg border border-line bg-panel text-cream">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead className="bg-panel-2 text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-3 py-2">Nome</th>
                <th className="px-3 py-2">Tipo</th>
                <th className="px-3 py-2">Plano</th>
                <th className="px-3 py-2">Período</th>
                <th className="px-3 py-2">Vencimento</th>
                <th className="px-3 py-2">Valor / Pago / Em falta</th>
                <th className="px-3 py-2">Estado</th>
                <th className="px-3 py-2 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {items.map((c) => (
                <tr key={c.id} className="border-t border-line align-top transition-colors hover:bg-row-hover">
                  <td className="px-3 py-3">
                    <p className="font-medium">{c.member?.fullName ?? "—"}</p>
                    {c.kind === "MEMBERSHIP" && c.member?.memberNumber && (
                      <p className="text-xs text-muted">N.º {c.member.memberNumber}</p>
                    )}
                  </td>
                  <td className="px-3 py-3">{PLAN_KIND_LABEL[c.kind]}</td>
                  <td className="px-3 py-3">{c.plan?.name ?? "—"}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{c.period}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{formatDatePt(c.dueDate)}</td>
                  <td className="px-3 py-3 whitespace-nowrap text-xs">
                    {formatCentsAsEuros(c.amountCents)} € / {formatCentsAsEuros(c.paidCents)} € /{" "}
                    <span className="font-semibold">{formatCentsAsEuros(c.remainingCents)} €</span>
                  </td>
                  <td className="px-3 py-3">
                    <ChargeStatusBadge status={c.status} isOverdue={c.isOverdue} />
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {(c.status === "PENDING" || c.status === "PARTIAL") && (
                        <Button type="button" size="sm" onClick={() => openPay(c)}>
                          Pagar
                        </Button>
                      )}
                      {c.paidCents === 0 && c.status !== "WAIVED" && c.status !== "PAID" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setModalError("");
                            setWaiveCharge(c);
                            setWaiveReason("");
                          }}
                        >
                          Isentar
                        </Button>
                      )}
                      {(c.status === "PAID" || c.status === "PARTIAL") && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => openVoid(c)}
                          aria-label="Anular pagamento"
                          title="Anular pagamento"
                        >
                          Anular
                        </Button>
                      )}
                      {isWhatsAppActionVisible(c) && c.whatsappUrl && (
                        <a
                          href={c.whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Avisar no WhatsApp"
                          title="Avisar no WhatsApp"
                          className="inline-flex h-11 items-center justify-center rounded-md border border-line-strong px-3 text-sm font-semibold text-cream hover:bg-white/5 sm:h-9"
                        >
                          WhatsApp
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!items.length && (
                <tr>
                  <td colSpan={8} className="px-3 py-10 text-center text-muted">
                    Sem cobranças para estes filtros. ({total} no total)
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager
          page={page}
          limit={PAGE_SIZE}
          total={total}
          shown={items.length}
          busy={busy}
          onPageChange={setPage}
        />
      </div>

      {genOpen && (
        <Modal title="Gerar período" error={modalError} onClose={() => setGenOpen(false)}>
          <form className="space-y-3" onSubmit={onGenerate}>
            <div className="space-y-1">
              <Label>Tipo</Label>
              <select
                className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                value={genKind}
                onChange={(e) => setGenKind(e.target.value as PlanKind)}
              >
                {access.payments && <option value="TRAINING">Mensalidades (treino)</option>}
                {access.membership && <option value="MEMBERSHIP">Quotas (sócios)</option>}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Período</Label>
              <Input
                value={genPeriod}
                onChange={(e) => setGenPeriod(e.target.value)}
                placeholder={genKind === "MEMBERSHIP" ? "YYYY ou YYYY-MM" : "YYYY-MM"}
                required
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setGenOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Gerar
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {payCharge && (
        <Modal title="Registar pagamento" error={modalError} onClose={() => setPayCharge(null)}>
          <form className="space-y-3" onSubmit={submitPay}>
            <p className="text-sm text-muted">
              {payCharge.member?.fullName} · {payCharge.period} · em falta{" "}
              <strong>{formatCentsAsEuros(payCharge.remainingCents)} €</strong>
            </p>
            <div className="space-y-1">
              <Label>Valor (€)</Label>
              <Input value={payEuros} onChange={(e) => setPayEuros(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label>Método</Label>
              <select
                className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABEL[m]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Referência (opcional)</Label>
              <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Notas (opcional)</Label>
              <Textarea value={payNotes} onChange={(e) => setPayNotes(e.target.value)} rows={2} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setPayCharge(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Confirmar pagamento
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {waiveCharge && (
        <Modal title="Isentar cobrança" error={modalError} onClose={() => setWaiveCharge(null)}>
          <form className="space-y-3" onSubmit={submitWaive}>
            <div className="space-y-1">
              <Label>Motivo</Label>
              <Textarea
                value={waiveReason}
                onChange={(e) => setWaiveReason(e.target.value)}
                required
                rows={3}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setWaiveCharge(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Confirmar isenção
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {voidCharge && (
        <Modal title="Anular pagamento" error={modalError} onClose={() => setVoidCharge(null)}>
          <div className="space-y-3">
            {!voidPayments.length && (
              <p className="text-sm text-muted">Sem pagamentos nesta cobrança.</p>
            )}
            {voidPayments.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 border border-line p-3 text-sm"
              >
                <div>
                  <p className="font-medium">
                    {formatCentsAsEuros(p.amountCents)} € · {PAYMENT_METHOD_LABEL[p.method]}
                  </p>
                  <p className="text-xs text-muted">{formatDatePt(p.paidAt)}</p>
                </div>
                <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={() => voidPayment(p.id)}>
                  Anular
                </Button>
              </div>
            ))}
          </div>
        </Modal>
      )}

      {remindPreview && (
        <Modal title="Confirmar lembretes" error={modalError} onClose={() => setRemindPreview(null)}>
          <div className="space-y-3 text-sm text-cream/85">
            {reminderQueueCount(remindPreview) === 0 ? (
              <p>Não há lembretes a enviar.</p>
            ) : (
              <p>
                Serão enfileirados cerca de <strong>{remindPreview.beforeDue}</strong> emails antes
                do vencimento e <strong>{remindPreview.overdue}</strong> emails de atraso.
              </p>
            )}
            <p className="text-xs text-muted">
              Já enviados ignorados: {remindPreview.skippedAlreadySent}. Sem email:{" "}
              {remindPreview.skippedNoEmail}.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setRemindPreview(null)}>
                Cancelar
              </Button>
              <Button
                type="button"
                disabled={busy || reminderQueueCount(remindPreview) === 0}
                onClick={confirmReminders}
              >
                Enviar agora
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </BillingAccessGate>
  );
}

function Modal({
  title,
  error,
  onClose,
  children,
}: {
  title: string;
  /** Shown inside the dialog, above its content. */
  error?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-md border border-line bg-panel p-5 text-cream shadow-xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="font-display text-3xl">{title}</h2>
          <button type="button" className="text-sm text-muted hover:text-cream" onClick={onClose}>
            Fechar
          </button>
        </div>
        {error && (
          <p
            role="alert"
            className="mb-3 rounded-md border border-red-400/40 bg-red-500/10 p-2 text-sm text-red-300"
          >
            {error}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
