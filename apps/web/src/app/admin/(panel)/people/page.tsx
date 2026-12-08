"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { nextListOrder, ORDER_FIELD_HINT } from "@/lib/next-list-order";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { mediaUrl } from "@/lib/utils";
import { AdminToast } from "@/components/admin/admin-toast";
import { AdminListBody } from "@/components/admin/admin-list-body";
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
import { ANTI_AUTOFILL_FORM, ANTI_AUTOFILL_INPUT } from "@/lib/anti-autofill";

type Person = {
  id: string;
  role: "FIGHTER" | "COACH";
  name: string;
  bio: string;
  weightKg?: number | null;
  titles: string[];
  photoKey?: string | null;
  published: boolean;
  sortOrder?: number;
};

function emptyForm(nextOrder = 1) {
  return {
    role: "FIGHTER" as "FIGHTER" | "COACH",
    name: "",
    bio: "",
    weightKg: "",
    titles: "",
    sortOrder: String(nextOrder),
    published: true,
  };
}

const SELECT_CLASS =
  "h-11 rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

export default function AdminPeoplePage() {
  const { data: session } = authClient.useSession();
  const [people, setPeople] = useState<Person[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(() => emptyForm());
  const [photoKey, setPhotoKey] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { toast, dismiss, saving, run } = useAdminSave();
  const { loading, runLoad } = useListLoading();
  const { dirty, markClean } = useDirtyState({ form, photoKey });
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  const button = saveButtonState({
    saving,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : "Adicionar",
  });

  async function load() {
    const data = await adminFetch<Person[]>("/api/admin/people");
    setPeople(data);
    return data;
  }

  useEffect(() => {
    if (session) {
      runLoad(async () => {
        const data = await load();
        resetForm(data);
      }).catch(console.error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial list + create prefill
  }, [session]);

  function resetForm(list?: Person[]) {
    const source = Array.isArray(list) ? list : people;
    const next = emptyForm(nextListOrder(source.map((p) => p.sortOrder)));
    setEditingId(null);
    setForm(next);
    setPhotoKey(null);
    setFieldErrors({});
    markClean({ form: next, photoKey: null });
  }

  async function startEdit(p: Person) {
    if ((dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    const next = {
      role: p.role,
      name: p.name,
      bio: p.bio,
      weightKg: p.weightKg != null ? String(p.weightKg) : "",
      titles: (p.titles ?? []).join(", "),
      sortOrder: String(p.sortOrder ?? 0),
      published: p.published,
    };
    setEditingId(p.id);
    setForm(next);
    setPhotoKey(p.photoKey ?? null);
    setFieldErrors({});
    markClean({ form: next, photoKey: p.photoKey ?? null });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving) return;
    setFieldErrors({});
    const formEl = e.currentTarget;
    if (!formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const payload = {
      role: form.role,
      name: normalizeTextInput(form.name),
      bio: normalizeTextInput(form.bio),
      weightKg: form.weightKg ? Number(form.weightKg) : null,
      titles: form.titles
        .split(",")
        .map((t) => normalizeTextInput(t))
        .filter(Boolean),
      photoKey: photoKey,
      sortOrder: Number(form.sortOrder) || 0,
      published: form.published,
    };
    const ok = await run(
      () =>
        editingId
          ? adminFetch(`/api/admin/people/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            })
          : adminFetch("/api/admin/people", {
              method: "POST",
              body: JSON.stringify(payload),
            }),
      { tags: ADMIN_AREA_TAGS.people },
    );
    if (ok) {
      await runLoad(async () => {
        const data = await load();
        resetForm(data);
      }).catch(console.error);
    }
  }

  async function remove(id: string, label: string) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(label, "esta pessoa") }))) return;
    const ok = await run(() => adminFetch(`/api/admin/people/${id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.people,
      kind: "delete",
    });
    if (ok) {
      await runLoad(async () => {
        const data = await load();
        if (editingId === id) resetForm(data);
      }).catch(console.error);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl sm:text-5xl">Lutadores / Treinadores</h1>
        {editingId && (
          <Button type="button" variant="secondary" onClick={() => resetForm()}>
            Novo registo
          </Button>
        )}
      </div>

      <form
        onSubmit={onSubmit}
        noValidate
        className="grid max-w-2xl gap-3 border border-line bg-panel text-cream p-5"
        {...ANTI_AUTOFILL_FORM}
      >
        <p className="text-sm font-semibold text-muted">
          {editingId ? "A editar" : "Criar novo"}
        </p>
        <FieldLabel htmlFor="people-role" required>
          Função
        </FieldLabel>
        <select
          id="people-role"
          className={SELECT_CLASS}
          value={form.role}
          onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as Person["role"] }))}
        >
          <option value="FIGHTER">Lutador</option>
          <option value="COACH">Treinador</option>
        </select>
        <FieldLabel htmlFor="people-name" required>
          Nome
        </FieldLabel>
        <Input
          id="people-name"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          required
          {...ANTI_AUTOFILL_INPUT}
          aria-invalid={fieldErrors.name ? true : undefined}
          aria-describedby={fieldErrors.name ? "people-name-err" : undefined}
        />
        <FieldError id="people-name-err">{fieldErrors.name}</FieldError>
        <FieldLabel htmlFor="people-bio" required>
          Biografia
        </FieldLabel>
        <Textarea
          id="people-bio"
          value={form.bio}
          onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
          required
          aria-invalid={fieldErrors.bio ? true : undefined}
          aria-describedby={fieldErrors.bio ? "people-bio-err" : undefined}
        />
        <FieldError id="people-bio-err">{fieldErrors.bio}</FieldError>
        <FieldLabel htmlFor="people-weight">Peso (kg)</FieldLabel>
        <Input
          id="people-weight"
          type="number"
          step="0.1"
          inputMode="decimal"
          value={form.weightKg}
          onChange={(e) => setForm((f) => ({ ...f, weightKg: e.target.value }))}
        />
        <FieldLabel htmlFor="people-titles">Títulos (separados por vírgula)</FieldLabel>
        <Input
          id="people-titles"
          value={form.titles}
          onChange={(e) => setForm((f) => ({ ...f, titles: e.target.value }))}
        />
        <KrajeeFileInput
          key={editingId ?? "new"}
          label="Foto"
          folder="people"
          value={photoKey}
          onChange={setPhotoKey}
          optional
        />
        <FieldLabel htmlFor="people-sort">Ordem</FieldLabel>
        <Input
          id="people-sort"
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          value={form.sortOrder}
          onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
          aria-describedby="people-sort-hint"
        />
        <FieldHint id="people-sort-hint">{ORDER_FIELD_HINT}</FieldHint>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.published}
            onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))}
          />
          Publicado no site
        </label>
        <div className="flex gap-2">
          <Button type="submit" disabled={button.disabled}>
            {button.label}
          </Button>
          {editingId && (
            <Button type="button" variant="outline" onClick={() => resetForm()}>
              Cancelar
            </Button>
          )}
        </div>
      </form>
      {editingId && (
        <EntityTranslationsPanel
          entityType="person"
          entityId={editingId}
          disabled={dirty}
          onDirtyChange={setTranslationDirty}
          disabledReason={UNSAVED_PT_REASON}
          fields={[
            { field: "bio", ptValue: form.bio },
            {
              field: "titles",
              ptValue: form.titles
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean)
                .join("\n"),
            },
          ]}
        />
      )}

      <AdminListBody
        loading={loading}
        empty={!loading && people.length === 0}
        emptyTitle="Ainda não há lutadores nem treinadores"
        emptyDescription="Preenche o formulário acima para adicionar o primeiro registo."
        actionLabel="Ir ao formulário"
        onAction={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        skeletonRows={4}
        skeletonCols={3}
      >
        <div className="space-y-3">
          {[...people]
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
            .map((p) => (
            <div
              key={p.id}
              className="flex flex-col gap-3 border border-line bg-panel p-4 text-cream sm:flex-row sm:items-start sm:justify-between sm:gap-4"
            >
              <div className="flex min-w-0 gap-4">
                {mediaUrl(p.photoKey) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaUrl(p.photoKey)!} alt={p.name} className="h-16 w-16 shrink-0 object-cover" />
                ) : null}
                <div className="min-w-0 break-words">
                  <p className="font-semibold">
                    {p.name} · {p.role === "COACH" ? "Treinador" : "Lutador"}
                    {!p.published && <span className="ml-2 text-xs text-muted">rascunho</span>}
                  </p>
                  <p className="text-sm text-cream/85">{p.bio}</p>
                </div>
              </div>
              <div className="flex shrink-0 gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
                <Button size="sm" variant="outline" onClick={() => startEdit(p)}>
                  Editar
                </Button>
                <Button size="sm" variant="destructive" onClick={() => remove(p.id, p.name)}>
                  Apagar
                </Button>
              </div>
            </div>
          ))}
        </div>
      </AdminListBody>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}