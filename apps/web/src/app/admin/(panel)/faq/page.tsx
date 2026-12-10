"use client";

import { AdminToast } from "@/components/admin/admin-toast";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { clearAdminFormDraft, useAdminFormDraft } from "@/hooks/use-admin-form-draft";
import { shouldHandleRowDoubleClick } from "@/lib/admin-row-dblclick";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { buildDeleteConfirm } from "@/lib/admin-delete";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { nextListOrder, ORDER_FIELD_HINT } from "@/lib/next-list-order";
import { Textarea } from "@/components/ui/textarea";
import { can, parseNonNegativeInt } from "@vh/shared";
import { TranslationStatusBadges } from "@/components/admin/translation-status-badges";
import { useTranslationSummary } from "@/hooks/use-translation-summary";
import { useDeeplStatus } from "@/hooks/use-deepl-status";
import { useAdminEditQuery, scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { normalizeRole } from "@/lib/roles";
import { getPublicModules } from "@/lib/modules";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import type { FaqItem } from "@/lib/site-content";

function emptyForm(nextOrder = 1) {
  return {
    question: "",
    answer: "",
    category: "",
    order: String(nextOrder),
    published: true,
  };
}

export default function AdminFaqPage() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const { loading, runLoad } = useListLoading(false);
  const [items, setItems] = useState<FaqItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(() => emptyForm());
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const canTranslate = can(
    normalizeRole((session?.user as { role?: string } | undefined)?.role),
    "sistema.traducoes",
  );
  const { summary, refresh: refreshTranslationSummary } = useTranslationSummary("faq_item", canTranslate);
  const { deeplConfigured } = useDeeplStatus(canTranslate);
  const { toast, dismiss, saving, run, showError, showSuccess } = useAdminSave();
  const [translating, setTranslating] = useState(false);
  const { dirty, markClean } = useDirtyState(form);
  // Unsaved text in a translation tab counts as unsaved work too.
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  useAdminFormDraft({
    screen: "faq",
    draftId: modalOpen ? (editingId ?? "new") : null,
    value: form,
    dirty,
    onRestore: (draft) => setForm(draft),
  });
  const button = saveButtonState({
    saving: saving || translating,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : "Adicionar",
  });

  useAdminEditQuery({
    ready: !loading && enabled === true,
    onOpen: (id, focusTranslations) => {
      const item = items.find((i) => i.id === id);
      if (!item) return;
      void (async () => {
        await startEdit(item);
        if (focusTranslations) scrollToTranslationsSection();
      })();
    },
  });

  function buildFaqPayload(formEl: HTMLFormElement | null): Record<string, unknown> | null {
    setFieldErrors({});
    if (formEl && !formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    const order = parseNonNegativeInt(form.order);
    if (!order.ok) {
      setFieldErrors({ order: "Ordem inválida — usa um número inteiro igual ou superior a 0." });
      if (formEl) requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    return {
      question: normalizeTextInput(form.question),
      answer: normalizeTextInput(form.answer),
      category: normalizeTextInput(form.category) || null,
      order: order.value,
      published: form.published,
    };
  }

  async function onSaveAndTranslate() {
    if (saving || translating) return;
    if (editingId && !dirty) return;
    const formEl = document.getElementById("faq-form") as HTMLFormElement | null;
    const payload = buildFaqPayload(formEl);
    if (!payload) return;
    setTranslating(true);
    try {
      const outcome = await saveAndTranslate({
        entityType: "faq_item",
        save: async () => {
          if (editingId) {
            await adminFetch(`/api/admin/faq/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            });
            return editingId;
          }
          const created = await adminFetch<FaqItem>("/api/admin/faq", {
            method: "POST",
            body: JSON.stringify(payload),
          });
          return created.id;
        },
      });
      showSuccess(outcome.message);
      await runLoad(async () => {
        const data = await load();
        resetForm(data);
      }).catch(console.error);
      void refreshTranslationSummary();
    } catch (err) {
      showError(err instanceof Error ? err.message : null);
    } finally {
      setTranslating(false);
    }
  }

  useEffect(() => {
    getPublicModules()
      .then((m) => setEnabled(m.faq))
      .catch(() => setEnabled(false));
  }, []);

  async function load() {
    const data = await adminFetch<FaqItem[]>("/api/admin/faq");
    setItems(data);
    return data;
  }

  useEffect(() => {
    if (userId && enabled) {
      runLoad(async () => {
        const data = await load();
        resetForm(data);
      }).catch(console.error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial list + create prefill
  }, [userId, enabled, runLoad]);

  function resetForm(list?: FaqItem[]) {
    const source = Array.isArray(list) ? list : items;
    const next = emptyForm(nextListOrder(source.map((i) => i.order)));
    clearAdminFormDraft("faq", editingId ?? "new");
    setModalOpen(false);
    setEditingId(null);
    setForm(next);
    setFieldErrors({});
    markClean(next);
  }

  function openNew() {
    const next = emptyForm(nextListOrder(items.map((i) => i.order)));
    setEditingId(null);
    setForm(next);
    setFieldErrors({});
    markClean(next);
    setModalOpen(true);
  }

  async function closeModal() {
    if ((dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    clearAdminFormDraft("faq", editingId ?? "new");
    setModalOpen(false);
    setEditingId(null);
    setFieldErrors({});
  }

  async function startEdit(item: FaqItem) {
    if (
      (dirty || translationDirty) &&
      modalOpen &&
      !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))
    ) {
      return;
    }
    const next = {
      question: item.question,
      answer: item.answer,
      category: item.category ?? "",
      order: String(item.order ?? 0),
      published: item.published,
    };
    setEditingId(item.id);
    setForm(next);
    setFieldErrors({});
    markClean(next);
    setModalOpen(true);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving || translating) return;
    const formEl = e.currentTarget;
    const payload = buildFaqPayload(formEl);
    if (!payload) return;
    const ok = await run(
      () =>
        editingId
          ? adminFetch(`/api/admin/faq/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            })
          : adminFetch("/api/admin/faq", {
              method: "POST",
              body: JSON.stringify(payload),
            }),
      { tags: ADMIN_AREA_TAGS.faq },
    );
    if (ok) {
      void refreshTranslationSummary();
      await runLoad(async () => {
        const data = await load();
        resetForm(data);
      }).catch(console.error);
    }
  }

  async function remove(id: string, label: string) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(label, "esta pergunta") }))) return;
    const ok = await run(() => adminFetch(`/api/admin/faq/${id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.faq,
      kind: "delete",
    });
    if (ok) {
      void refreshTranslationSummary();
      await runLoad(async () => {
        const data = await load();
        if (editingId === id) resetForm(data);
      }).catch(console.error);
    }
  }

  if (enabled === null) {
    return <p className="text-muted">A carregar...</p>;
  }

  if (!enabled) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="font-display text-4xl sm:text-5xl">Perguntas frequentes</h1>
        <p className="text-muted">
          O módulo de perguntas frequentes está desativado. Active-o em Módulos (Super Admin) para
          gerir perguntas.
        </p>
        <Button type="button" variant="secondary" onClick={() => router.push("/admin")}>
          Voltar ao painel
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl sm:text-5xl">Perguntas frequentes</h1>
        <Button type="button" onClick={openNew}>
          Nova pergunta
        </Button>
      </div>

      <AdminListBody
        loading={loading}
        empty={!loading && items.length === 0}
        emptyTitle="Ainda sem perguntas"
        emptyDescription="Cria a primeira pergunta."
        actionLabel="Nova pergunta"
        onAction={openNew}
        skeletonCols={3}
      >
        <ul className="space-y-2">
          {[...items]
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
            .map((item) => (
            <li
              key={item.id}
              className="flex cursor-pointer flex-col gap-3 border border-line bg-panel p-4 text-sm text-cream hover:bg-panel-2/50 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
              onDoubleClick={(e) => {
                if (shouldHandleRowDoubleClick(e)) void startEdit(item);
              }}
            >
              <div className="min-w-0">
                <p className="font-medium">{item.question}</p>
                {canTranslate ? (
                  <TranslationStatusBadges
                    summary={summary?.items[item.id]}
                    onClick={() => {
                      void startEdit(item);
                      scrollToTranslationsSection();
                    }}
                  />
                ) : null}
                <p className="mt-1 line-clamp-2 text-muted">{item.answer}</p>
                <p className="mt-1 text-xs text-muted">
                  {item.category || "Sem categoria"} · ordem {item.order}
                  {!item.published ? " · rascunho" : ""}
                </p>
              </div>
              <div className="flex shrink-0 gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
                <Button size="sm" variant="outline" onClick={() => startEdit(item)}>
                  Editar
                </Button>
                <Button size="sm" variant="destructive" onClick={() => remove(item.id, item.question)}>
                  Apagar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </AdminListBody>

      {modalOpen ? (
        <AdminModal
          title={editingId ? "Editar pergunta" : "Nova pergunta"}
          onClose={() => {
            void closeModal();
          }}
          size="lg"
        >
          <form
            key={editingId ?? "new"}
            id="faq-form"
            onSubmit={onSubmit}
            className="grid gap-3"
            noValidate
          >
        <FieldLabel htmlFor="faq-question" required>
          Pergunta
        </FieldLabel>
        <Input
          id="faq-question"
          value={form.question}
          onChange={(e) => setForm((f) => ({ ...f, question: e.target.value }))}
          required
          aria-invalid={fieldErrors.question ? true : undefined}
          aria-describedby={fieldErrors.question ? "faq-question-err" : undefined}
        />
        <FieldError id="faq-question-err">{fieldErrors.question}</FieldError>
        <FieldLabel htmlFor="faq-answer" required>
          Resposta
        </FieldLabel>
        <Textarea
          id="faq-answer"
          value={form.answer}
          onChange={(e) => setForm((f) => ({ ...f, answer: e.target.value }))}
          rows={4}
          required
          aria-invalid={fieldErrors.answer ? true : undefined}
          aria-describedby={fieldErrors.answer ? "faq-answer-err" : undefined}
        />
        <FieldError id="faq-answer-err">{fieldErrors.answer}</FieldError>
        <FieldLabel htmlFor="faq-category">Categoria</FieldLabel>
        <Input
          id="faq-category"
          value={form.category}
          onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
          placeholder="Treinos, Inscrições…"
        />
        <FieldLabel htmlFor="faq-order">Ordem</FieldLabel>
        <Input
          id="faq-order"
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          value={form.order}
          onChange={(e) => {
            setFieldErrors((prev) => {
              const { order: _o, ...rest } = prev;
              return rest;
            });
            setForm((f) => ({ ...f, order: e.target.value }));
          }}
          aria-invalid={fieldErrors.order ? true : undefined}
          aria-describedby={
            [fieldErrors.order ? "faq-order-err" : null, "faq-order-hint"]
              .filter(Boolean)
              .join(" ") || undefined
          }
        />
        <FieldError id="faq-order-err">{fieldErrors.order}</FieldError>
        <FieldHint id="faq-order-hint">{ORDER_FIELD_HINT}</FieldHint>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.published}
            onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))}
          />
          Publicado no site
        </label>
            {editingId ? (
              <div className="mt-6">
                <EntityTranslationsPanel
                  entityType="faq_item"
                  entityId={editingId}
                  disabled={dirty}
                  onDirtyChange={setTranslationDirty}
                  disabledReason={UNSAVED_PT_REASON}
                  fields={[
                    { field: "question", ptValue: form.question },
                    { field: "answer", ptValue: form.answer },
                    { field: "category", ptValue: form.category },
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
              <Button type="submit" form="faq-form" disabled={button.disabled}>
                {button.label}
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      ) : null}

      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}