"use client";

import { SelectAllNone } from "@/components/admin/select-all-none";
import { allOptionsSelected, selectAllKeepingUnlisted } from "@/lib/bulk-select";
import { Input } from "@/components/ui/input";
import { TrainingPlanSelect } from "@/components/admin/training-plan-select";
import { EuroInput } from "@/components/ui/euro-input";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { planSelectOptions } from "@/lib/billing-ui";
import { ANTI_AUTOFILL_INPUT } from "@/lib/anti-autofill";
import { MODALITY_CHANGE_HINT } from "@/lib/new-athlete";
import { toggleModalityId } from "@/lib/members-list";
import type { MembersGridState } from "./use-members-grid";

/** Form fields after the identity: modalities, fees, plans, membership, notes and guardian. */
export function MemberFormProfileFields({ grid }: { grid: MembersGridState }) {
  const {
    plans,
    modalityOptions,
    form,
    setForm,
    setField,
    editingDetail,
    mode,
    paymentsEnabled,
    membershipEnabled,
    withPlans,
    trainingPlans,
    memberErrors,
  } = grid;
  /** Active quota plans, plus the edited member's current plan if it is now inactive. */
  function planOptions() {
    return planSelectOptions(
      plans.filter((p) => p.kind === "MEMBERSHIP" && p.active),
      editingDetail?.membershipPlan,
    ).map((o) => (
      <option key={o.id} value={o.id} disabled={o.disabled}>
        {o.label}
      </option>
    ));
  }
  return (
    <>
      <div>
        <FieldLabel id="member-modalities-label" required={form.isAthlete}>
          Modalidades
        </FieldLabel>
        {form.isAthlete && (
          <p className="mt-1 text-xs text-muted" id="member-modalities-hint">
            {MODALITY_CHANGE_HINT}
          </p>
        )}
        {modalityOptions.length > 0 ? (
          <SelectAllNone
            className="mt-2 flex flex-wrap gap-2"
            noun="modalidades"
            allSelected={allOptionsSelected(modalityOptions, form.modalityIds)}
            noneSelected={form.modalityIds.length === 0}
            onSelectAll={() =>
              setForm((f) => ({
                ...f,
                modalityIds: selectAllKeepingUnlisted(modalityOptions, f.modalityIds),
              }))
            }
            onSelectNone={() => setForm((f) => ({ ...f, modalityIds: [] }))}
          />
        ) : null}
        <div className="mt-2 flex flex-wrap gap-2">
          {modalityOptions.map((mod) => {
            const checked = form.modalityIds.includes(mod.id);
            return (
              <label
                key={mod.id}
                className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-xs sm:pointer-fine:min-h-0 ${
                  checked
                    ? "border-accent bg-accent/20 text-cream"
                    : "border-line-strong text-cream/75"
                }`}
              >
                <input
                  type="checkbox"
                  className="accent-accent"
                  checked={checked}
                  onChange={() => {
                    memberErrors.clear("modalityIds");
                    setForm((f) => ({
                      ...f,
                      modalityIds: toggleModalityId(f.modalityIds, mod.id),
                    }));
                  }}
                  {...memberErrors.field("modalityIds", form.isAthlete && "member-modalities-hint")}
                />
                {mod.name}
              </label>
            );
          })}
          {!modalityOptions.length && (
            <p className="text-xs text-muted">Sem modalidades publicadas.</p>
          )}
        </div>
        <FieldError id={memberErrors.errorId("modalityIds")} className="mt-1">
          {memberErrors.errors.modalityIds}
        </FieldError>
      </div>

      {form.isAthlete && paymentsEnabled && (
        <div>
          <FieldLabel htmlFor="member-monthly-fee">Mensalidade definida à mão</FieldLabel>
          <p className="mb-1 text-xs text-muted" id="member-monthly-fee-hint">
            Deixa vazio para usar o preço das modalidades. Um valor aqui substitui esse cálculo a
            partir do próximo mês.
          </p>
          <EuroInput
            id="member-monthly-fee"
            value={form.monthlyFeeEuros}
            onChange={(v) => setField("monthlyFee", { monthlyFeeEuros: v })}
            className="border-line-strong bg-field text-cream sm:max-w-40"
            {...memberErrors.field("monthlyFee", "member-monthly-fee-hint")}
          />
          <FieldError id={memberErrors.errorId("monthlyFee")}>{memberErrors.errors.monthlyFee}</FieldError>
        </div>
      )}

      {form.isAthlete && withPlans && (
        <TrainingPlanSelect
          id="member-training-plan"
          value={form.trainingPlanId}
          onChange={(v) => setForm((f) => ({ ...f, trainingPlanId: v }))}
          plans={trainingPlans}
        />
      )}

      {mode === "athlete" && (
        <>
          {membershipEnabled && (
            <div className="space-y-2 rounded-md border border-line p-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.isMember}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, isMember: e.target.checked }))
                  }
                />
                Também é sócio do clube
              </label>
              {form.isMember && (
                <>
                  <FieldLabel htmlFor="member-number-athlete" required>
                    Número de sócio
                  </FieldLabel>
                  <Input
                    id="member-number-athlete"
                    value={form.memberNumber}
                    onChange={(e) => setField("memberNumber", { memberNumber: e.target.value })}
                    required
                    {...memberErrors.field("memberNumber")}
                  />
                  <FieldError id={memberErrors.errorId("memberNumber")}>
                    {memberErrors.errors.memberNumber}
                  </FieldError>
                  <FieldLabel htmlFor="member-quota-athlete">Plano de quota</FieldLabel>
                  <select
                    id="member-quota-athlete"
                    className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                    value={form.membershipPlanId}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, membershipPlanId: e.target.value }))
                    }
                  >
                    <option value="">Selecionar</option>
                    {planOptions()}
                  </select>
                </>
              )}
            </div>
          )}
        </>
      )}

      {mode === "member" && (
        <>
          <FieldLabel htmlFor="member-number" required>
            Número de sócio
          </FieldLabel>
          <Input
            id="member-number"
            value={form.memberNumber}
            onChange={(e) => setField("memberNumber", { memberNumber: e.target.value })}
            required
            {...memberErrors.field("memberNumber")}
          />
          <FieldError id={memberErrors.errorId("memberNumber")}>
            {memberErrors.errors.memberNumber}
          </FieldError>
          <FieldLabel htmlFor="member-quota-plan" required>
            Plano de quota
          </FieldLabel>
          <select
            id="member-quota-plan"
            className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
            value={form.membershipPlanId}
            onChange={(e) => setField("membershipPlanId", { membershipPlanId: e.target.value })}
            required
            {...memberErrors.field("membershipPlanId")}
          >
            <option value="">Selecionar</option>
            {planOptions()}
          </select>
          <FieldError id={memberErrors.errorId("membershipPlanId")}>
            {memberErrors.errors.membershipPlanId}
          </FieldError>
          {paymentsEnabled && (
            <div className="space-y-2 rounded-md border border-line p-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.isAthlete}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, isAthlete: e.target.checked }))
                  }
                />
                Também é atleta (mensalidades)
              </label>
              {form.isAthlete && (
                <p className="text-xs text-muted">
                  Escolhe as modalidades acima: a mensalidade é calculada por elas e a taxa de
                  inscrição é cobrada.
                </p>
              )}
            </div>
          )}
        </>
      )}

      <FieldLabel htmlFor="member-notes">Notas internas</FieldLabel>
      <Textarea
        id="member-notes"
        value={form.notes}
        onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
        rows={2}
      />

      <div className="rounded-md border border-line">
        <button
          type="button"
          className="flex w-full items-center justify-between px-3 py-2 text-left text-sm font-medium"
          onClick={() => setForm((f) => ({ ...f, showGuardian: !f.showGuardian }))}
        >
          Encarregado de educação
          <span className="text-muted">{form.showGuardian ? "−" : "+"}</span>
        </button>
        {form.showGuardian && (
          <div className="space-y-2 border-t border-line p-3">
            <FieldLabel htmlFor="guardian-name">Nome</FieldLabel>
            <Input
              id="guardian-name"
              {...ANTI_AUTOFILL_INPUT}
              value={form.guardianName}
              onChange={(e) => setForm((f) => ({ ...f, guardianName: e.target.value }))}
            />
            <FieldLabel htmlFor="guardian-phone">Telefone</FieldLabel>
            <Input
              id="guardian-phone"
              type="tel"
              inputMode="tel"
              {...ANTI_AUTOFILL_INPUT}
              value={form.guardianPhone}
              onChange={(e) => setField("guardianPhone", { guardianPhone: e.target.value })}
              {...memberErrors.field("guardianPhone")}
            />
            <FieldError id={memberErrors.errorId("guardianPhone")}>
              {memberErrors.errors.guardianPhone}
            </FieldError>
            <FieldLabel htmlFor="guardian-email">Email</FieldLabel>
            <Input
              id="guardian-email"
              type="email"
              inputMode="email"
              {...ANTI_AUTOFILL_INPUT}
              value={form.guardianEmail}
              onChange={(e) => setField("guardianEmail", { guardianEmail: e.target.value })}
              {...memberErrors.field("guardianEmail")}
            />
            <FieldError id={memberErrors.errorId("guardianEmail")}>
              {memberErrors.errors.guardianEmail}
            </FieldError>
          </div>
        )}
      </div>
    </>
  );
}
