"use client";

import { formatCentsAsEuros, parseEurosToCents } from "@vh/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EuroInput } from "@/components/ui/euro-input";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { ChargeStatusBadge } from "@/components/admin/billing-access";
import { type PaymentMethod, PAYMENT_METHOD_LABEL, chargeRowLabel, formatDatePt } from "@/lib/billing";
import { formatEuroDisplay } from "@/lib/billing-ui";
import type { MembersGridState } from "./use-members-grid";

/** Open charges of the drawer, with «Usar» and «Editar valor». */
export function MemberDrawerCharges({ grid }: { grid: MembersGridState }) {
  const { setPayEuros, openDetailCharges, openOverride, busy } = grid;
  return (
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted">
          Cobranças em dívida
        </p>
        <ul className="space-y-2">
          {openDetailCharges.map((c) => (
            <li
              key={c.id}
              className="rounded-md border border-line bg-ink p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{chargeRowLabel(c.kind, c.period)}</span>
                <div className="flex flex-wrap items-center gap-2">
                  {c.amountOverridden && (
                    <span className="rounded-sm border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-100">
                      Valor ajustado
                    </span>
                  )}
                  <ChargeStatusBadge status={c.status} isOverdue={c.isOverdue} />
                </div>
              </div>
              <p className="text-xs text-muted">
                Sugerido {formatEuroDisplay(c.suggestedAmountCents)} · em dívida{" "}
                <strong className="text-cream/80">
                  {formatEuroDisplay(c.remainingCents)}
                </strong>
                {c.amountCents !== c.suggestedAmountCents && (
                  <>
                    {" "}
                    (cobrança {formatEuroDisplay(c.amountCents)})
                  </>
                )}
              </p>
              {c.amountPendingConfirmation && (
                <p className="text-xs text-amber-200/90">
                  Valor a confirmar com o treinador
                </p>
              )}
              <p className="text-xs text-muted">Vence a {formatDatePt(c.dueDate)}</p>
              {c.overrideReason && (
                <p className="mt-1 text-xs text-cream/70">{c.overrideReason}</p>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                {(c.status === "PENDING" || c.status === "PARTIAL") &&
                  c.remainingCents > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        setPayEuros(formatCentsAsEuros(c.remainingCents))
                      }
                    >
                      Usar {formatEuroDisplay(c.remainingCents)}
                    </Button>
                  )}
                {c.status !== "PAID" && c.status !== "WAIVED" && c.paidCents === 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => openOverride(c)}
                  >
                    Editar valor
                  </Button>
                )}
              </div>
            </li>
          ))}
          {!openDetailCharges.length && (
            <li className="text-muted">Sem cobranças pendentes.</li>
          )}
        </ul>
      </div>
  );
}

/** «Registar pagamento» form of the drawer (only while there is debt). */
export function MemberDrawerPayment({ grid }: { grid: MembersGridState }) {
  const {
    payMethod,
    setPayMethod,
    payEuros,
    setPayEuros,
    payRef,
    setPayRef,
    payNotes,
    setPayNotes,
    detailDebtCents,
    submitMemberPayment,
    busy,
    memberErrors,
  } = grid;
  return (
    <>
      {detailDebtCents > 0 && (
        <form onSubmit={submitMemberPayment} noValidate className="space-y-2 rounded-md border border-line bg-ink p-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted">
            Registar pagamento
          </p>
          <div>
            <FieldLabel htmlFor="member-pay-amount" required>
              Valor
            </FieldLabel>
            <EuroInput
              id="member-pay-amount"
              value={payEuros}
              onChange={(next) => {
                const parsed = parseEurosToCents(next);
                if (
                  parsed.ok &&
                  parsed.value != null &&
                  detailDebtCents > 0 &&
                  parsed.value > detailDebtCents
                ) {
                  setPayEuros(formatCentsAsEuros(detailDebtCents));
                  return;
                }
                setPayEuros(next);
              }}
              required
              className="border-line-strong bg-field text-cream"
              {...memberErrors.field("drawerPayAmount", "member-pay-amount-hint")}
            />
            <FieldError id={memberErrors.errorId("drawerPayAmount")}>
              {memberErrors.errors.drawerPayAmount}
            </FieldError>
            <p className="mt-1 text-xs text-muted" id="member-pay-amount-hint">
              Total em dívida: {formatEuroDisplay(detailDebtCents)}. Máximo{" "}
              {formatEuroDisplay(detailDebtCents)}. Pagamentos parciais são permitidos.
            </p>
          </div>
          <div>
            <FieldLabel>Método</FieldLabel>
            <select
              className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 sm:pointer-fine:h-9"
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
            >
              {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABEL[m]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel>Referência (opcional)</FieldLabel>
            <Input
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              className="border-line-strong bg-field text-cream"
            />
          </div>
          <div>
            <FieldLabel>Notas (opcional)</FieldLabel>
            <Textarea
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              rows={2}
              className="border-line-strong bg-field text-cream"
            />
          </div>
          <Button type="submit" size="sm" disabled={busy}>
            Registar pagamento
          </Button>
        </form>
      )}
    </>
  );
}
