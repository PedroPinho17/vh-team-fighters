"use client";

import { FormEvent, useState } from "react";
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
import { cn } from "@/lib/utils";

export type AdminGalleryAlbum = {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  photoCount?: number;
};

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
  const [errors, setErrors] = useState<{ name?: string; order?: string }>({});
  const [translating, setTranslating] = useState(false);
  const [translationDirty, setTranslationDirty] = useState(false);
  const { dirty, markClean } = useDirtyState({ name, sortOrder });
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

  function applyForm(next: { name: string; sortOrder: string }) {
    setName(next.name);
    setSortOrder(next.sortOrder);
    markClean(next);
  }

  function openNew() {
    setEditingId(null);
    setErrors({});
    applyForm({ name: "", sortOrder: String(nextListOrder(albums.map((a) => a.sortOrder))) });
    setModalOpen(true);
  }

  async function startEdit(album: AdminGalleryAlbum) {
    if (modalOpen && (dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) {
      return;
    }
    setEditingId(album.id);
    setErrors({});
    applyForm({ name: album.name, sortOrder: String(album.sortOrder ?? 0) });
    setModalOpen(true);
  }

  async function closeModal() {
    if ((dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    setModalOpen(false);
    setEditingId(null);
    setErrors({});
  }

  function buildPayload(formEl: HTMLFormElement | null): { name: string; sortOrder: number } | null {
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
    return { name: cleanName, sortOrder: Number(sortOrder) };
  }

  async function persist(payload: { name: string; sortOrder: number }): Promise<string> {
    if (editingId) {
      await adminFetch(`/api/admin/gallery-albums/${editingId}`, {
        method: "PUT",
        body: JSON.stringify(payload),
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
