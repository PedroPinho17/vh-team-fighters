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
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateField } from "@/components/ui/date-field";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { nextListOrder, ORDER_FIELD_HINT } from "@/lib/next-list-order";
import { Textarea } from "@/components/ui/textarea";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { can, parseNonNegativeInt } from "@vh/shared";
import { TranslationStatusBadges } from "@/components/admin/translation-status-badges";
import { useTranslationSummary } from "@/hooks/use-translation-summary";
import { useDeeplStatus } from "@/hooks/use-deepl-status";
import { useAdminEditQuery, scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { normalizeRole } from "@/lib/roles";
import { getPublicModules } from "@/lib/modules";
import type { AssociationPost } from "@/lib/site-content";
import {
  ASSOCIATION_CATEGORY_QUICK_PICKS,
  associationCategoryAdminLabel,
} from "@/lib/association-public";
import { cn, mediaUrl } from "@/lib/utils";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import { TableSkeleton } from "@/components/admin/table-skeleton";

function emptyForm(nextOrder = 1) {
  return {
    title: "",
    category: "",
    eventDate: "",
    eventTimeLabel: "",
    description: "",
    order: String(nextOrder),
    published: true,
    whatsappReservationEnabled: false,
  };
}

const CHIP_CLASS =
  "min-h-9 rounded-md border border-line-strong px-3 py-1 text-xs text-cream transition hover:border-accent hover:text-accent-bright";

export default function AdminAssociacaoPage() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [items, setItems] = useState<AssociationPost[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(() => emptyForm());
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const canTranslate = can(
    normalizeRole((session?.user as { role?: string } | undefined)?.role),
    "sistema.traducoes",
  );
  const { summary, refresh: refreshTranslationSummary } = useTranslationSummary(
    "association_post",
    canTranslate,
  );
  const { deeplConfigured } = useDeeplStatus(canTranslate);
  const { toast, dismiss, saving, run, showError, showSuccess } = useAdminSave();
  const [translating, setTranslating] = useState(false);
  const { loading, runLoad } = useListLoading(false);
  const { dirty, markClean } = useDirtyState({ form, imageUrl });
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  useAdminFormDraft({
    screen: "associacao",
    draftId: modalOpen ? (editingId ?? "new") : null,
    value: { form, imageUrl },
    dirty,
    onRestore: (draft) => {
      setForm(draft.form);
      setImageUrl(draft.imageUrl);
    },
  });
  const button = saveButtonState({
    saving: saving || translating,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : "Criar",
  });

  const categorySuggestions = useMemo(() => {
    const fromPosts = items
      .map((i) => i.category?.trim())
      .filter((c): c is string => Boolean(c));
    const merged = [...ASSOCIATION_CATEGORY_QUICK_PICKS, ...fromPosts];
    return [...new Set(merged)];
  }, [items]);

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

  function buildAssociacaoPayload(formEl: HTMLFormElement | null): Record<string, unknown> | null {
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
    const category = normalizeTextInput(form.category);
    return {
      title: normalizeTextInput(form.title),
      category: category || null,
      eventDate: form.eventDate ? new Date(form.eventDate).toISOString() : null,
      eventTimeLabel: normalizeTextInput(form.eventTimeLabel) || null,
      description: form.description || null,
      imageUrl: imageUrl || null,
      order: order.value,
      published: form.published,
      whatsappReservationEnabled: form.whatsappReservationEnabled,
    };
  }

  async function onSaveAndTranslate() {
    if (saving || translating) return;
    if (editingId && !dirty) return;
    const formEl = document.getElementById("associacao-form") as HTMLFormElement | null;
    const payload = buildAssociacaoPayload(formEl);
    if (!payload) return;
    setTranslating(true);
    try {
      const outcome = await saveAndTranslate({
        entityType: "association_post",
        save: async () => {
          if (editingId) {
            await adminFetch(`/api/admin/associacao/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            });
            return editingId;
          }
          const created = await adminFetch<AssociationPost>("/api/admin/associacao", {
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
      .then((m) => setEnabled(m.association))
      .catch(() => setEnabled(false));
  }, []);

  async function load() {
    const data = await adminFetch<AssociationPost[]>("/api/admin/associacao");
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
  }, [userId, enabled]);

  function resetForm(list?: AssociationPost[]) {
    const source = Array.isArray(list) ? list : items;
    const next = emptyForm(nextListOrder(source.map((i) => i.order)));
    clearAdminFormDraft("associacao", editingId ?? "new");
    setModalOpen(false);
    setEditingId(null);
    setForm(next);
    setImageUrl(null);
    setFieldErrors({});
    markClean({ form: next, imageUrl: null });
  }

  function openNew() {
    const next = emptyForm(nextListOrder(items.map((i) => i.order)));
    setEditingId(null);
    setForm(next);
    setImageUrl(null);
    setFieldErrors({});
    markClean({ form: next, imageUrl: null });
    setModalOpen(true);
  }

  async function closeModal() {
    if ((dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    clearAdminFormDraft("associacao", editingId ?? "new");
    setModalOpen(false);
    setEditingId(null);
    setFieldErrors({});
  }

  async function startEdit(item: AssociationPost) {
    if (
      (dirty || translationDirty) &&
      modalOpen &&
      !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))
    ) {
      return;
    }
    const next = {
      title: item.title,
      category: item.category ?? "",
      eventDate: item.eventDate ? item.eventDate.slice(0, 10) : "",
      eventTimeLabel: item.eventTimeLabel ?? "",
      description: item.description ?? "",
      order: String(item.order ?? 0),
      published: item.published,
      whatsappReservationEnabled: item.whatsappReservationEnabled,
    };
    setEditingId(item.id);
    setForm(next);
    setImageUrl(item.imageUrl ?? null);
    setFieldErrors({});
    markClean({ form: next, imageUrl: item.imageUrl ?? null });
    setModalOpen(true);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving || translating) return;
    const formEl = e.currentTarget;
    const payload = buildAssociacaoPayload(formEl);
    if (!payload) return;
    const ok = await run(
      () =>
        editingId
          ? adminFetch(`/api/admin/associacao/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            })
          : adminFetch("/api/admin/associacao", {
              method: "POST",
              body: JSON.stringify(payload),
            }),
      { tags: ADMIN_AREA_TAGS.associacao },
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
    if (!(await confirmDanger({ text: buildDeleteConfirm(label, "esta publicação") }))) return;
    const ok = await run(() => adminFetch(`/api/admin/associacao/${id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.associacao,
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
    return <TableSkeleton rows={4} cols={3} />;
  }

  if (!enabled) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="font-display text-4xl sm:text-5xl">Associação</h1>
        <p className="text-muted">
          O módulo Associação está desativado. Active-o em Módulos (Super Admin) para gerir noites
          e ementas.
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
        <div>
          <h1 className="font-display text-4xl sm:text-5xl">Associação</h1>
          <p className="mt-2 text-sm text-muted">
            Noites temáticas, ementas e actividades. Horário e WhatsApp em Definições.
          </p>
        </div>
        <Button type="button" className="shrink-0" onClick={openNew}>
          Nova publicação
        </Button>
      </div>

      <AdminListBody
        loading={loading}
        empty={!loading && items.length === 0}
        emptyTitle="Ainda não há publicações"
        emptyDescription="Cria a primeira publicação."
        actionLabel="Nova publicação"
        onAction={openNew}
        skeletonRows={4}
        skeletonCols={3}
      >
        <ul className="space-y-2">
          {[...items]
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
            .map((item) => (
            <li
              key={item.id}
              className="flex cursor-pointer flex-col gap-3 border border-line bg-panel p-4 text-sm text-cream hover:bg-panel-2/50 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              onDoubleClick={(e) => {
                if (shouldHandleRowDoubleClick(e)) void startEdit(item);
              }}
            >
              <div className="flex min-w-0 items-center gap-3">
                {mediaUrl(item.imageUrl) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={mediaUrl(item.imageUrl)!}
                    alt=""
                    className="h-14 w-14 shrink-0 object-cover"
                  />
                ) : null}
                <div className="min-w-0">
                  <p className="font-medium">{item.title}</p>
                  {canTranslate ? (
                    <TranslationStatusBadges
                      summary={summary?.items[item.id]}
                      onClick={() => {
                        void startEdit(item);
                        scrollToTranslationsSection();
                      }}
                    />
                  ) : null}
                  <p className="text-muted">
                    {associationCategoryAdminLabel(item.category)}
                    {item.eventTimeLabel ? ` · ${item.eventTimeLabel}` : ""}
                    {!item.published ? " · rascunho" : ""}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
                <Button size="sm" variant="outline" onClick={() => startEdit(item)}>
                  Editar
                </Button>
                <Button size="sm" variant="destructive" onClick={() => remove(item.id, item.title)}>
                  Apagar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </AdminListBody>

      {modalOpen ? (
        <AdminModal
          title={editingId ? "Editar publicação" : "Nova publicação"}
          onClose={() => {
            void closeModal();
          }}
          size="lg"
        >
          <form
            key={editingId ?? "new"}
            id="associacao-form"
            onSubmit={onSubmit}
            noValidate
            className="grid gap-3"
          >
        <FieldLabel htmlFor="assoc-title" required>
          Título
        </FieldLabel>
        <Input
          id="assoc-title"
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          required
        />
        <FieldLabel htmlFor="assoc-category">Categoria (opcional, texto livre)</FieldLabel>
        <Input
          id="assoc-category"
          value={form.category}
          onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
          placeholder="Ex.: Noite temática, Ementa, Novidade"
        />
        <div className="flex flex-wrap gap-2">
          {categorySuggestions.map((label) => (
            <button
              key={label}
              type="button"
              className={cn(
                CHIP_CLASS,
                form.category.trim() === label && "border-accent bg-accent/15 text-accent-bright",
              )}
              onClick={() => setForm((f) => ({ ...f, category: label }))}
            >
              {label}
            </button>
          ))}
        </div>
        <FieldLabel htmlFor="assoc-date">Data (opcional)</FieldLabel>
        <DateField
          id="assoc-date"
          value={form.eventDate || null}
          onChange={(iso) => setForm((f) => ({ ...f, eventDate: iso ?? "" }))}
          clearable
        />
        <FieldLabel htmlFor="assoc-time">Hora (etiqueta, ex. 20h)</FieldLabel>
        <Input
          id="assoc-time"
          value={form.eventTimeLabel}
          onChange={(e) => setForm((f) => ({ ...f, eventTimeLabel: e.target.value }))}
          placeholder="20h"
        />
        <FieldLabel htmlFor="assoc-description">Descrição</FieldLabel>
        <Textarea
          id="assoc-description"
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          rows={4}
        />
        <KrajeeFileInput
          key={editingId ?? "new"}
          label="Cartaz / imagem"
          folder="associacao"
          value={imageUrl}
          onChange={setImageUrl}
          preview="wide"
          aspect={null}
        />
        <FieldLabel htmlFor="assoc-order">Ordem</FieldLabel>
        <Input
          id="assoc-order"
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          value={form.order}
          onChange={(e) => {
            setFieldErrors((prev) => ({ ...prev, order: "" }));
            setForm((f) => ({ ...f, order: e.target.value }));
          }}
          aria-invalid={fieldErrors.order ? true : undefined}
          aria-describedby={
            [fieldErrors.order ? "assoc-order-err" : null, "assoc-order-hint"]
              .filter(Boolean)
              .join(" ") || undefined
          }
        />
        <FieldError id="assoc-order-err">{fieldErrors.order}</FieldError>
        <FieldHint id="assoc-order-hint">{ORDER_FIELD_HINT}</FieldHint>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.whatsappReservationEnabled}
            onChange={(e) =>
              setForm((f) => ({ ...f, whatsappReservationEnabled: e.target.checked }))
            }
          />
          Mostrar botão Reservar / Confirmar no WhatsApp
        </label>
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
                  entityType="association_post"
                  entityId={editingId}
                  disabled={dirty}
                  onDirtyChange={setTranslationDirty}
                  disabledReason={UNSAVED_PT_REASON}
                  fields={[
                    { field: "title", ptValue: form.title },
                    { field: "eventTimeLabel", ptValue: form.eventTimeLabel },
                    { field: "description", ptValue: form.description },
                  ]}
                />
              </div>
            ) : null}
          </form>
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
            <Button type="submit" form="associacao-form" disabled={button.disabled}>
              {button.label}
            </Button>
          </ModalActions>
        </AdminModal>
      ) : null}

      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}