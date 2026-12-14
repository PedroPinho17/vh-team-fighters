"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import {
  can,
  homeFeaturedLimitMessage,
  isModalityCategory,
  MODALITY_CATEGORIES,
  MODALITY_CATEGORY_LABELS,
  type ModalityCategory,
  parseNonNegativeInt,
  SLUG_PATTERN,
  slugify,
} from "@vh/shared";
import { useSiteLimits } from "@/hooks/use-site-limits";
import { TranslationStatusBadges } from "@/components/admin/translation-status-badges";
import { useTranslationSummary } from "@/hooks/use-translation-summary";
import { useDeeplStatus } from "@/hooks/use-deepl-status";
import { useAdminEditQuery, scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { HomeFeaturedToggle } from "@/components/admin/home-featured-toggle";
import { mediaUrl } from "@/lib/utils";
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
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import type { Modality } from "@/lib/site-content";
import { normalizeRole } from "@/lib/roles";
import { nextListOrder, ORDER_FIELD_HINT } from "@/lib/next-list-order";

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

/** HTML pattern attribute (anchored by the browser) mirroring SLUG_PATTERN / the API DTO. */
const SLUG_INPUT_PATTERN = SLUG_PATTERN.source.replace(/^\^/, "").replace(/\$$/, "");

function emptyForm(nextOrder = 1) {
  return {
    name: "",
    slug: "",
    shortDescription: "",
    description: "",
    order: String(nextOrder),
    published: true,
    featuredOnHome: false,
    category: "" as ModalityCategory | "",
  };
}

export default function AdminModalidadesPage() {
  const { data: session } = authClient.useSession();
  // Página inicial › «Máximo em destaque por bloco» (default 3 until loaded).
  const featuredMax = useSiteLimits(Boolean(session)).limits.homeFeaturedMax;
  const FEATURED_LIMIT = homeFeaturedLimitMessage("modality", featuredMax);
  const userId = session?.user?.id ?? null;
  const canTranslate = can(
    normalizeRole((session?.user as { role?: string } | undefined)?.role),
    "sistema.traducoes",
  );
  const { summary, refresh: refreshTranslationSummary } = useTranslationSummary(
    "modality",
    canTranslate,
  );
  const { deeplConfigured } = useDeeplStatus(canTranslate);
  const { toast, dismiss, saving, run, showError, showSuccess } = useAdminSave();
  const [translating, setTranslating] = useState(false);
  const { loading, runLoad } = useListLoading();
  const [items, setItems] = useState<Modality[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(() => emptyForm());
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { dirty, markClean } = useDirtyState({ form, imageUrl });
  // Unsaved text in a translation tab counts as unsaved work too.
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  useAdminFormDraft({
    screen: "modalidades",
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

  useAdminEditQuery({
    ready: !loading,
    onOpen: (id, focusTranslations) => {
      const item = items.find((i) => i.id === id);
      if (!item) return;
      void (async () => {
        await startEdit(item);
        if (focusTranslations) scrollToTranslationsSection();
      })();
    },
  });

  function buildModalityPayload(formEl: HTMLFormElement | null): Record<string, unknown> | null {
    setFieldErrors({});
    if (formEl && !formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    const slug = normalizeTextInput(form.slug) || slugify(form.name);
    const nextErrors: Record<string, string> = {};
    if (!SLUG_PATTERN.test(slug)) {
      nextErrors.slug =
        "Endereço inválido — usa letras minúsculas, números e hífens (ex.: muay-thai), sem acentos nem espaços.";
    }
    const orderParsed = parseNonNegativeInt(form.order);
    if (!orderParsed.ok) {
      nextErrors.order = "Ordem inválida — usa um número inteiro igual ou superior a 0.";
    }
    if (form.featuredOnHome && featuredCount(editingId) >= featuredMax) {
      nextErrors.featuredOnHome = FEATURED_LIMIT;
    }
    if (Object.keys(nextErrors).length) {
      setFieldErrors(nextErrors);
      if (formEl) requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    return {
      name: normalizeTextInput(form.name),
      slug,
      shortDescription: normalizeTextInput(form.shortDescription) || null,
      description: normalizeTextInput(form.description) || null,
      imageUrl: imageUrl || null,
      order: orderParsed.ok ? orderParsed.value : 0,
      published: form.published,
      featuredOnHome: form.featuredOnHome,
      category: form.category || null,
    };
  }

  async function onSaveAndTranslate() {
    if (saving || translating) return;
    if (editingId && !dirty) return;
    const formEl = document.getElementById("modality-form") as HTMLFormElement | null;
    const payload = buildModalityPayload(formEl);
    if (!payload) return;
    setTranslating(true);
    try {
      const outcome = await saveAndTranslate({
        entityType: "modality",
        save: async () => {
          if (editingId) {
            await adminFetch(`/api/admin/modalities/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            });
            return editingId;
          }
          const created = await adminFetch<Modality>("/api/admin/modalities", {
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

  async function load() {
    const data = await adminFetch<Modality[]>("/api/admin/modalities");
    setItems(data);
    return data;
  }

  useEffect(() => {
    if (userId) {
      runLoad(async () => {
        const data = await load();
        resetForm(data);
      }).catch(console.error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial list + create prefill
  }, [userId, runLoad]);

  function resetForm(list?: Modality[]) {
    const source = Array.isArray(list) ? list : items;
    const next = emptyForm(nextListOrder(source.map((i) => i.order)));
    clearAdminFormDraft("modalidades", editingId ?? "new");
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
    clearAdminFormDraft("modalidades", editingId ?? "new");
    setModalOpen(false);
    setEditingId(null);
    setFieldErrors({});
  }

  async function startEdit(item: Modality) {
    if (
      (dirty || translationDirty) &&
      modalOpen &&
      !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))
    ) {
      return;
    }
    const next = {
      name: item.name,
      slug: item.slug,
      shortDescription: item.shortDescription ?? "",
      description: item.description ?? "",
      order: String(item.order ?? 0),
      published: item.published,
      featuredOnHome: item.featuredOnHome === true,
      category: (isModalityCategory(item.category) ? item.category : "") as ModalityCategory | "",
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
    const payload = buildModalityPayload(formEl);
    if (!payload) return;
    const ok = await run(
      () =>
        editingId
          ? adminFetch(`/api/admin/modalities/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            })
          : adminFetch("/api/admin/modalities", {
              method: "POST",
              body: JSON.stringify(payload),
            }),
      { tags: ADMIN_AREA_TAGS.modalities },
    );
    if (ok) {
      void refreshTranslationSummary();
      await runLoad(async () => {
        const data = await load();
        resetForm(data);
      }).catch(console.error);
    }
  }

  /** Featured modalities other than `exceptId` (the one being edited). */
  function featuredCount(exceptId: string | null) {
    return items.filter((i) => i.featuredOnHome && i.id !== exceptId).length;
  }

  async function toggleHome(item: Modality, next: boolean) {
    if (next && featuredCount(item.id) >= featuredMax) {
      // Same message the API returns (409), without the round trip.
      showError(FEATURED_LIMIT);
      return;
    }
    const ok = await run(
      () =>
        adminFetch(`/api/admin/modalities/${item.id}/home`, {
          method: "PATCH",
          body: JSON.stringify({ featuredOnHome: next }),
        }),
      {
        tags: ADMIN_AREA_TAGS.modalities,
        message: next
          ? `«${item.name}» passa a aparecer na página inicial.`
          : `«${item.name}» deixa de aparecer na página inicial.`,
      },
    );
    // Quiet refresh: the list stays on screen (no skeleton flash for a one-row change).
    if (ok) await load().catch(console.error);
  }

  async function remove(id: string, label: string) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(label, "esta modalidade") }))) return;
    const ok = await run(() => adminFetch(`/api/admin/modalities/${id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.modalities,
      kind: "delete",
      message: "Modalidade apagada e retirada do site.",
    });
    if (ok) {
      void refreshTranslationSummary();
      await runLoad(async () => {
        const data = await load();
        if (editingId === id) resetForm(data);
      }).catch(console.error);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl sm:text-5xl">Modalidades</h1>
        <Button type="button" onClick={openNew}>
          Nova modalidade
        </Button>
      </div>

      <AdminListBody
        loading={loading}
        empty={!loading && items.length === 0}
        emptyTitle="Ainda sem modalidades"
        emptyDescription="Cria a primeira modalidade."
        actionLabel="Nova modalidade"
        onAction={openNew}
        skeletonCols={4}
      >
        <p className="mb-3 text-sm text-muted" aria-live="polite">
          Na página inicial: {featuredCount(null)} de {featuredMax}
          {featuredCount(null) === 0 ? " (mostra as primeiras publicadas pela ordem)" : ""}
        </p>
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
                  <p className="font-medium">{item.name}</p>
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
                    /{item.slug} · ordem {item.order}
                    {!item.published ? " · rascunho" : ""}
                    {item.featuredOnHome && !item.published
                      ? " · destacada, mas só aparece quando publicada"
                      : ""}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
                <HomeFeaturedToggle
                  name={item.name}
                  featured={item.featuredOnHome === true}
                  disabled={saving || (modalOpen && editingId === item.id)}
                  disabledReason={
                    modalOpen && editingId === item.id
                      ? "Altera na janela em edição e guarda."
                      : undefined
                  }
                  onToggle={(next) => toggleHome(item, next)}
                />
                <Button size="sm" variant="outline" onClick={() => startEdit(item)}>
                  Editar
                </Button>
                <Button size="sm" variant="destructive" onClick={() => remove(item.id, item.name)}>
                  Apagar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </AdminListBody>

      {modalOpen ? (
        <AdminModal
          title={editingId ? "Editar modalidade" : "Nova modalidade"}
          onClose={() => {
            void closeModal();
          }}
          size="lg"
        >
          <form
            key={editingId ?? "new"}
            id="modality-form"
            onSubmit={onSubmit}
            className="grid gap-3"
            noValidate
          >
        <p className="text-sm font-semibold text-muted">
          {editingId ? "A editar" : "Criar nova"}
        </p>
        <FieldLabel htmlFor="modality-name" required>
          Nome
        </FieldLabel>
        <Input
          id="modality-name"
          value={form.name}
          onChange={(e) => {
            const name = e.target.value;
            setFieldErrors((prev) => {
              const { name: _n, ...rest } = prev;
              return rest;
            });
            setForm((f) => ({
              ...f,
              name,
              slug: editingId ? f.slug : slugify(name),
            }));
          }}
          required
          aria-invalid={fieldErrors.name ? true : undefined}
          aria-describedby={fieldErrors.name ? "modality-name-err" : undefined}
        />
        <FieldError id="modality-name-err">{fieldErrors.name}</FieldError>
        <FieldLabel htmlFor="modality-slug" required>
          Endereço no site
        </FieldLabel>
        <Input
          id="modality-slug"
          value={form.slug}
          onChange={(e) => {
            setFieldErrors((prev) => {
              const { slug: _s, ...rest } = prev;
              return rest;
            });
            setForm((f) => ({ ...f, slug: e.target.value.toLowerCase() }));
          }}
          pattern={SLUG_INPUT_PATTERN}
          title="Letras minúsculas, números e hífens (ex.: muay-thai)."
          maxLength={100}
          required
          aria-invalid={fieldErrors.slug ? true : undefined}
          aria-describedby={
            fieldErrors.slug ? "modality-slug-err modality-slug-hint" : "modality-slug-hint"
          }
        />
        <FieldError id="modality-slug-err">{fieldErrors.slug}</FieldError>
        <FieldHint id="modality-slug-hint">
          Gerado a partir do nome. Só letras minúsculas, números e hífens (ex.: muay-thai).
        </FieldHint>
        <FieldLabel htmlFor="modality-short-description">Descrição curta</FieldLabel>
        <Input
          id="modality-short-description"
          value={form.shortDescription}
          onChange={(e) => setForm((f) => ({ ...f, shortDescription: e.target.value }))}
        />
        <FieldLabel htmlFor="modality-description">Descrição</FieldLabel>
        <Textarea
          id="modality-description"
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          rows={4}
        />
        <KrajeeFileInput
          key={editingId ?? "new"}
          label="Imagem"
          folder="modalities"
          value={imageUrl}
          onChange={setImageUrl}
          preview="wide"
        />
        <FieldLabel htmlFor="modality-order">Ordem</FieldLabel>
        <Input
          id="modality-order"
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
            [fieldErrors.order ? "modality-order-err" : null, "modality-order-hint"]
              .filter(Boolean)
              .join(" ") || undefined
          }
        />
        <FieldError id="modality-order-err">{fieldErrors.order}</FieldError>
        <FieldHint id="modality-order-hint">{ORDER_FIELD_HINT}</FieldHint>
        <FieldLabel htmlFor="modality-category">Categoria</FieldLabel>
        <select
          id="modality-category"
          className={SELECT_CLASS}
          value={form.category ?? ""}
          onChange={(e) =>
            setForm((f) => ({ ...f, category: isModalityCategory(e.target.value) ? e.target.value : "" }))
          }
          aria-describedby="modality-category-hint"
        >
          <option value="">Sem categoria</option>
          {MODALITY_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {MODALITY_CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
        <FieldHint id="modality-category-hint">
          O assistente do site agrupa as modalidades por categoria quando as lista.
        </FieldHint>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.published}
            onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))}
          />
          Publicado no site
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm sm:pointer-fine:min-h-0">
          <input
            type="checkbox"
            name="featuredOnHome"
            checked={form.featuredOnHome}
            onChange={(e) => {
              const featuredOnHome = e.target.checked;
              setFieldErrors((prev) => {
                const { featuredOnHome: _f, ...rest } = prev;
                return rest;
              });
              setForm((f) => ({ ...f, featuredOnHome }));
            }}
            aria-invalid={fieldErrors.featuredOnHome ? true : undefined}
            aria-describedby={
              fieldErrors.featuredOnHome
                ? "modality-home-err modality-home-hint"
                : "modality-home-hint"
            }
          />
          Mostrar na página inicial
        </label>
        <FieldError id="modality-home-err">{fieldErrors.featuredOnHome}</FieldError>
        <FieldHint id="modality-home-hint">
          Até {featuredMax} modalidades, pela ordem acima. Sem nenhuma escolhida, a página
          inicial mostra as {featuredMax} primeiras publicadas.
        </FieldHint>
            {editingId ? (
              <div className="mt-6">
              <EntityTranslationsPanel
                entityType="modality"
                entityId={editingId}
                disabled={dirty}
                onDirtyChange={setTranslationDirty}
                disabledReason={UNSAVED_PT_REASON}
                fields={[
                  { field: "name", ptValue: form.name },
                  { field: "shortDescription", ptValue: form.shortDescription },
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
              <Button type="submit" form="modality-form" disabled={button.disabled}>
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