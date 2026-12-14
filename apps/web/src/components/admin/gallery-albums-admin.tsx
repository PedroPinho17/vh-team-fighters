"use client";

import { FormEvent, useRef, useState } from "react";
import { AdminToast } from "@/components/admin/admin-toast";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import { TranslationStatusBadges } from "@/components/admin/translation-status-badges";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { useTranslationSummary } from "@/hooks/use-translation-summary";
import { useAdminEditQuery, scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { focusFirstInvalidField } from "@/lib/form-ux";
import { nextListOrder, ORDER_FIELD_HINT } from "@/lib/next-list-order";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { cn, mediaUrl } from "@/lib/utils";
import { GALLERY_ALBUM_CATEGORIES, GALLERY_ALBUM_CATEGORY_LABELS, type GalleryAlbumCategory } from "@vh/shared";

export type AdminGalleryAlbum = {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  photoCount?: number;
  /** Photo chosen as cover; null = the first published photo. */
  coverItemId?: string | null;
  /** Cover the site shows (chosen or first published photo); null = the club's brand cover. */
  coverKey?: string | null;
  /** Fixed category shown as a pill on the site; null = none. */
  category?: GalleryAlbumCategory | null;
};

/** Category pills of the album form: «Sem categoria» plus the fixed list. */
export function AlbumCategoryPicker({
  value,
  onChange,
}: {
  value: GalleryAlbumCategory | null;
  onChange: (value: GalleryAlbumCategory | null) => void;
}) {
  const options: { value: GalleryAlbumCategory | null; label: string }[] = [
    { value: null, label: "Sem categoria" },
    ...GALLERY_ALBUM_CATEGORIES.map((c) => ({ value: c, label: GALLERY_ALBUM_CATEGORY_LABELS[c] })),
  ];
  return (
    <fieldset className="space-y-2" aria-describedby="gallery-album-category-hint">
      <legend className="text-sm font-medium text-cream">Categoria</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const checked = value === option.value;
          return (
            <label
              key={option.value ?? "none"}
              className={cn(
                "inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm transition focus-within:ring-2 focus-within:ring-accent",
                checked ? "border-accent bg-accent-soft text-cream" : "border-line text-muted hover:border-line-strong",
              )}
            >
              <input
                type="radio"
                name="gallery-album-category"
                className="sr-only"
                checked={checked}
                onChange={() => onChange(option.value)}
              />
              {option.label}
            </label>
          );
        })}
      </div>
      <FieldHint id="gallery-album-category-hint">Aparece no site como etiqueta por cima do nome do álbum.</FieldHint>
    </fieldset>
  );
}

/** Album row thumbnail: the cover the site shows, or a plain tile when there is none yet. */
function AlbumListCover({ coverKey }: { coverKey?: string | null }) {
  const src = mediaUrl(coverKey ?? null);
  if (!src) {
    return (
      <span
        className="flex h-14 w-14 shrink-0 items-center justify-center border border-dashed border-line-strong bg-ink text-center text-[10px] uppercase leading-tight tracking-wide text-muted"
        data-testid="album-list-cover"
      >
        Sem capa
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" loading="lazy" className="h-14 w-14 shrink-0 object-cover" data-testid="album-list-cover" />
  );
}

/** A photo of the album, for the cover picker (GET /api/admin/gallery-albums/:id/photos). */
export type AlbumCoverPhoto = {
  id: string;
  imageKey: string;
  videoKey?: string | null;
  alt?: string | null;
  published?: boolean;
};

export const ALBUM_PHOTOS_LOAD_ERROR = "Não foi possível carregar as fotos do álbum. Fecha e abre o álbum de novo.";

/** Accessible name of a photo tile in the cover picker. */
export function coverPhotoLabel(photo: AlbumCoverPhoto, index: number): string {
  const parts = [`Foto ${index + 1}`];
  if (photo.alt?.trim()) parts[0] += `: ${photo.alt.trim()}`;
  if (photo.videoKey) parts.push("vídeo");
  if (photo.published === false) parts.push("não publicada");
  return parts.length > 1 ? `${parts[0]} (${parts.slice(1).join(", ")})` : parts[0];
}

const COVER_TILE =
  "relative aspect-square overflow-hidden rounded-md border border-line-strong bg-panel-2 text-xs text-cream transition hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
const COVER_TILE_ON = "border-accent ring-2 ring-accent";

type CoverPickerProps = {
  /** null while loading. */
  photos: readonly AlbumCoverPhoto[] | null;
  value: string | null;
  onChange: (id: string | null) => void;
  error?: string;
};

/** Album form: «Automática» (first published photo) or one of the album's photos. */
export function AlbumCoverPicker({ photos, value, onChange, error }: CoverPickerProps) {
  return (
    <div className="space-y-2">
      <p id="gallery-album-cover-label" className="text-sm font-medium text-cream/85">
        Capa
      </p>
      {photos === null ? (
        <p className="text-sm text-muted" role="status">
          A carregar as fotos do álbum...
        </p>
      ) : photos.length === 0 ? (
        <p className="text-sm text-muted">
          Este álbum ainda não tem fotos. Até lá, o site mostra a capa com o nome do clube.
        </p>
      ) : (
        <div
          className="grid grid-cols-3 gap-2 sm:grid-cols-4"
          role="group"
          aria-labelledby="gallery-album-cover-label"
          aria-describedby="gallery-album-cover-hint"
        >
          <button
            type="button"
            aria-pressed={value === null}
            className={cn(COVER_TILE, "flex flex-col items-center justify-center gap-1 p-2 text-center", value === null && COVER_TILE_ON)}
            onClick={() => onChange(null)}
          >
            <span className="font-semibold">Automática</span>
            <span className="text-muted">primeira foto</span>
          </button>
          {photos.map((photo, index) => {
            const src = mediaUrl(photo.imageKey);
            return (
              <button
                key={photo.id}
                type="button"
                aria-pressed={value === photo.id}
                aria-label={coverPhotoLabel(photo, index)}
                className={cn(COVER_TILE, value === photo.id && COVER_TILE_ON)}
                onClick={() => onChange(photo.id)}
              >
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : null}
                {photo.videoKey || photo.published === false ? (
                  <span className="absolute inset-x-1 bottom-1 truncate rounded bg-ink/85 px-1 py-0.5 text-[10px] uppercase tracking-wide">
                    {[photo.videoKey ? "vídeo" : null, photo.published === false ? "não publicada" : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
      <FieldHint id="gallery-album-cover-hint">
        Aparece no cartão do álbum e no topo da página do álbum. «Automática» usa a primeira foto publicada; uma foto
        não publicada só passa a ser a capa quando for publicada.
      </FieldHint>
      <FieldError id="gallery-album-cover-err">{error}</FieldError>
    </div>
  );
}

export const ALBUM_NAME_REQUIRED = "Escreve o nome do álbum.";
export const ALBUM_NAME_TAKEN = "Já existe um álbum com este nome.";
export const ALBUM_DELETE_CONFIRM = "Apagar o álbum? As fotos ficam sem álbum.";
const ALBUM_NAME_MAX = 80;

/** Trimmed name with single spaces (same cleanup as the API). */
export function cleanAlbumName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

/** Same rule as the API: names compare without case and extra spaces. */
export function albumNameKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function findAlbumByName(
  albums: readonly AdminGalleryAlbum[],
  name: string,
): AdminGalleryAlbum | undefined {
  const key = albumNameKey(name);
  if (!key) return undefined;
  return albums.find((album) => albumNameKey(album.name) === key);
}

export function sortAlbums(albums: readonly AdminGalleryAlbum[]): AdminGalleryAlbum[] {
  return [...albums].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "pt"),
  );
}

/**
 * Album part of the photo payload: a typed new name that already exists (any case) picks that
 * album; a really new name is sent as `albumName` (the API creates it); otherwise the chosen
 * album id, or null for no album.
 */
export function photoAlbumPayload(
  albums: readonly AdminGalleryAlbum[],
  albumId: string | null,
  newAlbumName: string,
): { albumId: string | null } | { albumName: string } {
  const typed = cleanAlbumName(newAlbumName);
  if (!typed) return { albumId };
  const match = findAlbumByName(albums, typed);
  return match ? { albumId: match.id } : { albumName: typed };
}

type PickerProps = {
  albums: readonly AdminGalleryAlbum[];
  albumId: string | null;
  newAlbumName: string;
  onSelect: (albumId: string | null) => void;
  onNewAlbumNameChange: (value: string) => void;
};

/** Photo form: pick an album (or none), or type a new album name. */
export function GalleryAlbumPicker({
  albums,
  albumId,
  newAlbumName,
  onSelect,
  onNewAlbumNameChange,
}: PickerProps) {
  const typed = cleanAlbumName(newAlbumName);
  const match = typed ? findAlbumByName(albums, typed) : undefined;
  // A new name selects no chip (not even «Sem álbum»).
  const selected: string | null | undefined = typed ? match?.id : albumId;
  const choices = [{ id: null as string | null, name: "Sem álbum" }, ...sortAlbums(albums)];
  return (
    <>
      <p id="gallery-album-label" className="text-sm font-medium text-cream/85">
        Álbum
      </p>
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-labelledby="gallery-album-label"
        aria-describedby="gallery-album-hint"
      >
        {choices.map((choice) => (
          <button
            key={choice.id ?? "none"}
            type="button"
            aria-pressed={selected === choice.id}
            className={cn(
              "min-h-9 rounded-md border border-line-strong px-3 py-1 text-xs text-cream transition hover:border-accent hover:text-accent-bright",
              selected === choice.id && "border-accent bg-accent/15 text-accent-bright",
            )}
            onClick={() => onSelect(choice.id)}
          >
            {choice.name}
          </button>
        ))}
      </div>
      <FieldHint id="gallery-album-hint">
        Os álbuns agrupam fotos na galeria pública e permitem filtrar por tema ou evento.
      </FieldHint>
      <FieldLabel htmlFor="gallery-album-new">Criar álbum novo</FieldLabel>
      <Input
        id="gallery-album-new"
        value={newAlbumName}
        maxLength={ALBUM_NAME_MAX}
        onChange={(e) => onNewAlbumNameChange(e.target.value)}
        placeholder="Nome do álbum novo (opcional)"
        aria-describedby="gallery-album-new-hint"
      />
      <FieldHint id="gallery-album-new-hint">
        {typed
          ? match
            ? `Já existe: a foto fica no álbum «${match.name}».`
            : `O álbum «${typed}» é criado ao guardar.`
          : "Se já existir um álbum com este nome, a foto entra nesse álbum."}
      </FieldHint>
    </>
  );
}

function photoCountLabel(count: number): string {
  return count === 1 ? "1 foto" : `${count} fotos`;
}

type Props = {
  albums: AdminGalleryAlbum[];
  loading: boolean;
  /** Reload albums (and photos, whose album names may change). */
  onChanged: () => Promise<void> | void;
  canTranslate: boolean;
  deeplConfigured: boolean;
  /** `?album=<id>` from the translations screen: show this tab first. */
  onRequestShow: () => void;
};

/** «Álbuns» tab of /admin/gallery: list, create, rename, order, translate and delete albums. */
export function GalleryAlbumsAdmin({
  albums,
  loading,
  onChanged,
  canTranslate,
  deeplConfigured,
  onRequestShow,
}: Props) {
  const { summary, refresh: refreshSummary } = useTranslationSummary("gallery_album", canTranslate);
  const { toast, dismiss, saving, run, showError, showSuccess } = useAdminSave();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [sortOrder, setSortOrder] = useState("1");
  const [coverItemId, setCoverItemId] = useState<string | null>(null);
  const [category, setCategory] = useState<GalleryAlbumCategory | null>(null);
  const [coverPhotos, setCoverPhotos] = useState<AlbumCoverPhoto[] | null>(null);
  const [errors, setErrors] = useState<{ name?: string; order?: string; cover?: string }>({});
  const [translating, setTranslating] = useState(false);
  const [translationDirty, setTranslationDirty] = useState(false);
  /** Album whose photos are loading: a late answer for another album is ignored. */
  const loadingPhotosFor = useRef<string | null>(null);
  const { dirty, markClean } = useDirtyState({ name, sortOrder, coverItemId, category });
  useUnsavedChangesWarning(modalOpen && (dirty || translationDirty), saving);

  const button = saveButtonState({
    saving: saving || translating,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : "Criar álbum",
  });
  const sorted = sortAlbums(albums);

  useAdminEditQuery({
    param: "album",
    ready: !loading,
    onOpen: (id, focusTranslations) => {
      const album = albums.find((a) => a.id === id);
      if (!album) return;
      onRequestShow();
      void (async () => {
        await startEdit(album);
        if (focusTranslations) scrollToTranslationsSection();
      })();
    },
  });

  function applyForm(next: {
    name: string;
    sortOrder: string;
    coverItemId: string | null;
    category: GalleryAlbumCategory | null;
  }) {
    setName(next.name);
    setSortOrder(next.sortOrder);
    setCoverItemId(next.coverItemId);
    setCategory(next.category);
    // Same key order as useDirtyState above: the comparison is by value, key by key in order.
    markClean({ name: next.name, sortOrder: next.sortOrder, coverItemId: next.coverItemId, category: next.category });
  }

  function openNew() {
    loadingPhotosFor.current = null;
    setEditingId(null);
    setErrors({});
    setCoverPhotos(null);
    applyForm({ name: "", sortOrder: String(nextListOrder(albums.map((a) => a.sortOrder))), coverItemId: null, category: null });
    setModalOpen(true);
  }

  async function loadCoverPhotos(
    album: AdminGalleryAlbum,
    form: { name: string; sortOrder: string; category: GalleryAlbumCategory | null },
  ) {
    loadingPhotosFor.current = album.id;
    setCoverPhotos(null);
    try {
      const list = await adminFetch<AlbumCoverPhoto[]>(`/api/admin/gallery-albums/${album.id}/photos`);
      if (loadingPhotosFor.current !== album.id) return;
      setCoverPhotos(list);
      // A cover that left the album (or was deleted) shows as «Automática», unchanged.
      const saved = album.coverItemId ?? null;
      if (saved && !list.some((p) => p.id === saved)) applyForm({ ...form, coverItemId: null });
    } catch {
      if (loadingPhotosFor.current !== album.id) return;
      setCoverPhotos([]);
      setErrors((prev) => ({ ...prev, cover: ALBUM_PHOTOS_LOAD_ERROR }));
    }
  }

  async function startEdit(album: AdminGalleryAlbum) {
    if (modalOpen && (dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) {
      return;
    }
    setEditingId(album.id);
    setErrors({});
    const form = { name: album.name, sortOrder: String(album.sortOrder ?? 0), category: album.category ?? null };
    applyForm({ ...form, coverItemId: album.coverItemId ?? null });
    setModalOpen(true);
    void loadCoverPhotos(album, form);
  }

  async function closeModal() {
    if ((dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    loadingPhotosFor.current = null;
    setModalOpen(false);
    setEditingId(null);
    setErrors({});
  }

  function buildPayload(
    formEl: HTMLFormElement | null,
  ): { name: string; sortOrder: number; category: GalleryAlbumCategory | null } | null {
    const cleanName = cleanAlbumName(name);
    const next: { name?: string; order?: string } = {};
    if (!cleanName) next.name = ALBUM_NAME_REQUIRED;
    else if (cleanName.length > ALBUM_NAME_MAX) next.name = "O nome do álbum pode ter até 80 caracteres.";
    else {
      const other = findAlbumByName(albums, cleanName);
      if (other && other.id !== editingId) next.name = ALBUM_NAME_TAKEN;
    }
    if (sortOrder.trim() === "" || !Number.isInteger(Number(sortOrder)) || Number(sortOrder) < 0) {
      next.order = "Indica uma ordem inteira igual ou superior a zero.";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      if (formEl) requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    return { name: cleanName, sortOrder: Number(sortOrder), category };
  }

  async function persist(payload: {
    name: string;
    sortOrder: number;
    category: GalleryAlbumCategory | null;
  }): Promise<string> {
    if (editingId) {
      await adminFetch(`/api/admin/gallery-albums/${editingId}`, {
        method: "PUT",
        body: JSON.stringify({ ...payload, coverItemId }),
      });
      return editingId;
    }
    const created = await adminFetch<AdminGalleryAlbum>("/api/admin/gallery-albums", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return created.id;
  }

  async function afterSave() {
    setModalOpen(false);
    setEditingId(null);
    await onChanged();
    void refreshSummary();
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving || translating) return;
    const payload = buildPayload(e.currentTarget);
    if (!payload) return;
    const ok = await run(() => persist(payload), { tags: ADMIN_AREA_TAGS.gallery });
    if (ok) await afterSave();
  }

  async function onSaveAndTranslate() {
    if (saving || translating) return;
    if (editingId && !dirty) return;
    const payload = buildPayload(document.getElementById("gallery-album-form") as HTMLFormElement | null);
    if (!payload) return;
    setTranslating(true);
    try {
      const outcome = await saveAndTranslate({ entityType: "gallery_album", save: () => persist(payload) });
      showSuccess(outcome.message);
      await afterSave();
    } catch (err) {
      showError(err instanceof Error ? err.message : null);
    } finally {
      setTranslating(false);
    }
  }

  async function remove(album: AdminGalleryAlbum) {
    if (!(await confirmDanger({ text: ALBUM_DELETE_CONFIRM }))) return;
    const ok = await run(
      () => adminFetch(`/api/admin/gallery-albums/${album.id}`, { method: "DELETE" }),
      { tags: ADMIN_AREA_TAGS.gallery, kind: "delete" },
    );
    if (ok) {
      if (editingId === album.id) {
        setModalOpen(false);
        setEditingId(null);
      }
      await onChanged();
      void refreshSummary();
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-muted">
          Os álbuns agrupam fotos na galeria pública e permitem filtrar por tema ou evento.
        </p>
        <Button type="button" onClick={openNew}>
          Novo álbum
        </Button>
      </div>

      <AdminListBody
        loading={loading}
        empty={!loading && albums.length === 0}
        emptyTitle="Ainda sem álbuns"
        emptyDescription="Cria o primeiro álbum ou escolhe um nome de álbum ao adicionar uma foto."
        actionLabel="Novo álbum"
        onAction={openNew}
        skeletonCols={3}
      >
        <ul className="space-y-2" aria-label="Álbuns">
          {sorted.map((album) => (
            <li
              key={album.id}
              className="flex flex-col gap-3 border border-line bg-panel p-4 text-sm text-cream sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <AlbumListCover coverKey={album.coverKey} />
                <div className="min-w-0">
                  <p className="truncate font-medium">{album.name}</p>
                  <p className="text-muted">{photoCountLabel(album.photoCount ?? 0)}</p>
                  {canTranslate ? (
                    <TranslationStatusBadges
                      summary={summary?.items[album.id]}
                      onClick={() => {
                        void startEdit(album);
                        scrollToTranslationsSection();
                      }}
                    />
                  ) : null}
                </div>
              </div>
              <div className="flex shrink-0 gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
                <Button size="sm" variant="outline" onClick={() => void startEdit(album)}>
                  Editar
                </Button>
                <Button size="sm" variant="destructive" onClick={() => void remove(album)}>
                  Apagar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </AdminListBody>

      {modalOpen ? (
        <AdminModal
          title={editingId ? "Editar álbum" : "Novo álbum"}
          onClose={() => {
            void closeModal();
          }}
          size="md"
        >
          <form
            key={editingId ?? "new"}
            id="gallery-album-form"
            onSubmit={onSubmit}
            className="grid gap-3"
            noValidate
          >
            <FieldLabel htmlFor="gallery-album-name" required>
              Nome do álbum
            </FieldLabel>
            <Input
              id="gallery-album-name"
              value={name}
              maxLength={ALBUM_NAME_MAX}
              onChange={(e) => {
                setName(e.target.value);
                setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={
                [errors.name ? "gallery-album-name-err" : null, "gallery-album-name-hint"]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
              required
            />
            <FieldError id="gallery-album-name-err">{errors.name}</FieldError>
            <FieldHint id="gallery-album-name-hint">
              Aparece no site como título do álbum e no filtro da galeria.
            </FieldHint>
            <FieldLabel htmlFor="gallery-album-order">Ordem</FieldLabel>
            <Input
              id="gallery-album-order"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value);
                setErrors((prev) => ({ ...prev, order: undefined }));
              }}
              aria-invalid={errors.order ? true : undefined}
              aria-describedby={
                [errors.order ? "gallery-album-order-err" : null, "gallery-album-order-hint"]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
              required
            />
            <FieldError id="gallery-album-order-err">{errors.order}</FieldError>
            <FieldHint id="gallery-album-order-hint">{ORDER_FIELD_HINT}</FieldHint>
            <AlbumCategoryPicker value={category} onChange={setCategory} />
            {editingId ? (
              <AlbumCoverPicker
                photos={coverPhotos}
                value={coverItemId}
                onChange={(id) => {
                  setCoverItemId(id);
                  setErrors((prev) => ({ ...prev, cover: undefined }));
                }}
                error={errors.cover}
              />
            ) : (
              <FieldHint id="gallery-album-cover-new-hint">Depois de juntares fotos ao álbum, podes escolher a capa ao editá-lo.</FieldHint>
            )}
            {editingId ? (
              <div className="mt-6">
                <EntityTranslationsPanel
                  entityType="gallery_album"
                  entityId={editingId}
                  disabled={dirty}
                  onDirtyChange={setTranslationDirty}
                  disabledReason={UNSAVED_PT_REASON}
                  fields={[{ field: "name", label: "Nome do álbum", ptValue: name }]}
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
              <Button type="submit" form="gallery-album-form" disabled={button.disabled}>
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
