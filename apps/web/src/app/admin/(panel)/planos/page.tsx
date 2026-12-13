"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PLANS_REDIRECT_PATH, trainingPlansOn } from "@/lib/modules";
import { can, formatCentsAsEuros } from "@vh/shared";
import { authClient } from "@/lib/auth-client";
import { TranslationStatusBadges } from "@/components/admin/translation-status-badges";
import { useTranslationSummary } from "@/hooks/use-translation-summary";
import { useDeeplStatus } from "@/hooks/use-deepl-status";
import { useAdminEditQuery, scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { normalizeRole } from "@/lib/roles";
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
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { ResponsiveTable } from "@/components/admin/responsive-table";
import { clearAdminFormDraft, useAdminFormDraft } from "@/hooks/use-admin-form-draft";
import { shouldHandleRowDoubleClick } from "@/lib/admin-row-dblclick";
import { Textarea } from "@/components/ui/textarea";
import { EuroInput } from "@/components/ui/euro-input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { nextListOrder, ORDER_FIELD_HINT } from "@/lib/next-list-order";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { useFieldErrors } from "@/hooks/use-field-errors";
import { planFormErrors } from "@/lib/admin-form-errors";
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

const emptyForm = (defaultKind: PlanKind, nextOrder = 1): PlanForm => ({
  name: "",
  description: "",
  kind: defaultKind,
  billingCycle: "MONTHLY",
  priceEuros: "",
  dueDay: "8",
  isPublic: false,
  active: true,
  sortOrder: String(nextOrder),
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
  const { data: session } = authClient.useSession();
  const canTranslate = can(
    normalizeRole((session?.user as { role?: string } | undefined)?.role),
    "sistema.traducoes",
  );
  const { summary, refresh: refreshTranslationSummary } = useTranslationSummary("plan", canTranslate);
  const { deeplConfigured } = useDeeplStatus(canTranslate);
  const access = useBillingAccess({ requireEither: true });
  const router = useRouter();
  /** Training plans need the optional «plans» module; quota plans come with «membership». */
  const trainingOn = trainingPlansOn(access.modules);
  const [items, setItems] = useState<AdminPlan[]>([]);
  const { loading: listLoading, runLoad } = useListLoading();
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<PlanForm>(() =>
    emptyForm(trainingOn ? "TRAINING" : "MEMBERSHIP"),
  );
  const { toast, dismiss, showError, showSuccess, saving, run } = useAdminSave();
  const planErrors = useFieldErrors("plan");
  const formRef = useRef<HTMLFormElement>(null);

  /** Change one field and drop its error. */
  function setField<K extends keyof PlanForm>(name: K, value: PlanForm[K]) {
    setForm((f) => ({ ...f, [name]: value }));
    planErrors.clear(name);
  }

  /** FieldError under each field, focus on the first invalid one; true when the form is valid. */
  function validateForm(): boolean {
    return !planErrors.show(planFormErrors(form), formRef.current);
  }
  const [translating, setTranslating] = useState(false);
  const { dirty, markClean } = useDirtyState(form);
  // Unsaved text in a translation tab counts as unsaved work too.
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  useAdminFormDraft({
    screen: "planos",
    draftId: modalOpen ? (editingId ?? "new") : null,
    value: form,
    dirty,
    onRestore: (draft) => setForm(draft),
  });
  const button = saveButtonState({
    saving: saving || translating,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : "Criar",
  });

  useAdminEditQuery({
    ready: !listLoading && access.ready,
    onOpen: (id, focusTranslations) => {
      const plan = items.find((p) => p.id === id);
      if (!plan) return;
      void (async () => {
        await startEdit(plan);
        if (focusTranslations) scrollToTranslationsSection();
      })();
    },
  });

  async function onSaveAndTranslate() {
    if (saving || translating) return;
    if (editingId && !dirty) return;
    if (!validateForm()) return;
    const built = buildPayload();
    if ("error" in built) {
      showError(built.error);
      return;
    }
    setTranslating(true);
    try {
      const outcome = await saveAndTranslate({
        entityType: "plan",
        save: async () => {
          if (editingId) {
            await adminFetch(`/api/admin/plans/${editingId}`, {
              method: "PATCH",
              body: JSON.stringify(built.payload),
            });
            return editingId;
          }
          const created = await adminFetch<AdminPlan>("/api/admin/plans", {
            method: "POST",
            body: JSON.stringify({ ...built.payload, kind: form.kind }),
          });
          return created.id;
        },
      });
      showSuccess(outcome.message);
      const data = await load().catch(console.error);
      if (data) resetForm(data);
      void refreshTranslationSummary();
    } catch (err) {
      showError(err instanceof Error ? err.message : null);
    } finally {
      setTranslating(false);
    }
  }

  const enabledKinds = useMemo(() => {
    const k: PlanKind[] = [];
    if (trainingOn) k.push("TRAINING");
    if (access.membership) k.push("MEMBERSHIP");
    return k;
  }, [trainingOn, access.membership]);

  // Neither kind of plan is on: nothing to manage here, back to Módulos with a notice.
  const nothingToManage = access.ready && !trainingOn && !access.membership;
  useEffect(() => {
    if (nothingToManage) router.replace(PLANS_REDIRECT_PATH);
  }, [nothingToManage, router]);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (kindFilter !== "all") params.set("kind", kindFilter);
    const qs = params.toString();
    const data = await adminFetch<AdminPlan[]>(`/api/admin/plans${qs ? `?${qs}` : ""}`);
    setItems(data);
    return data;
  }, [kindFilter]);

  useEffect(() => {
    if (access.ready && access.roleOk && !nothingToManage) {
      void runLoad(async () => {
        await load();
      });
    }
  }, [access.ready, access.roleOk, nothingToManage, load, runLoad]);

  const visibleItems = useMemo(() => {
    return items
      .filter((p) => {
        if (p.kind === "TRAINING" && !trainingOn) return false;
        if (p.kind === "MEMBERSHIP" && !access.membership) return false;
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [items, trainingOn, access.membership]);

  function resetForm(list?: AdminPlan[]) {
    const source = Array.isArray(list) ? list : items;
    const next = emptyForm(
      enabledKinds[0] ?? "TRAINING",
      nextListOrder(source.map((p) => p.sortOrder)),
    );
    clearAdminFormDraft("planos", editingId ?? "new");
    planErrors.reset();
    setModalOpen(false);
    setEditingId(null);
    setForm(next);
    markClean(next);
  }

  function openNew() {
    const next = emptyForm(
      enabledKinds[0] ?? "TRAINING",
      nextListOrder(items.map((p) => p.sortOrder)),
    );
    setEditingId(null);
    setForm(next);
    markClean(next);
    planErrors.reset();
    setModalOpen(true);
  }

  async function closeModal() {
    if ((dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    clearAdminFormDraft("planos", editingId ?? "new");
    planErrors.reset();
    setModalOpen(false);
    setEditingId(null);
  }

  async function startEdit(plan: AdminPlan) {
    if (
      (dirty || translationDirty) &&
      modalOpen &&
      !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))
    ) {
      return;
    }
    const next = planToForm(plan);
    setEditingId(plan.id);
    setForm(next);
    markClean(next);
    planErrors.reset();
    setModalOpen(true);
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
    if (!dirty || saving || translating) return;
    if (!validateForm()) return;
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
      void refreshTranslationSummary();
      const data = await load().catch(console.error);
      if (data) resetForm(data);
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
      const data = await load().catch(console.error);
      if (editingId === plan.id && data) resetForm(data);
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
      void refreshTranslationSummary();
      const data = await load().catch(console.error);
      if (editingId === plan.id && data) resetForm(data);
    }
  }

  return (
    <BillingAccessGate access={access} title="Planos">
      <div className="space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl sm:text-5xl">Planos</h1>
            <p className="mt-2 text-sm text-muted">
              {trainingOn && access.membership
                ? "Planos de treino (atletas) e de quota (sócios)."
                : trainingOn
                  ? "Planos de treino dos atletas. O preço do plano substitui o das modalidades."
                  : "Planos de quota dos sócios. Os planos de treino dos atletas estão no módulo «Planos» (desligado)."}
            </p>
          </div>
          <Button type="button" className="shrink-0" onClick={openNew}>
            Novo plano
          </Button>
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

        <AdminListBody
          loading={listLoading}
          empty={!listLoading && !visibleItems.length}
          emptyTitle="Sem planos para mostrar."
          emptyDescription="Cria o primeiro plano."
          actionLabel="Novo plano"
          onAction={openNew}
          skeletonRows={5}
          skeletonCols={6}
        >
        <ResponsiveTable
          label="Planos"
          rows={visibleItems}
          rowKey={(plan) => plan.id}
          minTableWidth={640}
          rowClassName={() => "cursor-pointer hover:bg-panel-2/50"}
          rowProps={(plan) => ({
            onDoubleClick: (e) => {
              if (shouldHandleRowDoubleClick(e)) void startEdit(plan);
            },
          })}
          columns={[
            {
              key: "name",
              header: "Nome",
              card: "title",
              cell: (plan) => (
                <>
                  <p className="font-medium">{plan.name}</p>
                  {canTranslate ? (
                    <TranslationStatusBadges
                      summary={summary?.items[plan.id]}
                      onClick={() => {
                        void startEdit(plan);
                        scrollToTranslationsSection();
                      }}
                    />
                  ) : null}
                  <p className="text-xs font-normal text-muted">
                    {billingCycleLabel(plan.billingCycle)}
                    {plan.isPublic ? " · público" : ""}
                    {plan.sortOrder ? ` · ordem ${plan.sortOrder}` : ""}
                  </p>
                </>
              ),
            },
            { key: "kind", header: "Tipo", cell: (plan) => PLAN_KIND_LABEL[plan.kind] },
            {
              key: "price",
              header: "Preço",
              className: "whitespace-nowrap",
              cell: (plan) => formatPlanPrice(plan.amountCents, plan.billingCycle),
            },
            { key: "due", header: "Venc.", cardLabel: "Vencimento", cell: (plan) => `dia ${plan.dueDay}` },
            {
              key: "state",
              header: "Estado",
              card: "badge",
              cell: (plan) =>
                plan.active ? (
                  <span className="text-emerald-300">Ativo</span>
                ) : (
                  <span className="text-muted">Inativo</span>
                ),
            },
          ]}
          actions={(plan) => (
            <>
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
            </>
          )}
        />
        </AdminListBody>

        {modalOpen ? (
          <AdminModal
            title={editingId ? "Editar plano" : "Novo plano"}
            onClose={() => {
              void closeModal();
            }}
            size="lg"
          >
            <form
              key={editingId ?? "new"}
              ref={formRef}
              id="plan-form"
              onSubmit={onSubmit}
              className="grid gap-3"
              noValidate
            >
              <FieldLabel htmlFor="plan-name" required>
                Nome
              </FieldLabel>
              <Input
                id="plan-name"
                value={form.name}
                onChange={(e) => setField("name", e.target.value)}
                required
                maxLength={120}
                {...planErrors.field("name")}
              />
              <FieldError id={planErrors.errorId("name")}>{planErrors.errors.name}</FieldError>
              <FieldLabel htmlFor="plan-description">Descrição</FieldLabel>
              <Textarea
                id="plan-description"
                value={form.description}
                onChange={(e) => setField("description", e.target.value)}
                rows={2}
                maxLength={2000}
                {...planErrors.field("description")}
              />
              <FieldError id={planErrors.errorId("description")}>
                {planErrors.errors.description}
              </FieldError>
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
                Ciclo de faturação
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
                onChange={(euros) => setField("priceEuros", euros)}
                placeholder="25,00"
                required
                {...planErrors.field("priceEuros")}
              />
              <FieldError id={planErrors.errorId("priceEuros")}>
                {planErrors.errors.priceEuros}
              </FieldError>
              <FieldLabel htmlFor="plan-due-day" required>
                Dia de vencimento (1–28)
              </FieldLabel>
              <Input
                id="plan-due-day"
                type="number"
                min={1}
                max={28}
                value={form.dueDay}
                onChange={(e) => setField("dueDay", e.target.value)}
                required
                {...planErrors.field("dueDay")}
              />
              <FieldError id={planErrors.errorId("dueDay")}>{planErrors.errors.dueDay}</FieldError>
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
                Plano ativo
              </label>
              <FieldLabel htmlFor="plan-sort-order">Ordem de apresentação</FieldLabel>
              <Input
                id="plan-sort-order"
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={form.sortOrder}
                onChange={(e) => setField("sortOrder", e.target.value)}
                {...planErrors.field("sortOrder", "plan-sort-order-hint")}
              />
              <FieldError id={planErrors.errorId("sortOrder")}>{planErrors.errors.sortOrder}</FieldError>
              <FieldHint id="plan-sort-order-hint">{ORDER_FIELD_HINT}</FieldHint>
              {editingId ? (
                <div className="mt-6">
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
                </div>
              ) : null}
              <ModalActions>
                <Button type="button" variant="outline" onClick={() => void closeModal()}>
                  Cancelar
                </Button>
                {canTranslate && deeplConfigured ? (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={saving || translating || (!dirty && !!editingId)}
                    onClick={() => void onSaveAndTranslate()}
                  >
                    Guardar e traduzir
                  </Button>
                ) : null}
                <Button type="submit" form="plan-form" disabled={button.disabled}>
                  {button.label}
                </Button>
              </ModalActions>
            </form>
          </AdminModal>
        ) : null}
        <AdminToast toast={toast} onDismiss={dismiss} />
      </div>
    </BillingAccessGate>
  );
}