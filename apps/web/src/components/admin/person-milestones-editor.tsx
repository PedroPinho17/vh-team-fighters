"use client";

import { useState, type DragEvent } from "react";
import { ArrowDown, ArrowUp, GripVertical, Plus, Route } from "lucide-react";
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
  type PersonMilestone,
} from "@/lib/people-form";
import { Button } from "@/components/ui/button";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type RunFn = (
  mutation: () => Promise<unknown>,
  options: { tags: readonly SiteTag[]; kind?: "save" | "delete"; message?: string },
) => Promise<boolean>;

type MilestoneForm = {
  year: string;
  title: string;
  detail: string;
  highlight: boolean;
};

/**
 * coach: the original Percurso editor (labels and limits unchanged).
 * athlete: same data and routes, with copy for the athlete profile on /lutadores.
 */
export type MilestonesEditorVariant = "coach" | "athlete";

/** Limits for the athlete variant: short lines that fit the compact public timeline. */
export const ATHLETE_MILESTONE_TITLE_MAX = 120;
export const ATHLETE_MILESTONE_DETAIL_MAX = 200;

const emptyForm = (): MilestoneForm => ({
  year: "",
  title: "",
  detail: "",
  highlight: false,
});

function formFrom(item: PersonMilestone): MilestoneForm {
  return {
    year: String(item.year),
    title: item.title,
    detail: item.detail ?? "",
    highlight: item.highlight === true,
  };
}

export function PersonMilestonesEditor({
  personId,
  items,
  onItemsChange,
  saving,
  run,
  variant = "coach",
}: {
  personId: string;
  items: PersonMilestone[];
  onItemsChange: (next: PersonMilestone[]) => void;
  saving: boolean;
  run: RunFn;
  variant?: MilestonesEditorVariant;
}) {
  const athlete = variant === "athlete";
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MilestoneForm>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [dragFrom, setDragFrom] = useState<number | null>(null);

  function openNew() {
    setEditingId(null);
    setForm(emptyForm());
    setFieldErrors({});
    setEditorOpen(true);
  }

  function openEdit(item: PersonMilestone) {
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
    const year = Number(form.year);
    const maxYear = maxCareerYear();
    if (!Number.isInteger(year) || year < 1950 || year > maxYear) {
      setFieldErrors({ year: `Indica um ano entre 1950 e ${maxYear}.` });
      if (root) requestAnimationFrame(() => focusFirstInvalidField(root));
      return null;
    }
    const title = normalizeTextInput(form.title);
    if (!title) {
      setFieldErrors({
        title: athlete ? "Indica o marco ou a competição." : "O título é obrigatório.",
      });
      if (root) requestAnimationFrame(() => focusFirstInvalidField(root));
      return null;
    }
    return {
      year,
      title,
      detail: normalizeTextInput(form.detail) || null,
      highlight: form.highlight,
    };
  }

  async function saveMilestone() {
    if (saving) return;
    const root = document.getElementById("people-milestone-editor");
    const payload = buildPayload(root);
    if (!payload) return;
    let saved: PersonMilestone | null = null;
    let ordered: PersonMilestone[] | null = null;
    const ok = await run(
      async () => {
        saved = editingId
          ? await adminFetch<PersonMilestone>(
              `/api/admin/people/${personId}/milestones/${editingId}`,
              { method: "PUT", body: JSON.stringify(payload) },
            )
          : await adminFetch<PersonMilestone>(`/api/admin/people/${personId}/milestones`, {
              method: "POST",
              body: JSON.stringify(payload),
            });
        if (!editingId) {
          // A new marco is placed by year among the others and pushes the rest down: reload
          // the list so the screen shows the same order the site will.
          try {
            ordered = await adminFetch<PersonMilestone[]>(
              `/api/admin/people/${personId}/milestones`,
            );
          } catch {
            ordered = null;
          }
        }
      },
      { tags: ADMIN_AREA_TAGS.people },
    );
    if (!ok || !saved) return;
    const next = editingId
      ? items.map((m) => (m.id === editingId ? saved! : m))
      : (ordered ?? [...items, saved]);
    onItemsChange(next);
    closeEditor();
  }

  async function remove(item: PersonMilestone) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(item.title, "este marco") }))) return;
    const ok = await run(
      () =>
        adminFetch(`/api/admin/people/${personId}/milestones/${item.id}`, {
          method: "DELETE",
        }),
      { tags: ADMIN_AREA_TAGS.people, kind: "delete" },
    );
    if (ok) {
      onItemsChange(items.filter((m) => m.id !== item.id));
      if (editingId === item.id) closeEditor();
    }
  }

  async function persistOrder(next: PersonMilestone[]) {
    const ok = await run(
      async () => {
        const ordered = await adminFetch<PersonMilestone[]>(
          `/api/admin/people/${personId}/milestones/reorder`,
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
    <section className="mt-6 space-y-3 border-t border-line pt-6" aria-labelledby="people-percurso-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h3 id="people-percurso-title" className="font-semibold text-cream">
          {athlete ? "Percurso / Linha temporal" : "Percurso"}
          {athlete ? (
            <span className="ml-2 text-xs font-medium text-muted">Opcional</span>
          ) : null}
        </h3>
        {athlete && items.length === 0 ? null : (
          <Button type="button" size="sm" variant="outline" onClick={openNew} disabled={saving}>
            {athlete ? <Plus className="h-4 w-4" aria-hidden="true" /> : null}
            Adicionar marco
          </Button>
        )}
      </div>
      {athlete ? (
        <p className="text-xs text-muted" data-testid="people-percurso-hint">
          Mostrado no perfil público do atleta, em /lutadores, por ordem cronológica.
        </p>
      ) : null}

      {items.length === 0 && !editorOpen ? (
        athlete ? (
          <div
            className="flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-line-strong px-5 py-6 text-center"
            data-testid="people-percurso-empty"
          >
            <span className="mb-1 flex h-11 w-11 items-center justify-center rounded-full border border-line-strong text-muted">
              <Route className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="font-semibold text-cream">Ainda sem marcos registados</p>
            <p className="max-w-sm text-sm text-muted">
              Estreias, títulos, graduações e combates relevantes. Se ficar vazio, o perfil
              público não mostra esta secção.
            </p>
            <Button type="button" className="mt-2" onClick={openNew} disabled={saving}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Adicionar marco
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted">Ainda não há marcos no percurso.</p>
        )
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
                    <p className="font-medium">
                      {item.year} — {item.title}
                      {item.highlight ? (
                        <span className="ml-2 text-xs text-accent-bright">Destaque</span>
                      ) : null}
                    </p>
                    {item.detail ? (
                      <p className="mt-0.5 text-cream/80">{item.detail}</p>
                    ) : null}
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
          id="people-milestone-editor"
          role="group"
          aria-label={editingId ? "Editar marco" : "Novo marco"}
          className="grid gap-3 border border-line bg-panel-2/40 p-4"
        >
          <p className="text-sm font-medium text-cream">
            {editingId ? "Editar marco" : "Novo marco"}
          </p>
          <FieldLabel htmlFor="people-ms-year" required>
            Ano
          </FieldLabel>
          <Input
            id="people-ms-year"
            type="number"
            inputMode="numeric"
            value={form.year}
            onChange={(e) => {
              setFieldErrors((prev) => ({ ...prev, year: "" }));
              setForm((f) => ({ ...f, year: e.target.value }));
            }}
            aria-invalid={fieldErrors.year ? true : undefined}
            aria-describedby={fieldErrors.year ? "people-ms-year-err" : undefined}
          />
          <FieldError id="people-ms-year-err">{fieldErrors.year}</FieldError>
          <FieldLabel htmlFor="people-ms-title" required>
            {athlete ? "Marco / Competição" : "Título"}
          </FieldLabel>
          <Input
            id="people-ms-title"
            value={form.title}
            onChange={(e) => {
              setFieldErrors((prev) => ({ ...prev, title: "" }));
              setForm((f) => ({ ...f, title: e.target.value }));
            }}
            maxLength={athlete ? ATHLETE_MILESTONE_TITLE_MAX : 200}
            placeholder={athlete ? "ex.: Campeonato Nacional de K-1" : undefined}
            aria-invalid={fieldErrors.title ? true : undefined}
            aria-describedby={
              [fieldErrors.title ? "people-ms-title-err" : "", athlete ? "people-ms-title-count" : ""]
                .filter(Boolean)
                .join(" ") || undefined
            }
          />
          {athlete ? (
            <p
              id="people-ms-title-count"
              className="text-right text-xs text-muted"
              aria-live="polite"
              data-testid="people-ms-title-count"
            >
              {form.title.length} / {ATHLETE_MILESTONE_TITLE_MAX}
            </p>
          ) : null}
          <FieldError id="people-ms-title-err">{fieldErrors.title}</FieldError>
          {athlete ? (
            <>
              <FieldLabel htmlFor="people-ms-detail">Resultado ou nota (opcional)</FieldLabel>
              <Input
                id="people-ms-detail"
                value={form.detail}
                onChange={(e) => setForm((f) => ({ ...f, detail: e.target.value }))}
                maxLength={ATHLETE_MILESTONE_DETAIL_MAX}
                placeholder="ex.: 1.º lugar, −57 kg · 3 combates, 3 vitórias"
                aria-describedby="people-ms-detail-hint"
              />
              <p id="people-ms-detail-hint" className="text-xs text-muted">
                Uma linha curta. Aparece por baixo do marco no perfil público.
              </p>
            </>
          ) : (
            <>
              <FieldLabel htmlFor="people-ms-detail">Detalhe</FieldLabel>
              <Textarea
                id="people-ms-detail"
                rows={3}
                value={form.detail}
                onChange={(e) => setForm((f) => ({ ...f, detail: e.target.value }))}
                maxLength={2000}
              />
            </>
          )}
          <label className="flex min-h-11 items-center gap-2 text-sm sm:pointer-fine:min-h-0">
            <input
              type="checkbox"
              checked={form.highlight}
              onChange={(e) => setForm((f) => ({ ...f, highlight: e.target.checked }))}
            />
            {athlete ? "Destacar no perfil" : "Destaque"}
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={closeEditor} disabled={saving}>
              Cancelar
            </Button>
            <Button type="button" disabled={saving} onClick={() => void saveMilestone()}>
              {editingId ? "Guardar marco" : "Adicionar marco"}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
