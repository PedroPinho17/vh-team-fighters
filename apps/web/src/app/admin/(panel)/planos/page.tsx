"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { formatCentsAsEuros } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { AdminToast } from "@/components/admin/admin-toast";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { Textarea } from "@/components/ui/textarea";
import { EuroInput } from "@/components/ui/euro-input";
import { FieldLabel } from "@/components/ui/field";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { focusFirstInvalidField } from "@/lib/form-ux";
import {
  BillingAccessGate,
  useBillingAccess,
} from "@/components/admin/billing-access";
import {
  type AdminPlan,
  type BillingCycle,
  type PlanKind,
  PLAN_KIND_LABEL,
  billingCycleLabel,
  eurosInputToCents,
  formatPlanPrice,
} from "@/lib/billing";

type KindFilter = "all" | PlanKind;

type PlanForm = {
  name: string;
  description: string;
  kind: PlanKind;
  billingCycle: BillingCycle;
  priceEuros: string;
  dueDay: string;
  isPublic: boolean;
  active: boolean;
  sortOrder: string;
};

const emptyForm = (defaultKind: PlanKind): PlanForm => ({
  name: "",
  description: "",
  kind: defaultKind,
  billingCycle: "MONTHLY",
  priceEuros: "",
  dueDay: "8",
  isPublic: false,
  active: true,
  sortOrder: "0",
});

function planToForm(plan: AdminPlan): PlanForm {
  return {
    name: plan.name,
    description: plan.description ?? "",
    kind: plan.kind,
    billingCycle: plan.billingCycle,
    priceEuros: formatCentsAsEuros(plan.amountCents),
    dueDay: String(plan.dueDay),
    isPublic: plan.isPublic,
    active: plan.active,
    sortOrder: String(plan.sortOrder),
  };
}

export default function AdminPlanosPage() {
  const access = useBillingAccess({ requireEither: true });
  const [items, setItems] = useState<AdminPlan[]>([]);
  const { loading: listLoading, runLoad } = useListLoading();
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<PlanForm>(() =>
    emptyForm(access.payments ? "TRAINING" : "MEMBERSHIP"),
  );
  const { toast, dismiss, showError, saving, run } = useAdminSave();
  const { dirty, markClean } = useDirtyState(form);
  // Unsaved text in a translation tab counts as unsaved work too.
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  const button = saveButtonState({
    saving,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : "Criar",
  });

  const enabledKinds = useMemo(() => {
    const k: PlanKind[] = [];
    if (access.payments) k.push("TRAINING");
    if (access.membership) k.push("MEMBERSHIP");
    return k;
  }, [access.payments, access.membership]);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (kindFilter !== "all") params.set("kind", kindFilter);
    const qs = params.toString();
    const data = await adminFetch<AdminPlan[]>(`/api/admin/plans${qs ? `?${qs}` : ""}`);
    setItems(data);
  }, [kindFilter]);

  useEffect(() => {
    if (access.ready && access.roleOk) {
      void runLoad(() => load());
    }
  }, [access.ready, access.roleOk, load, runLoad]);

  const visibleItems = useMemo(() => {
    return items.filter((p) => {
      if (p.kind === "TRAINING" && !access.payments) return false;
      if (p.kind === "MEMBERSHIP" && !access.membership) return false;
      return true;
    });
  }, [items, access.payments, access.membership]);

  function resetForm() {
    const next = emptyForm(enabledKinds[0] ?? "TRAINING");
    setEditingId(null);
    setForm(next);
    markClean(next);
  }

  async function startEdit(plan: AdminPlan) {
    if ((dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    const next = planToForm(plan);
    setEditingId(plan.id);
    setForm(next);
    markClean(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function buildPayload():
    | { error: string }
    | {
        payload: {
          name: string;
          description: string | null;
          billingCycle: BillingCycle;
          amountCents: number;
          dueDay: number;
          isPublic: boolean;
          active: boolean;
          sortOrder: number;
        };
      } {
    const amountCents = eurosInputToCents(form.priceEuros.trim());
    if (amountCents === null) {
      return { error: "Preço inválido. Usa o formato euros (ex.: 25,00)." };
    }
    const dueDay = Number(form.dueDay);
    if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 28) {
      return { error: "Dia de vencimento inválido (1 a 28)." };
    }
    const sortOrder = Number(form.sortOrder);
    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      return { error: "Ordem inválida." };
    }
    const base = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      billingCycle: form.billingCycle,
      amountCents,
      dueDay,
      isPublic: form.kind === "TRAINING" ? form.isPublic : false,
      active: form.active,
      sortOrder,
    };
    return { payload: base };
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving) return;
    const formEl = e.currentTarget;
    if (!formEl.checkValidity()) {
      formEl.reportValidity();
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const built = buildPayload();
    if ("error" in built) {
      showError(built.error);
      return;
    }
    const ok = await run(
      () =>
        editingId
          ? adminFetch(`/api/admin/plans/${editingId}`, {
              method: "PATCH",
              body: JSON.stringify(built.payload),
            })
          : adminFetch("/api/admin/plans", {
              method: "POST",
              body: JSON.stringify({ ...built.payload, kind: form.kind }),
            }),
      { tags: ADMIN_AREA_TAGS.plans },
    );
    if (ok) {
      resetForm();
      await load().catch(console.error);
    }
  }

  async function deactivate(plan: AdminPlan) {
    if (!(await confirm({ text: `Desativar o plano «${plan.name}»?` }))) return;
    const ok = await run(
      () =>
        adminFetch(`/api/admin/plans/${plan.id}`, {
          method: "PATCH",
          body: JSON.stringify({ active: false, isPublic: false }),
        }),
      { tags: ADMIN_AREA_TAGS.plans, message: "Plano desativado e retirado do site." },
    );
    if (ok) {
      if (editingId === plan.id) resetForm();
      await load().catch(console.error);
    }
  }

  async function remove(plan: AdminPlan) {
    if (
      !(await confirmDanger({
        text: `Remover o plano «${plan.name}»? Se houver cobranças ou membros associados, será apenas desativado.`,
      }))
    ) {
      return;
    }
    const ok = await run(() => adminFetch(`/api/admin/plans/${plan.id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.plans,
      kind: "delete",
      message: "Plano removido (ou desativado, se tiver cobranças) e retirado do site.",
    });
    if (ok) {
      if (editingId === plan.id) resetForm();
      await load().catch(console.error);
    }
  }

  return (
    <BillingAccessGate access={access} title="Planos">
      <div className="space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-5xl">Planos</h1>
            <p className="mt-2 text-sm text-muted">
              Planos de mensalidade (atletas) e de quota (sócios).
            </p>
          </div>
          {editingId && (
            <Button type="button" variant="secondary" onClick={resetForm}>
              Novo plano
            </Button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {(["all", ...enabledKinds] as KindFilter[]).map((k) => (
            <Button
              key={k}
              type="button"
              size="sm"
              variant={kindFilter === k ? "default" : "secondary"}
              onClick={() => setKindFilter(k)}
            >
              {k === "all" ? "Todos" : PLAN_KIND_LABEL[k]}
            </Button>
          ))}
        </div>

        <form
          onSubmit={onSubmit}
          className="grid max-w-xl gap-3 border border-line bg-panel p-5 text-cream"
        >
          <p className="text-sm font-semibold text-muted">
            {editingId ? "A editar plano" : "Criar plano"}
          </p>
          <FieldLabel htmlFor="plan-name" required>
            Nome
          </FieldLabel>
          <Input
            id="plan-name"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            required
            maxLength={120}
          />
          <FieldLabel htmlFor="plan-description">Descrição</FieldLabel>
          <Textarea
            id="plan-description"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            rows={2}
          />
          <FieldLabel htmlFor={editingId ? "plan-kind-readonly" : "plan-kind"} required>
            Tipo
          </FieldLabel>
          {editingId ? (
            <Input
              id="plan-kind-readonly"
              value={PLAN_KIND_LABEL[form.kind]}
              disabled
              className="bg-white/5"
            />
          ) : (
            <select
              id="plan-kind"
              className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
              value={form.kind}
              onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as PlanKind }))}
              required
            >
              {enabledKinds.map((k) => (
                <option key={k} value={k}>
                  {PLAN_KIND_LABEL[k]}
                </option>
              ))}
            </select>
          )}
          <FieldLabel htmlFor="plan-billing-cycle" required>
            Ciclo de facturação
          </FieldLabel>
          <select
            id="plan-billing-cycle"
            className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
            value={form.billingCycle}
            required
            onChange={(e) =>
              setForm((f) => ({ ...f, billingCycle: e.target.value as BillingCycle }))
            }
          >
            <option value="MONTHLY">Mensal</option>
            <option value="ANNUAL">Anual</option>
          </select>
          <FieldLabel htmlFor="plan-price" required>
            Preço (euros)
          </FieldLabel>
          <EuroInput
            id="plan-price"
            value={form.priceEuros}
            onChange={(euros) => setForm((f) => ({ ...f, priceEuros: euros }))}
            placeholder="25,00"
            required
          />
          <FieldLabel htmlFor="plan-due-day" required>
            Dia de vencimento (1–28)
          </FieldLabel>
          <Input
            id="plan-due-day"
            type="number"
            min={1}
            max={28}
            value={form.dueDay}
            onChange={(e) => setForm((f) => ({ ...f, dueDay: e.target.value }))}
            required
          />
          {form.kind === "TRAINING" && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isPublic}
                onChange={(e) => setForm((f) => ({ ...f, isPublic: e.target.checked }))}
              />
              Visível no site público
            </label>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
            />
            Plano activo
          </label>
          <FieldLabel htmlFor="plan-sort-order">Ordem de apresentação</FieldLabel>
          <Input
            id="plan-sort-order"
            type="number"
            min={0}
            value={form.sortOrder}
            onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={button.disabled}>
              {button.label}
            </Button>
            {editingId && (
              <Button type="button" variant="outline" onClick={resetForm}>
                Cancelar
              </Button>
            )}
          </div>
        </form>
        {editingId && (
          <EntityTranslationsPanel
            entityType="plan"
            entityId={editingId}
            disabled={dirty}
            onDirtyChange={setTranslationDirty}
            disabledReason={UNSAVED_PT_REASON}
            fields={[
              { field: "name", ptValue: form.name },
              { field: "description", ptValue: form.description },
            ]}
          />
        )}

        <AdminListBody
          loading={listLoading}
          empty={!listLoading && !visibleItems.length}
          emptyTitle="Sem planos para mostrar."
          skeletonRows={5}
          skeletonCols={6}
        >
        <div className="overflow-x-auto rounded-lg border border-line bg-panel text-cream">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-panel-2 text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-3 py-2">Nome</th>
                <th className="px-3 py-2">Tipo</th>
                <th className="px-3 py-2">Preço</th>
                <th className="px-3 py-2">Venc.</th>
                <th className="px-3 py-2">Estado</th>
                <th className="px-3 py-2 text-right">Acções</th>
              </tr>
            </thead>
            <tbody>
              {visibleItems.map((plan) => (
                <tr key={plan.id} className="border-t border-line transition-colors hover:bg-row-hover">
                  <td className="px-3 py-3">
                    <p className="font-medium">{plan.name}</p>
                    <p className="text-xs text-muted">
                      {billingCycleLabel(plan.billingCycle)}
                      {plan.isPublic ? " · público" : ""}
                      {plan.sortOrder ? ` · ordem ${plan.sortOrder}` : ""}
                    </p>
                  </td>
                  <td className="px-3 py-3">{PLAN_KIND_LABEL[plan.kind]}</td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    {formatPlanPrice(plan.amountCents, plan.billingCycle)}
                  </td>
                  <td className="px-3 py-3">dia {plan.dueDay}</td>
                  <td className="px-3 py-3">
                    {plan.active ? (
                      <span className="text-emerald-300">Activo</span>
                    ) : (
                      <span className="text-muted">Inactivo</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => startEdit(plan)}>
                        Editar
                      </Button>
                      {plan.active && (
                        <Button size="sm" variant="secondary" onClick={() => deactivate(plan)}>
                          Desativar
                        </Button>
                      )}
                      <Button size="sm" variant="destructive" onClick={() => remove(plan)}>
                        Remover
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </AdminListBody>
        <AdminToast toast={toast} onDismiss={dismiss} />
      </div>
    </BillingAccessGate>
  );
}