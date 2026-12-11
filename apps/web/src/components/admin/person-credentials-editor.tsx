"use client";

import { useState, type DragEvent } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { adminFetch } from "@/lib/admin-api";
import { confirmDanger } from "@/lib/admin-dialog";
import { buildDeleteConfirm } from "@/lib/admin-delete";
import { ADMIN_AREA_TAGS, type SiteTag } from "@/lib/cache-tags";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import {
  maxCareerYear,
  moveListItem,
  moveListItemAt,
  reorderPayload,
  type PersonCredential,
} from "@/lib/people-form";
import { Button } from "@/components/ui/button";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

type RunFn = (
  mutation: () => Promise<unknown>,
  options: { tags: readonly SiteTag[]; kind?: "save" | "delete"; message?: string },
) => Promise<boolean>;

type CredentialForm = {
  title: string;
  issuer: string;
  year: string;
};

const emptyForm = (): CredentialForm => ({
  title: "",
  issuer: "",
  year: "",
});

function formFrom(item: PersonCredential): CredentialForm {
  return {
    title: item.title,
    issuer: item.issuer ?? "",
    year: item.year != null ? String(item.year) : "",
  };
}

export function PersonCredentialsEditor({
  personId,
  items,
  onItemsChange,
  saving,
  run,
}: {
  personId: string;
  items: PersonCredential[];
  onItemsChange: (next: PersonCredential[]) => void;
  saving: boolean;
  run: RunFn;
}) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CredentialForm>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [dragFrom, setDragFrom] = useState<number | null>(null);

  function openNew() {
    setEditingId(null);
    setForm(emptyForm());
    setFieldErrors({});
    setEditorOpen(true);
  }

  function openEdit(item: PersonCredential) {
    setEditingId(item.id);
    setForm(formFrom(item));
    setFieldErrors({});
    setEditorOpen(true);
  }

  function closeEditor() {
    setEditorOpen(false);
    setEditingId(null);
    setForm(emptyForm());
    setFieldErrors({});
  }

  function buildPayload(root: HTMLElement | null): Record<string, unknown> | null {
    setFieldErrors({});
    const title = normalizeTextInput(form.title);
    if (!title) {
      setFieldErrors({ title: "O título é obrigatório." });
      if (root) requestAnimationFrame(() => focusFirstInvalidField(root));
      return null;
    }
    const yearRaw = form.year.trim();
    let year: number | null = null;
    if (yearRaw) {
      year = Number(yearRaw);
      const maxYear = maxCareerYear();
      if (!Number.isInteger(year) || year < 1950 || year > maxYear) {
        setFieldErrors({ year: `Indica um ano entre 1950 e ${maxYear}.` });
        if (root) requestAnimationFrame(() => focusFirstInvalidField(root));
        return null;
      }
    }
    return {
      title,
      issuer: normalizeTextInput(form.issuer) || null,
      year,
    };
  }

  async function saveCredential() {
    if (saving) return;
    const root = document.getElementById("people-credential-editor");
    const payload = buildPayload(root);
    if (!payload) return;
    let saved: PersonCredential | null = null;
    const ok = await run(
      async () => {
        saved = editingId
          ? await adminFetch<PersonCredential>(
              `/api/admin/people/${personId}/credentials/${editingId}`,
              { method: "PUT", body: JSON.stringify(payload) },
            )
          : await adminFetch<PersonCredential>(`/api/admin/people/${personId}/credentials`, {
              method: "POST",
              body: JSON.stringify(payload),
            });
      },
      { tags: ADMIN_AREA_TAGS.people },
    );
    if (!ok || !saved) return;
    const next = editingId
      ? items.map((c) => (c.id === editingId ? saved! : c))
      : [...items, saved];
    onItemsChange(next);
    closeEditor();
  }

  async function remove(item: PersonCredential) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(item.title, "esta graduação") }))) {
      return;
    }
    const ok = await run(
      () =>
        adminFetch(`/api/admin/people/${personId}/credentials/${item.id}`, {
          method: "DELETE",
        }),
      { tags: ADMIN_AREA_TAGS.people, kind: "delete" },
    );
    if (ok) {
      onItemsChange(items.filter((c) => c.id !== item.id));
      if (editingId === item.id) closeEditor();
    }
  }

  async function persistOrder(next: PersonCredential[]) {
    const ok = await run(
      async () => {
        const ordered = await adminFetch<PersonCredential[]>(
          `/api/admin/people/${personId}/credentials/reorder`,
          {
            method: "PUT",
            body: JSON.stringify({ items: reorderPayload(next) }),
          },
        );
        onItemsChange(ordered);
      },
      { tags: ADMIN_AREA_TAGS.people },
    );
    if (!ok) onItemsChange(items);
  }

  async function move(id: string, dir: -1 | 1) {
    const next = moveListItem(items, id, dir);
    if (!next) return;
    onItemsChange(next);
    await persistOrder(next);
  }

  async function onDrop(e: DragEvent, to: number) {
    e.preventDefault();
    if (dragFrom == null) return;
    const next = moveListItemAt(items, dragFrom, to);
    setDragFrom(null);
    if (!next) return;
    onItemsChange(next);
    await persistOrder(next);
  }

  return (
    <section
      className="mt-6 space-y-3 border-t border-line pt-6"
      aria-labelledby="people-credentials-title"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h3 id="people-credentials-title" className="font-semibold text-cream">
          Graduações e certificações
        </h3>
        <Button type="button" size="sm" variant="outline" onClick={openNew} disabled={saving}>
          Adicionar
        </Button>
      </div>

      {items.length === 0 && !editorOpen ? (
        <p className="text-sm text-muted">Ainda não há graduações nem certificações.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item, index) => (
            <li
              key={item.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => void onDrop(e, index)}
              className={`border bg-panel p-3 text-sm text-cream ${
                dragFrom === index ? "border-accent opacity-60" : "border-line"
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 gap-2">
                  <span
                    draggable
                    onDragStart={(e) => {
                      setDragFrom(index);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragEnd={() => setDragFrom(null)}
                    className="mt-0.5 cursor-grab rounded p-1 text-muted hover:text-cream"
                    title="Arrastar para mudar a ordem"
                    aria-hidden="true"
                  >
                    <GripVertical className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium">{item.title}</p>
                    <p className="text-cream/80">
                      {[item.issuer, item.year != null ? String(item.year) : null]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={index === 0 || saving}
                    onClick={() => void move(item.id, -1)}
                    aria-label="Mover para cima"
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={index === items.length - 1 || saving}
                    onClick={() => void move(item.id, 1)}
                    aria-label="Mover para baixo"
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={saving}
                    onClick={() => openEdit(item)}
                  >
                    Editar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={saving}
                    onClick={() => void remove(item)}
                  >
                    Remover
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editorOpen ? (
        <div
          id="people-credential-editor"
          role="group"
          aria-label={editingId ? "Editar graduação" : "Nova graduação ou certificação"}
          className="grid gap-3 border border-line bg-panel-2/40 p-4"
        >
          <p className="text-sm font-medium text-cream">
            {editingId ? "Editar graduação" : "Nova graduação ou certificação"}
          </p>
          <FieldLabel htmlFor="people-cred-title" required>
            Título
          </FieldLabel>
          <Input
            id="people-cred-title"
            value={form.title}
            onChange={(e) => {
              setFieldErrors((prev) => ({ ...prev, title: "" }));
              setForm((f) => ({ ...f, title: e.target.value }));
            }}
            maxLength={200}
            aria-invalid={fieldErrors.title ? true : undefined}
            aria-describedby={fieldErrors.title ? "people-cred-title-err" : undefined}
          />
          <FieldError id="people-cred-title-err">{fieldErrors.title}</FieldError>
          <FieldLabel htmlFor="people-cred-issuer">Entidade</FieldLabel>
          <Input
            id="people-cred-issuer"
            value={form.issuer}
            onChange={(e) => setForm((f) => ({ ...f, issuer: e.target.value }))}
            maxLength={200}
          />
          <FieldLabel htmlFor="people-cred-year">Ano</FieldLabel>
          <Input
            id="people-cred-year"
            type="number"
            inputMode="numeric"
            value={form.year}
            onChange={(e) => {
              setFieldErrors((prev) => ({ ...prev, year: "" }));
              setForm((f) => ({ ...f, year: e.target.value }));
            }}
            aria-invalid={fieldErrors.year ? true : undefined}
            aria-describedby={fieldErrors.year ? "people-cred-year-err" : undefined}
          />
          <FieldError id="people-cred-year-err">{fieldErrors.year}</FieldError>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={closeEditor} disabled={saving}>
              Cancelar
            </Button>
            <Button type="button" disabled={saving} onClick={() => void saveCredential()}>
              {editingId ? "Guardar" : "Adicionar"}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
