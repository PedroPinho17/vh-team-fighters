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
import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { ORDER_FIELD_HINT } from "@/lib/next-list-order";
import { Pager } from "@/components/admin/pager";
import { ADMIN_LIST_PAGE_SIZE, fetchAdminPage, type AdminPage } from "@/lib/admin-page";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { GalleryVideoField } from "@/components/admin/gallery-video-field";
import { cn, mediaUrl } from "@/lib/utils";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import { can } from "@vh/shared";
import { TranslationStatusBadges } from "@/components/admin/translation-status-badges";
import { useTranslationSummary } from "@/hooks/use-translation-summary";
import { useDeeplStatus } from "@/hooks/use-deepl-status";
import { useAdminEditQuery, scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { normalizeRole } from "@/lib/roles";
import {
  GalleryAlbumPicker,
  GalleryAlbumsAdmin,
  photoAlbumPayload,
  type AdminGalleryAlbum,
} from "@/components/admin/gallery-albums-admin";

type GalleryPage = AdminPage<Item> & { nextSortOrder: number };

type Item = {
  id: string;
  imageKey: string;
  /** Gallery video; imageKey is then its cover. */
  videoKey?: string | null;
  alt?: string | null;
  albumId?: string | null;
  album?: { id: string; name: string; slug?: string } | null;
  sortOrder?: number;
  published?: boolean;
};

type GalleryTab = "photos" | "albums";

type ItemKind = "photo" | "video";

const GALLERY_TABS: ReadonlyArray<{ id: GalleryTab; label: string }> = [
  { id: "photos", label: "Fotos e vídeos" },
  { id: "albums", label: "Álbuns" },
];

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
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  /** Default order of a new photo, computed by the API over every photo (not this page). */
  const [nextOrder, setNextOrder] = useState(1);
  const [tab, setTab] = useState<GalleryTab>("photos");
  const [albums, setAlbums] = useState<AdminGalleryAlbum[]>([]);
  const [albumsLoading, setAlbumsLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [imageKey, setImageKey] = useState<string | null>(null);
  const [kind, setKind] = useState<ItemKind>("photo");
  const [videoKey, setVideoKey] = useState<string | null>(null);
  const [alt, setAlt] = useState("");
  const [albumId, setAlbumId] = useState<string | null>(null);
  const [newAlbumName, setNewAlbumName] = useState("");
  const [sortOrder, setSortOrder] = useState("1");
  const [published, setPublished] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<{ image?: string; video?: string; order?: string }>({});
  const { toast, dismiss, saving, run, showError, showSuccess } = useAdminSave();
  const [translating, setTranslating] = useState(false);
  const { dirty, markClean } = useDirtyState({
    imageKey,
    kind,
    videoKey,
    alt,
    albumId,
    newAlbumName,
    sortOrder,
    published,
  });
  // Unsaved text in a translation tab counts as unsaved work too.
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  useAdminFormDraft({
    screen: "gallery",
    draftId: modalOpen ? (editingId ?? "new") : null,
    value: { imageKey, kind, videoKey, alt, albumId, newAlbumName, sortOrder, published },
    dirty,
    onRestore: (draft) => {
      setImageKey(draft.imageKey);
      setKind(draft.kind === "video" ? "video" : "photo");
      setVideoKey(draft.videoKey ?? null);
      setAlt(draft.alt);
      setAlbumId(draft.albumId ?? null);
      setNewAlbumName(draft.newAlbumName ?? "");
      setSortOrder(draft.sortOrder);
      setPublished(draft.published);
    },
  });
  const button = saveButtonState({
    saving: saving || translating,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : "Adicionar à galeria",
  });


  useAdminEditQuery({
    ready: !loading,
    onOpen: (id, focusTranslations) => {
      void (async () => {
        // The photo may be on another page of the list: read it by id.
        const item =
          items.find((i) => i.id === id) ??
          (await adminFetch<Item>(`/api/admin/gallery/${encodeURIComponent(id)}`).catch(() => null));
        if (!item) return;
        await startEdit(item);
        if (focusTranslations) scrollToTranslationsSection();
      })();
    },
  });

  function buildGalleryPayload(formEl: HTMLFormElement | null): Record<string, unknown> | null {
    const nextErrors: { image?: string; video?: string; order?: string } = {};
    if (kind === "video" && !videoKey) nextErrors.video = "Carrega um vídeo.";
    if (!imageKey) nextErrors.image = kind === "video" ? "Escolhe uma imagem de capa." : "Escolhe uma imagem.";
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
      videoKey: kind === "video" ? videoKey : null,
      alt: normalizeTextInput(alt) || null,
      ...photoAlbumPayload(albums, albumId, newAlbumName),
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
      void loadAlbums();
      void refreshTranslationSummary();
    } catch (err) {
      showError(err instanceof Error ? err.message : null);
    } finally {
      setTranslating(false);
    }
  }

  async function load(target = page) {
    const data = await fetchAdminPage<Item, GalleryPage>("/api/admin/gallery", target);
    setItems(data.items);
    setPage(data.page);
    setTotal(data.total);
    setNextOrder(data.nextSortOrder);
    return data;
  }

  async function loadAlbums() {
    try {
      setAlbums(await adminFetch<AdminGalleryAlbum[]>("/api/admin/gallery-albums"));
    } catch (err) {
      console.error(err);
    } finally {
      setAlbumsLoading(false);
    }
  }

  /** Album changes rename or empty albums on photos too: reload both lists. */
  async function reloadAfterAlbumChange() {
    await Promise.all([loadAlbums(), load().catch(console.error)]);
  }

  function emptyCreateState(order: number) {
    return {
      imageKey: null as string | null,
      kind: "photo" as ItemKind,
      videoKey: null as string | null,
      alt: "",
      albumId: null as string | null,
      newAlbumName: "",
      sortOrder: String(order),
      published: true,
    };
  }

  useEffect(() => {
    if (userId) {
      runLoad(async () => {
        const data = await load();
        resetForm(data);
      }).catch(console.error);
      void loadAlbums();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial list + create prefill
  }, [userId, runLoad]);

  function applyForm(next: {
    imageKey: string | null;
    kind: ItemKind;
    videoKey: string | null;
    alt: string;
    albumId: string | null;
    newAlbumName: string;
    sortOrder: string;
    published: boolean;
  }) {
    setImageKey(next.imageKey);
    setKind(next.kind);
    setVideoKey(next.videoKey);
    setAlt(next.alt);
    setAlbumId(next.albumId);
    setNewAlbumName(next.newAlbumName);
    setSortOrder(next.sortOrder);
    setPublished(next.published);
    markClean(next);
  }

  function resetForm(data?: GalleryPage) {
    const order = data?.nextSortOrder ?? nextOrder;
    clearAdminFormDraft("gallery", editingId ?? "new");
    setModalOpen(false);
    setEditingId(null);
    setFieldErrors({});
    applyForm(emptyCreateState(order));
  }

  function openNew() {
    setEditingId(null);
    setFieldErrors({});
    applyForm(emptyCreateState(nextOrder));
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
      kind: item.videoKey ? "video" : "photo",
      videoKey: item.videoKey ?? null,
      alt: item.alt ?? "",
      albumId: item.album?.id ?? item.albumId ?? null,
      newAlbumName: "",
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
      void loadAlbums();
    }
  }

  async function remove(id: string, label: string) {
    const what = items.find((i) => i.id === id)?.videoKey ? "este vídeo" : "esta imagem";
    if (!(await confirmDanger({ text: buildDeleteConfirm(label, what) }))) return;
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
      void loadAlbums();
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl sm:text-5xl">Galeria</h1>
        {tab === "photos" ? (
          <Button type="button" onClick={openNew}>
            Nova imagem ou vídeo
          </Button>
        ) : null}
      </div>

      <div
        role="tablist"
        aria-label="Secções da galeria"
        className="flex flex-wrap gap-2 border-b border-line pb-2"
      >
        {GALLERY_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`gallery-tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls={`gallery-panel-${item.id}`}
            className={cn(
              "min-h-11 rounded-md px-3 py-2 text-sm",
              tab === item.id ? "bg-accent text-white" : "bg-panel text-cream hover:bg-panel/80",
            )}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id="gallery-panel-albums"
        aria-labelledby="gallery-tab-albums"
        hidden={tab !== "albums"}
      >
        <GalleryAlbumsAdmin
          albums={albums}
          loading={albumsLoading}
          onChanged={reloadAfterAlbumChange}
          canTranslate={canTranslate}
          deeplConfigured={deeplConfigured}
          onRequestShow={() => setTab("albums")}
        />
      </div>

      <div
        role="tabpanel"
        id="gallery-panel-photos"
        aria-labelledby="gallery-tab-photos"
        hidden={tab !== "photos"}
      >
      <AdminListBody
        loading={loading}
        empty={!loading && items.length === 0}
        emptyTitle="Ainda sem imagens"
        emptyDescription="Adiciona a primeira imagem ou vídeo à galeria."
        actionLabel="Nova imagem ou vídeo"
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
                    {item.videoKey ? (
                      <span className="ml-2 rounded bg-accent/20 px-1.5 py-0.5 text-xs font-normal text-cream">
                        vídeo
                      </span>
                    ) : null}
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
                  {item.album?.name ? <p className="text-muted">{item.album.name}</p> : null}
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
      {total > 0 && (
        <div className="mt-3">
          <Pager
            page={page}
            limit={ADMIN_LIST_PAGE_SIZE}
            total={total}
            shown={items.length}
            busy={loading}
            onPageChange={(next) => void runLoad(async () => {
              await load(next);
            }).catch(console.error)}
          />
        </div>
      )}
      </div>

      {modalOpen ? (
        <AdminModal
          title={
            editingId
              ? kind === "video"
                ? "Editar vídeo"
                : "Editar imagem"
              : kind === "video"
                ? "Novo vídeo"
                : "Nova imagem"
          }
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
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium text-cream">Tipo</legend>
          <div className="flex flex-wrap gap-4">
            {(
              [
                ["photo", "Foto"],
                ["video", "Vídeo"],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="gallery-kind"
                  value={value}
                  checked={kind === value}
                  onChange={() => {
                    setKind(value);
                    setFieldErrors((prev) => ({ ...prev, video: undefined, image: undefined }));
                  }}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        {kind === "video" ? (
          <>
            <GalleryVideoField
              videoKey={videoKey}
              onUploaded={({ videoKey: key, posterKey }) => {
                setVideoKey(key);
                if (posterKey) setImageKey(posterKey);
                setFieldErrors((prev) => ({
                  ...prev,
                  video: undefined,
                  image: posterKey ? undefined : prev.image,
                }));
              }}
              onRemove={() => setVideoKey(null)}
              invalid={Boolean(fieldErrors.video)}
              describedBy={fieldErrors.video ? "gallery-video-err" : undefined}
            />
            <FieldError id="gallery-video-err">{fieldErrors.video}</FieldError>
          </>
        ) : null}
        <KrajeeFileInput
          key={editingId ?? "new"}
          label={kind === "video" ? "Imagem de capa" : "Imagem"}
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
        <FieldLabel htmlFor="gallery-alt">{kind === "video" ? "Descrição do vídeo" : "Descrição da foto"}</FieldLabel>
        <Input id="gallery-alt" value={alt} onChange={(e) => setAlt(e.target.value)} />
        <GalleryAlbumPicker
          albums={albums}
          albumId={albumId}
          newAlbumName={newAlbumName}
          onSelect={(id) => {
            setAlbumId(id);
            setNewAlbumName("");
          }}
          onNewAlbumNameChange={setNewAlbumName}
        />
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