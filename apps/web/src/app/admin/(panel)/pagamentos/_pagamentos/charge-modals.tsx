"use client";

import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EuroInput } from "@/components/ui/euro-input";
import { DateField } from "@/components/ui/date-field";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import {
  canEditChargeAmount,
  chargePeriodLabel,
  reminderPreviewCopy,
  reminderQueueCount,
} from "@/lib/billing-ui";
import type { PagamentosState } from "./use-pagamentos";

/** «Gerar quotas» of a period. */
export function GenerateModal({ screen }: { screen: PagamentosState }) {
  const {
    access,
    busy,
    modalError,
    chargeErrors,
    genOpen,
    setGenOpen,
    genPeriod,
    setGenPeriod,
    onGenerate,
  } = screen;
  return (
    <>
      {genOpen && access.membership && (
        <AdminModal title="Gerar quotas" error={modalError} onClose={() => setGenOpen(false)} size="md">
          <form className="space-y-3" onSubmit={onGenerate} noValidate>
            <p className="text-sm text-muted">
              Quotas de sócio. Use YYYY para planos anuais ou YYYY-MM para mensais.
            </p>
            <div className="space-y-1">
              <FieldLabel htmlFor="gen-period" required>
                Período
              </FieldLabel>
              <Input
                id="gen-period"
                value={genPeriod}
                onChange={(e) => {
                  chargeErrors.clear("genPeriod");
                  setGenPeriod(e.target.value);
                }}
                placeholder="YYYY ou YYYY-MM"
                required
                {...chargeErrors.field("genPeriod")}
              />
              <FieldError id={chargeErrors.errorId("genPeriod")}>{chargeErrors.errors.genPeriod}</FieldError>
            </div>
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => setGenOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Gerar
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      )}
    </>
  );
}

/** «Editar cobrança»: due date and amount. */
export function EditChargeModal({ screen }: { screen: PagamentosState }) {
  const {
    editCharge,
    setEditCharge,
    editEuros,
    setEditEuros,
    editDueDate,
    setEditDueDate,
    editReason,
    setEditReason,
    editAmountError,
    setEditAmountError,
    submitEdit,
    busy,
    modalError,
    chargeErrors,
  } = screen;
  return (
    <>
      {editCharge && (
        <AdminModal title="Editar cobrança" error={modalError} onClose={() => setEditCharge(null)} size="lg">
          <form className="space-y-3" onSubmit={submitEdit} noValidate>
            <p className="text-sm text-muted">
              {editCharge.member?.fullName} · {chargePeriodLabel(editCharge.period)} ·{" "}
              {editCharge.plan?.name ?? "—"}
            </p>
            <div className="space-y-1">
              <FieldLabel htmlFor="edit-charge-amount" required>
                Valor
              </FieldLabel>
              <EuroInput
                id="edit-charge-amount"
                value={editEuros}
                onChange={(value) => {
                  setEditEuros(value);
                  setEditAmountError("");
                }}
                disabled={!canEditChargeAmount(editCharge)}
                required
                aria-invalid={editAmountError ? true : undefined}
                aria-describedby={editAmountError ? "edit-charge-amount-err" : undefined}
              />
              <FieldError id="edit-charge-amount-err">{editAmountError}</FieldError>
              {canEditChargeAmount(editCharge) ? (
                <p className="text-xs text-muted">
                  Alterar o valor exige um motivo. Não pode ficar abaixo do que já foi pago, nem
                  acima de 1.000,00 €. Zero euros liquida a cobrança.
                </p>
              ) : (
                <p className="text-xs text-muted">
                  O valor de uma cobrança paga ou isenta não se altera.
                </p>
              )}
            </div>
            {canEditChargeAmount(editCharge) && (
              <div className="space-y-1">
                <FieldLabel htmlFor="edit-charge-reason">
                  Motivo da alteração de valor
                </FieldLabel>
                <Input
                  id="edit-charge-reason"
                  value={editReason}
                  onChange={(ev) => {
                    setEditReason(ev.target.value);
                    setEditAmountError("");
                  }}
                  maxLength={500}
                  aria-invalid={editAmountError && !editReason.trim() ? true : undefined}
                  aria-describedby={
                    editAmountError && !editReason.trim() ? "edit-charge-amount-err" : undefined
                  }
                  className="border-line-strong bg-ink text-cream"
                />
              </div>
            )}
            <div className="space-y-1">
              <FieldLabel htmlFor="edit-charge-due" required>
                Vencimento
              </FieldLabel>
              <DateField
                id="edit-charge-due"
                value={editDueDate || null}
                onChange={(iso) => {
                  chargeErrors.clear("editDue");
                  setEditDueDate(iso ?? "");
                }}
                required
                invalid={Boolean(chargeErrors.errors.editDue)}
                aria-describedby={chargeErrors.field("editDue")["aria-describedby"]}
              />
              <FieldError id={chargeErrors.errorId("editDue")}>{chargeErrors.errors.editDue}</FieldError>
            </div>
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => setEditCharge(null)}>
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

/** «Nova cobrança» (one-off). */
export function NewChargeModal({ screen }: { screen: PagamentosState }) {
  const {
    newOpen,
    setNewOpen,
    newMemberSearch,
    setNewMemberSearch,
    newMembers,
    newMemberId,
    setNewMemberId,
    newPlans,
    newPlanId,
    setNewPlanId,
    newEuros,
    setNewEuros,
    newDueDate,
    setNewDueDate,
    newDescription,
    setNewDescription,
    submitNew,
    busy,
    modalError,
    chargeErrors,
  } = screen;
  return (
    <>
      {newOpen && (
        <AdminModal title="Nova cobrança" error={modalError} onClose={() => setNewOpen(false)} size="lg">
          <form className="space-y-3" onSubmit={submitNew} noValidate>
            <p className="text-xs text-muted">
              Cobrança avulsa (equipamento, evento, …). Fica pendente e aparece como «Avulsa» no período.
            </p>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-member-search">Sócio / atleta</FieldLabel>
              <Input
                id="new-member-search"
                value={newMemberSearch}
                onChange={(e) => setNewMemberSearch(e.target.value)}
                placeholder="Pesquisar por nome, email, n.º sócio"
                className="border-line-strong bg-ink text-cream"
              />
              <FieldLabel htmlFor="new-member-id" required>
                Escolher sócio
              </FieldLabel>
              <select
                id="new-member-id"
                className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                value={newMemberId}
                onChange={(e) => {
                  chargeErrors.clear("newMember");
                  setNewMemberId(e.target.value);
                }}
                required
                {...chargeErrors.field("newMember")}
              >
                <option value="">Escolher…</option>
                {newMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName}
                    {m.memberNumber ? ` (N.º ${m.memberNumber})` : ""}
                  </option>
                ))}
              </select>
              <FieldError id={chargeErrors.errorId("newMember")}>{chargeErrors.errors.newMember}</FieldError>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <FieldLabel htmlFor="new-charge-amount" required>
                  Valor
                </FieldLabel>
                <EuroInput
                  id="new-charge-amount"
                  value={newEuros}
                  onChange={(value) => {
                    chargeErrors.clear("newAmount");
                    setNewEuros(value);
                  }}
                  required
                  {...chargeErrors.field("newAmount")}
                />
                <FieldError id={chargeErrors.errorId("newAmount")}>{chargeErrors.errors.newAmount}</FieldError>
              </div>
              <div className="space-y-1">
                <FieldLabel htmlFor="new-charge-due" required>
                  Vencimento
                </FieldLabel>
                <DateField
                  id="new-charge-due"
                  value={newDueDate || null}
                  onChange={(iso) => {
                    chargeErrors.clear("newDue");
                    setNewDueDate(iso ?? "");
                  }}
                  required
                  invalid={Boolean(chargeErrors.errors.newDue)}
                  aria-describedby={chargeErrors.field("newDue")["aria-describedby"]}
                />
                <FieldError id={chargeErrors.errorId("newDue")}>{chargeErrors.errors.newDue}</FieldError>
              </div>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-charge-plan">Plano de quota (opcional)</FieldLabel>
              <select
                id="new-charge-plan"
                className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                value={newPlanId}
                onChange={(e) => setNewPlanId(e.target.value)}
              >
                <option value="">Sem plano / plano atual do sócio</option>
                {newPlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted">
                Sem escolha, a cobrança de um atleta fica sem plano e a de um sócio usa o plano de quota
                atual.
              </p>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-charge-desc">Descrição (opcional)</FieldLabel>
              <Textarea
                id="new-charge-desc"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                rows={2}
                maxLength={500}
              />
              <p className="text-xs text-muted">Guardada apenas na auditoria (a cobrança não tem campo de notas).</p>
            </div>
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => setNewOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Criar cobrança
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      )}
    </>
  );
}

/** Confirmation of the email reminders. */
export function RemindersModal({ screen }: { screen: PagamentosState }) {
  const { busy, modalError, remindPreview, setRemindPreview, confirmReminders } = screen;
  return (
    <>
      {remindPreview && (
        <AdminModal
          title="Confirmar lembretes"
          description="Cada cobrança recebe no máximo um lembrete de cada tipo."
          error={modalError}
          onClose={() => setRemindPreview(null)}
          size="md"
        >
          <div className="space-y-3 text-sm text-cream/85">
            {(() => {
              const copy = reminderPreviewCopy(remindPreview);
              return (
                <>
                  <p>{copy.headline}</p>
                  {copy.details.length > 0 && (
                    <ul className="list-disc space-y-1 pl-5">
                      {copy.details.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  )}
                  {copy.skipped && <p className="text-muted">{copy.skipped}</p>}
                </>
              );
            })()}
            <ModalActions>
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
            </ModalActions>
          </div>
        </AdminModal>
      )}
    </>
  );
}
