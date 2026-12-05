"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { mediaUrl } from "@/lib/utils";
import { AdminToast } from "@/components/admin/admin-toast";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { buildDeleteConfirm } from "@/lib/admin-delete";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";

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

const empty = {
  role: "FIGHTER" as "FIGHTER" | "COACH",
  name: "",
  bio: "",
  weightKg: "",
  titles: "",
  sortOrder: "0",
  published: true,
};

export default function AdminPeoplePage() {
  const { data: session } = authClient.useSession();
  const [people, setPeople] = useState<Person[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [photoKey, setPhotoKey] = useState<string | null>(null);
  const { toast, dismiss, saving, run } = useAdminSave();
  const { dirty, markClean } = useDirtyState({ form, photoKey });
  // Unsaved text in a translation tab counts as unsaved work too.
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  const button = saveButtonState({
    saving,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : "Adicionar",
  });

  async function load() {
    setPeople(await adminFetch<Person[]>("/api/admin/people"));
  }

  useEffect(() => {
    if (session) load().catch(console.error);
  }, [session]);

  function resetForm() {
    setEditingId(null);
    setForm(empty);
    setPhotoKey(null);
    markClean({ form: empty, photoKey: null });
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
    markClean({ form: next, photoKey: p.photoKey ?? null });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving) return;
    const payload = {
      role: form.role,
      name: form.name,
      bio: form.bio,
      weightKg: form.weightKg ? Number(form.weightKg) : null,
      titles: form.titles
        .split(",")
        .map((t) => t.trim())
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
      resetForm();
      await load().catch(console.error);
    }
  }

  async function remove(id: string, label: string) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(label) }))) return;
    const ok = await run(() => adminFetch(`/api/admin/people/${id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.people,
      kind: "delete",
    });
    if (ok) {
      if (editingId === id) resetForm();
      await load().catch(console.error);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <h1 className="font-display text-5xl">Lutadores / Coaches</h1>
        {editingId && (
          <Button type="button" variant="secondary" onClick={resetForm}>
            Novo registo
          </Button>
        )}
      </div>

      <form onSubmit={onSubmit} className="grid max-w-2xl gap-3 border border-line bg-panel text-cream p-5">
        <p className="text-sm font-semibold text-muted">
          {editingId ? "A editar" : "Criar novo"}
        </p>
        <Label>Role</Label>
        <select
          className="h-11 rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          value={form.role}
          onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as Person["role"] }))}
        >
          <option value="FIGHTER">Lutador</option>
          <option value="COACH">Coach</option>
        </select>
        <Label>Nome</Label>
        <Input
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          required
        />
        <Label>Bio</Label>
        <Textarea
          value={form.bio}
          onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
          required
        />
        <Label>Peso (kg)</Label>
        <Input
          type="number"
          step="0.1"
          value={form.weightKg}
          onChange={(e) => setForm((f) => ({ ...f, weightKg: e.target.value }))}
        />
        <Label>Títulos (separados por vírgula)</Label>
        <Input
          value={form.titles}
          onChange={(e) => setForm((f) => ({ ...f, titles: e.target.value }))}
        />
        <KrajeeFileInput label="Foto" folder="people" value={photoKey} onChange={setPhotoKey} optional />
        <Label>Ordem</Label>
        <Input
          type="number"
          value={form.sortOrder}
          onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
        />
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
            <Button type="button" variant="outline" onClick={resetForm}>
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
            { field: "titles", ptValue: form.titles.split(",").map((t) => t.trim()).filter(Boolean).join("\n") },
          ]}
        />
      )}

      <div className="space-y-3">
        {people.map((p) => (
          <div
            key={p.id}
            className="flex items-start justify-between gap-4 border border-line bg-panel text-cream p-4"
          >
            <div className="flex gap-4">
              {mediaUrl(p.photoKey) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaUrl(p.photoKey)!} alt={p.name} className="h-16 w-16 object-cover" />
              ) : null}
              <div>
                <p className="font-semibold">
                  {p.name} · {p.role}
                  {!p.published && <span className="ml-2 text-xs text-muted">rascunho</span>}
                </p>
                <p className="text-sm text-cream/85">{p.bio}</p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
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
      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
