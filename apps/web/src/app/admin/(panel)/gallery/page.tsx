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
import { buildDeleteConfirm, galleryItemLabel } from "@/lib/admin-delete";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { nextListOrder, ORDER_FIELD_HINT } from "@/lib/next-list-order";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { cn, mediaUrl } from "@/lib/utils";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import { can } from "@vh/shared";
import { TranslationStatusBadges } from "@/components/admin/translation-status-badges";
import { useTranslationSummary } from "@/hooks/use-translation-summary";
import { useDeeplStatus } from "@/hooks/use-deepl-status";
import { useAdminEditQuery, scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { normalizeRole } from "@/lib/roles";

type Item = {
  id: string;
  imageKey: string;
  alt?: string | null;
  album?: string | null;
  sortOrder?: number;
  published?: boolean;
};

export default function AdminGalleryPage() {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const canTranslate = can(
    normalizeRole((session?.user as { role?: string } | undefined)?.role),
    "sistema.traducoes",
  );
  const { summary, refresh: refreshTranslationSummary } = useTranslationSummary(
    "gallery_item",
    canTranslate,
  );
  const { deeplConfigured } = useDeeplStatus(canTranslate);
  const { loading, runLoad } = useListLoading();
  const [items, setItems] = useState<Item[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [imageKey, setImageKey] = useState<string | null>(null);
  const [alt, setAlt] = useState("");
  const [album, setAlbum] = useState("");
  const [sortOrder, setSortOrder] = useState("1");
  const [published, setPublished] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<{ image?: string; order?: string }>({});
  const { toast, dismiss, saving, run, showError, showSuccess } = useAdminSave();
  const [translating, setTranslating] = useState(false);
  const { dirty, markClean } = useDirtyState({ imageKey, alt, album, sortOrder, published });
  // Unsaved text in a translation tab counts as unsaved work too.
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  useAdminFormDraft({
    screen: "gallery",
    draftId: modalOpen ? (editingId ?? "new") : null,
    value: { imageKey, alt, album, sortOrder, published },
    dirty,
    onRestore: (draft) => {
      setImageKey(draft.imageKey);
      setAlt(draft.alt);
      setAlbum(draft.album);
      setSortOrder(draft.sortOrder);
      setPublished(draft.published);
    },
  });
  const button = saveButtonState({
    saving: saving || translating,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : "Adicionar à galeria",
  });

  const albumSuggestions = useMemo(() => {
    const names = items
      .map((i) => i.album?.trim())
      .filter((name): name is string => Boolean(name));
    return [...new Set(names)].sort((a, b) => a.localeCompare(b, "pt"));
  }, [items]);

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

  function buildGalleryPayload(formEl: HTMLFormElement | null): Record<string, unknown> | null {
    const nextErrors: { image?: string; order?: string } = {};
    if (!imageKey) nextErrors.image = "Escolhe uma imagem.";
    if (sortOrder.trim() === "" || !Number.isInteger(Number(sortOrder)) || Number(sortOrder) < 0) {
      nextErrors.order = "Indica uma ordem inteira igual ou superior a zero.";
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      if (formEl) requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    if (formEl && !formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    return {
      imageKey,
      alt: normalizeTextInput(alt) || null,
      album: normalizeTextInput(album) || null,
      sortOrder: Number(sortOrder) || 0,
      published,
    };
  }

  async function onSaveAndTranslate() {
    if (saving || translating) return;
    if (editingId && !dirty) return;
    const formEl = document.getElementById("gallery-form") as HTMLFormElement | null;
    const payload = buildGalleryPayload(formEl);
    if (!payload) return;
    setTranslating(true);
    try {
      const outcome = await saveAndTranslate({
        entityType: "gallery_item",
        save: async () => {
          if (editingId) {
            await adminFetch(`/api/admin/gallery/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            });
            return editingId;
          }
          const created = await adminFetch<Item>("/api/admin/gallery", {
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
    const data = await adminFetch<Item[]>("/api/admin/gallery");
    setItems(data);
    return data;
  }

  function emptyCreateState(list: Item[]) {
    return {
      imageKey: null as string | null,
      alt: "",
      album: "",
      sortOrder: String(nextListOrder(list.map((i) => i.sortOrder))),
      published: true,
    };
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

  function applyForm(next: {
    imageKey: string | null;
    alt: string;
    album: string;
    sortOrder: string;
    published: boolean;
  }) {
    setImageKey(next.imageKey);
    setAlt(next.alt);
    setAlbum(next.album);
    setSortOrder(next.sortOrder);
    setPublished(next.published);
    markClean(next);
  }

  function resetForm(list?: Item[]) {
    const source = Array.isArray(list) ? list : items;
    clearAdminFormDraft("gallery", editingId ?? "new");
    setModalOpen(false);
    setEditingId(null);
    setFieldErrors({});
    applyForm(emptyCreateState(source));
  }

  function openNew() {
    setEditingId(null);
    setFieldErrors({});
    applyForm(emptyCreateState(items));
    setModalOpen(true);
  }

  async function closeModal() {
    if ((dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    clearAdminFormDraft("gallery", editingId ?? "new");
    setModalOpen(false);
    setEditingId(null);
    setFieldErrors({});
  }

  async function startEdit(item: Item) {
    if (
      (dirty || translationDirty) &&
      modalOpen &&
      !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))
    ) {
      return;
    }
    setEditingId(item.id);
    setFieldErrors({});
    applyForm({
      imageKey: item.imageKey,
      alt: item.alt ?? "",
      album: item.album ?? "",
      sortOrder: String(item.sortOrder ?? 0),
      published: item.published ?? true,
    });
    setModalOpen(true);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving || translating) return;
    const formEl = e.currentTarget;
    const payload = buildGalleryPayload(formEl);
    if (!payload) return;
    const ok = await run(
      () =>
        editingId
          ? adminFetch(`/api/admin/gallery/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            })
          : adminFetch("/api/admin/gallery", {
              method: "POST",
              body: JSON.stringify(payload),
            }),
      { tags: ADMIN_AREA_TAGS.gallery },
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
    if (!(await confirmDanger({ text: buildDeleteConfirm(label, "esta imagem") }))) return;
    const ok = await run(() => adminFetch(`/api/admin/gallery/${id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.gallery,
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

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl sm:text-5xl">Galeria</h1>
        <Button type="button" onClick={openNew}>
          Nova imagem
        </Button>
      </div>

      <AdminListBody
        loading={loading}
        empty={!loading && items.length === 0}
        emptyTitle="Ainda sem imagens"
        emptyDescription="Adiciona a primeira imagem à galeria."
        actionLabel="Nova imagem"
        onAction={openNew}
        skeletonCols={4}
      >
        <ul className="space-y-2">
          {[...items]
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
            .map((item) => (
            <li
              key={item.id}
              className="flex cursor-pointer flex-col gap-3 border border-line bg-panel p-4 text-sm text-cream hover:bg-panel-2/50 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              onDoubleClick={(e) => {
                if (shouldHandleRowDoubleClick(e)) void startEdit(item);
              }}
            >
              <div className="flex min-w-0 items-center gap-3">
                {mediaUrl(item.imageKey) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={mediaUrl(item.imageKey)!}
                    alt={item.alt ?? ""}
                    className="h-14 w-14 shrink-0 object-cover"
                  />
                ) : null}
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {item.alt || item.imageKey}
                    {item.published === false && (
                      <span className="ml-2 text-xs font-normal text-muted">rascunho</span>
                    )}
                  </p>
                  {canTranslate ? (
                    <TranslationStatusBadges
                      summary={summary?.items[item.id]}
                      onClick={() => {
                        void startEdit(item);
                        scrollToTranslationsSection();
                      }}
                    />
                  ) : null}
                  {item.album && <p className="text-muted">{item.album}</p>}
                </div>
              </div>
              <div className="flex shrink-0 gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
                <Button size="sm" variant="outline" onClick={() => startEdit(item)}>
                  Editar
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => remove(item.id, galleryItemLabel(item))}
                >
                  Apagar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </AdminListBody>

      {modalOpen ? (
        <AdminModal
          title={editingId ? "Editar imagem" : "Nova imagem"}
          onClose={() => {
            void closeModal();
          }}
          size="lg"
        >
          <form
            key={editingId ?? "new"}
            id="gallery-form"
            onSubmit={onSubmit}
            className="grid gap-3"
            noValidate
          >
        <KrajeeFileInput
          key={editingId ?? "new"}
          label="Imagem"
          folder="gallery"
          value={imageKey}
          onChange={(key) => {
            setImageKey(key);
            if (key) setFieldErrors((prev) => ({ ...prev, image: undefined }));
          }}
          aspect={null}
          optional={false}
          invalid={Boolean(fieldErrors.image)}
          describedBy={fieldErrors.image ? "gallery-image-err" : undefined}
        />
        <FieldError id="gallery-image-err">{fieldErrors.image}</FieldError>
        <FieldLabel htmlFor="gallery-alt">Descrição da foto</FieldLabel>
        <Input id="gallery-alt" value={alt} onChange={(e) => setAlt(e.target.value)} />
        <FieldLabel htmlFor="gallery-album">Álbum</FieldLabel>
        <Input
          id="gallery-album"
          value={album}
          onChange={(e) => setAlbum(e.target.value)}
          placeholder="opcional"
        />
        {albumSuggestions.length > 0 ? (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {albumSuggestions.map((name) => (
                <button
                  key={name}
                  type="button"
                  className={cn(
                    "min-h-9 rounded-md border border-line-strong px-3 py-1 text-xs text-cream transition hover:border-accent hover:text-accent-bright",
                    album.trim() === name && "border-accent bg-accent/15 text-accent-bright",
                  )}
                  onClick={() => setAlbum(name)}
                >
                  {name}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted">
              Os álbuns agrupam fotos na galeria pública e permitem filtrar por tema ou evento.
            </p>
          </div>
        ) : (
          <p className="text-xs text-muted">
            Os álbuns agrupam fotos na galeria pública e permitem filtrar por tema ou evento.
          </p>
        )}
        <FieldLabel htmlFor="gallery-order">Ordem</FieldLabel>
        <Input
          id="gallery-order"
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          value={sortOrder}
          onChange={(e) => {
            setSortOrder(e.target.value);
            setFieldErrors((prev) => ({ ...prev, order: undefined }));
          }}
          aria-invalid={fieldErrors.order ? true : undefined}
          aria-describedby={
            [fieldErrors.order ? "gallery-order-err" : null, "gallery-order-hint"]
              .filter(Boolean)
              .join(" ") || undefined
          }
          required
        />
        <FieldError id="gallery-order-err">{fieldErrors.order}</FieldError>
        <FieldHint id="gallery-order-hint">{ORDER_FIELD_HINT}</FieldHint>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={published}
            onChange={(e) => setPublished(e.target.checked)}
          />
          Publicado no site
        </label>
            {editingId ? (
              <div className="mt-6">
                <EntityTranslationsPanel
                  entityType="gallery_item"
                  entityId={editingId}
                  disabled={dirty}
                  onDirtyChange={setTranslationDirty}
                  disabledReason={UNSAVED_PT_REASON}
                  fields={[{ field: "alt", ptValue: alt }]}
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
              <Button type="submit" form="gallery-form" disabled={button.disabled || !imageKey}>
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