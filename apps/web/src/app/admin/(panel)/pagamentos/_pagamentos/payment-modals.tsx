"use client";

import { formatCentsAsEuros } from "@vh/shared";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EuroInput } from "@/components/ui/euro-input";
import { DateField } from "@/components/ui/date-field";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { formatDatePt, type PaymentMethod, PAYMENT_METHOD_LABEL } from "@/lib/billing";
import { chargePeriodLabel } from "@/lib/billing-ui";
import { METHODS } from "./types";
import type { PagamentosState } from "./use-pagamentos";

/** «Registar pagamento» of a charge. */
export function PayModal({ screen }: { screen: PagamentosState }) {
  const {
    payCharge,
    setPayCharge,
    payEuros,
    setPayEuros,
    payMethod,
    setPayMethod,
    payRef,
    setPayRef,
    payNotes,
    setPayNotes,
    payIncludeRegistration,
    setPayIncludeRegistration,
    unpaidRegistrationForPay,
    submitPay,
    busy,
    modalError,
    chargeErrors,
  } = screen;
  return (
    <>
      {payCharge && (
        <AdminModal title="Registar pagamento" error={modalError} onClose={() => setPayCharge(null)} size="lg">
          <form className="space-y-3" onSubmit={submitPay} noValidate>
            <p className="text-sm text-muted">
              {payCharge.member?.fullName} · {chargePeriodLabel(payCharge.period)} · em falta{" "}
              <strong>{formatCentsAsEuros(payCharge.remainingCents)} €</strong>
            </p>
            {unpaidRegistrationForPay && payCharge.kind === "MONTHLY" && (
              <label className="flex cursor-pointer items-start gap-2 rounded-md border border-line bg-ink/40 p-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={payIncludeRegistration}
                  onChange={(e) => {
                    setPayIncludeRegistration(e.target.checked);
                    const total =
                      payCharge.remainingCents +
                      (e.target.checked ? unpaidRegistrationForPay.remainingCents : 0);
                    setPayEuros(formatCentsAsEuros(total));
                  }}
                />
                <span>
                  Incluir inscrição em falta ({formatCentsAsEuros(unpaidRegistrationForPay.remainingCents)} €).
                  O valor será aplicado com{" "}
                  <span className="text-cream/90">pagamento por atleta</span> (mais antigo primeiro).
                </span>
              </label>
            )}
            <div className="space-y-1">
              <FieldLabel htmlFor="pay-amount" required>
                Valor
              </FieldLabel>
              <EuroInput
                id="pay-amount"
                value={payEuros}
                onChange={(value) => {
                  chargeErrors.clear("payAmount");
                  setPayEuros(value);
                }}
                required
                {...chargeErrors.field("payAmount")}
              />
              <FieldError id={chargeErrors.errorId("payAmount")}>{chargeErrors.errors.payAmount}</FieldError>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="pay-method" required>
                Método
              </FieldLabel>
              <select
                id="pay-method"
                className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                value={payMethod}
                required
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
              <FieldLabel htmlFor="pay-ref">Referência (opcional)</FieldLabel>
              <Input id="pay-ref" value={payRef} onChange={(e) => setPayRef(e.target.value)} />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="pay-notes">Notas (opcional)</FieldLabel>
              <Textarea id="pay-notes" value={payNotes} onChange={(e) => setPayNotes(e.target.value)} rows={2} />
            </div>
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => setPayCharge(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Confirmar pagamento
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      )}
    </>
  );
}

/** «Isentar cobrança». */
export function WaiveModal({ screen }: { screen: PagamentosState }) {
  const {
    waiveCharge,
    setWaiveCharge,
    waiveReason,
    setWaiveReason,
    submitWaive,
    busy,
    modalError,
    chargeErrors,
  } = screen;
  return (
    <>
      {waiveCharge && (
        <AdminModal title="Isentar cobrança" error={modalError} onClose={() => setWaiveCharge(null)} size="md">
          <form className="space-y-3" onSubmit={submitWaive} noValidate>
            <div className="space-y-1">
              <FieldLabel htmlFor="waive-reason" required>
                Motivo
              </FieldLabel>
              <Textarea
                id="waive-reason"
                value={waiveReason}
                onChange={(e) => {
                  chargeErrors.clear("waiveReason");
                  setWaiveReason(e.target.value);
                }}
                required
                rows={3}
                {...chargeErrors.field("waiveReason")}
              />
              <FieldError id={chargeErrors.errorId("waiveReason")}>{chargeErrors.errors.waiveReason}</FieldError>
            </div>
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => setWaiveCharge(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Confirmar isenção
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      )}
    </>
  );
}

/** Payments of a charge, to edit or void. */
export function VoidModal({ screen }: { screen: PagamentosState }) {
  const { voidCharge, setVoidCharge, voidPayments, openEditPayment, voidPayment, busy, modalError } = screen;
  return (
    <>
      {voidCharge && (
        <AdminModal title="Pagamentos da cobrança" error={modalError} onClose={() => setVoidCharge(null)} size="lg">
          <div className="space-y-3">
            {!voidPayments.length && (
              <p className="text-sm text-muted">Sem pagamentos nesta cobrança.</p>
            )}
            {voidPayments.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 border border-line p-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    {formatCentsAsEuros(p.amountCents)} € · {PAYMENT_METHOD_LABEL[p.method]}
                  </p>
                  <p className="text-xs text-muted">{formatDatePt(p.paidAt)}</p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => openEditPayment(p, voidCharge)}
                  >
                    Editar
                  </Button>
                  <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={() => voidPayment(p.id)}>
                    Anular
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </AdminModal>
      )}
    </>
  );
}

/** «Editar pagamento». */
export function EditPaymentModal({ screen }: { screen: PagamentosState }) {
  const {
    editPayment,
    setEditPayment,
    editPayEuros,
    setEditPayEuros,
    editPayMethod,
    setEditPayMethod,
    editPayDate,
    setEditPayDate,
    submitEditPayment,
    busy,
    modalError,
    chargeErrors,
  } = screen;
  return (
    <>
      {editPayment && (
        <AdminModal title="Editar pagamento" error={modalError} onClose={() => setEditPayment(null)} size="lg">
          <form className="space-y-3" onSubmit={submitEditPayment} noValidate>
            <p className="text-sm text-muted">
              {editPayment.charge.member?.fullName} · {chargePeriodLabel(editPayment.charge.period)} ·
              valor da cobrança <strong>{formatCentsAsEuros(editPayment.charge.amountCents)} €</strong>
            </p>
            <div className="space-y-1">
              <FieldLabel htmlFor="edit-pay-amount" required>
                Valor
              </FieldLabel>
              <EuroInput
                id="edit-pay-amount"
                value={editPayEuros}
                onChange={(value) => {
                  chargeErrors.clear("editPayAmount");
                  setEditPayEuros(value);
                }}
                required
                {...chargeErrors.field("editPayAmount", "edit-pay-amount-hint")}
              />
              <FieldError id={chargeErrors.errorId("editPayAmount")}>{chargeErrors.errors.editPayAmount}</FieldError>
              <p className="text-xs text-muted" id="edit-pay-amount-hint">
                Alterar o valor recalcula o estado da cobrança (pendente / parcial / paga).
              </p>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="edit-pay-method" required>
                Método
              </FieldLabel>
              <select
                id="edit-pay-method"
                className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                value={editPayMethod}
                required
                onChange={(e) => setEditPayMethod(e.target.value as PaymentMethod)}
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABEL[m]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="edit-pay-date" required>
                Data do pagamento
              </FieldLabel>
              <DateField
                id="edit-pay-date"
                value={editPayDate || null}
                onChange={(iso) => {
                  chargeErrors.clear("editPayDate");
                  setEditPayDate(iso ?? "");
                }}
                required
                invalid={Boolean(chargeErrors.errors.editPayDate)}
                aria-describedby={chargeErrors.field("editPayDate")["aria-describedby"]}
              />
              <FieldError id={chargeErrors.errorId("editPayDate")}>{chargeErrors.errors.editPayDate}</FieldError>
            </div>
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => setEditPayment(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Guardar
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      )}
    </>
  );
}
