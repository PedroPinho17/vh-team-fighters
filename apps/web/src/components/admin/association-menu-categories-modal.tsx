"use client";

import { FormEvent, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { buildDeleteConfirm } from "@/lib/admin-delete";
import { confirmDanger } from "@/lib/admin-dialog";
import type { AdminMenuCategory } from "@/lib/association-menu";
import { normalizeTextInput } from "@/lib/form-ux";

export type MenuCategoryPayload = { name: string; subtitle: string | null; compact: boolean };

type Draft = { name: string; subtitle: string; compact: boolean };

function draftOf(c: AdminMenuCategory): Draft {
  return { name: c.name, subtitle: c.subtitle ?? "", compact: c.compact };
}

/** Trimmed body for the API; null when the name is empty. */
export function menuCategoryPayload(draft: Draft): MenuCategoryPayload | null {
  const name = normalizeTextInput(draft.name);
  if (!name) return null;
  const subtitle = normalizeTextInput(draft.subtitle);
  return { name, subtitle: subtitle || null, compact: draft.compact };
}

function sameDraft(a: Draft, b: Draft): boolean {
  return a.name === b.name && a.subtitle === b.subtitle && a.compact === b.compact;
}

type Props = {
  categories: AdminMenuCategory[];
  itemCounts: Record<string, number>;
  busy: boolean;
  onCreate: (payload: MenuCategoryPayload) => Promise<boolean>;
  onUpdate: (id: string, payload: MenuCategoryPayload) => Promise<boolean>;
  onDelete: (category: AdminMenuCategory) => Promise<boolean>;
  onMove: (id: string, direction: -1 | 1) => Promise<boolean>;
  onClose: () => void;
};

const CHECK_CLASS = "flex min-h-11 items-center gap-3 text-sm text-cream";

function CategoryRow({
  category,
  index,
  total,
  count,
  busy,
  onUpdate,
  onDelete,
  onMove,
}: {
  category: AdminMenuCategory;
  index: number;
  total: number;
  count: number;
  busy: boolean;
  onUpdate: Props["onUpdate"];
  onDelete: Props["onDelete"];
  onMove: Props["onMove"];
}) {
  const [draft, setDraft] = useState(() => draftOf(category));
  const [error, setError] = useState("");
  const changed = !sameDraft(draft, draftOf(category));
  const prefix = `ementa-cat-${category.id}`;

  async function save() {
    const payload = menuCategoryPayload(draft);
    if (!payload) {
      setError("Escreve o nome da categoria.");
      return;
    }
    setError("");
    await onUpdate(category.id, payload);
  }

  async function remove() {
    if (!(await confirmDanger({ text: buildDeleteConfirm(category.name, "esta categoria") }))) return;
    await onDelete(category);
  }

  return (
    <li className="grid gap-3 border border-line bg-panel p-3 sm:grid-cols-[1fr_auto] sm:items-start">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor={`${prefix}-name`} required>
            Nome
          </FieldLabel>
          <Input
            id={`${prefix}-name`}
            value={draft.name}
            maxLength={80}
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${prefix}-name-err` : undefined}
            onChange={(e) => {
              setError("");
              setDraft((d) => ({ ...d, name: e.target.value }));
            }}
          />
          <FieldError id={`${prefix}-name-err`}>{error}</FieldError>
        </div>
        <div>
          <FieldLabel htmlFor={`${prefix}-subtitle`}>Subtítulo (opcional)</FieldLabel>
          <Input
            id={`${prefix}-subtitle`}
            value={draft.subtitle}
            maxLength={160}
            onChange={(e) => setDraft((d) => ({ ...d, subtitle: e.target.value }))}
          />
        </div>
        <label className={CHECK_CLASS}>
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={draft.compact}
            onChange={(e) => setDraft((d) => ({ ...d, compact: e.target.checked }))}
          />
          Lista compacta (bebidas, sobremesas)
        </label>
        <p className="self-center text-xs text-muted">
          {count === 1 ? "1 prato" : `${count} pratos`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2 sm:flex-col sm:items-stretch">
        <Button type="button" size="sm" disabled={busy || !changed} onClick={() => void save()}>
          Guardar
        </Button>
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11 min-w-11"
            disabled={busy || index === 0}
            aria-label={`Subir «${category.name}»`}
            onClick={() => void onMove(category.id, -1)}
          >
            <ArrowUp className="h-4 w-4" aria-hidden />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11 min-w-11"
            disabled={busy || index === total - 1}
            aria-label={`Descer «${category.name}»`}
            onClick={() => void onMove(category.id, 1)}
          >
            <ArrowDown className="h-4 w-4" aria-hidden />
          </Button>
        </div>
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={busy || count > 0}
          title={count > 0 ? "Só se apagam categorias sem pratos." : undefined}
          onClick={() => void remove()}
        >
          Apagar
        </Button>
      </div>
    </li>
  );
}

/** «Gerir categorias»: rename, subtitle, compact list, order and delete (only when empty). */
export function MenuCategoriesModal({
  categories,
  itemCounts,
  busy,
  onCreate,
  onUpdate,
  onDelete,
  onMove,
  onClose,
}: Props) {
  const [draft, setDraft] = useState<Draft>({ name: "", subtitle: "", compact: false });
  const [error, setError] = useState("");

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const payload = menuCategoryPayload(draft);
    if (!payload) {
      setError("Escreve o nome da categoria.");
      document.getElementById("ementa-cat-new-name")?.focus();
      return;
    }
    setError("");
    if (await onCreate(payload)) setDraft({ name: "", subtitle: "", compact: false });
  }

  return (
    <AdminModal
      title="Gerir categorias"
      description="A ordem daqui é a ordem dos separadores na ementa."
      onClose={onClose}
      size="xl"
    >
      {categories.length === 0 ? (
        <p className="text-sm text-muted">Ainda não há categorias. Cria a primeira em baixo.</p>
      ) : (
        <ul className="grid gap-3">
          {categories.map((c, i) => (
            <CategoryRow
              key={`${c.id}:${c.name}:${c.subtitle ?? ""}:${c.compact}`}
              category={c}
              index={i}
              total={categories.length}
              count={itemCounts[c.id] ?? 0}
              busy={busy}
              onUpdate={onUpdate}
              onDelete={onDelete}
              onMove={onMove}
            />
          ))}
        </ul>
      )}

      <form
        onSubmit={create}
        noValidate
        className="mt-6 grid gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      >
        <h3 className="font-display text-xl sm:col-span-3">Nova categoria</h3>
        <div>
          <FieldLabel htmlFor="ementa-cat-new-name" required>
            Nome
          </FieldLabel>
          <Input
            id="ementa-cat-new-name"
            value={draft.name}
            maxLength={80}
            required
            placeholder="Ex.: Petiscos"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "ementa-cat-new-name-err" : undefined}
            onChange={(e) => {
              setError("");
              setDraft((d) => ({ ...d, name: e.target.value }));
            }}
          />
          <FieldError id="ementa-cat-new-name-err">{error}</FieldError>
        </div>
        <div>
          <FieldLabel htmlFor="ementa-cat-new-subtitle">Subtítulo (opcional)</FieldLabel>
          <Input
            id="ementa-cat-new-subtitle"
            value={draft.subtitle}
            maxLength={160}
            placeholder="Ex.: Só às sextas, a partir das 19h30."
            aria-describedby="ementa-cat-new-subtitle-hint"
            onChange={(e) => setDraft((d) => ({ ...d, subtitle: e.target.value }))}
          />
          <FieldHint id="ementa-cat-new-subtitle-hint">Aparece por baixo do título da secção.</FieldHint>
        </div>
        <Button type="submit" disabled={busy}>
          Adicionar
        </Button>
        <label className={`${CHECK_CLASS} sm:col-span-3`}>
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={draft.compact}
            onChange={(e) => setDraft((d) => ({ ...d, compact: e.target.checked }))}
          />
          Lista compacta (bebidas, sobremesas)
        </label>
      </form>

      <ModalActions>
        <Button type="button" variant="outline" onClick={onClose}>
          Fechar
        </Button>
      </ModalActions>
    </AdminModal>
  );
}
