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

type EventItem = {
  id: string;
  title: string;
  date: string;
  location?: string | null;
  description?: string | null;
  opponent?: string | null;
  result?: string | null;
  imageKey?: string | null;
  published?: boolean;
};

function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const empty = {
  title: "",
  date: "",
  location: "",
  description: "",
  opponent: "",
  result: "",
  published: true,
};

export default function AdminEventsPage() {
  const { data: session } = authClient.useSession();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [imageKey, setImageKey] = useState<string | null>(null);
  const { toast, dismiss, saving, run } = useAdminSave();
  const { dirty, markClean } = useDirtyState({ form, imageKey });
  // Unsaved text in a translation tab counts as unsaved work too.
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  const button = saveButtonState({
    saving,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : "Adicionar",
  });

  async function load() {
    setEvents(await adminFetch<EventItem[]>("/api/admin/events"));
  }

  useEffect(() => {
    if (session) load().catch(console.error);
  }, [session]);

  function resetForm() {
    setEditingId(null);
    setForm(empty);
    setImageKey(null);
    markClean({ form: empty, imageKey: null });
  }

  async function startEdit(e: EventItem) {
    if ((dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    const next = {
      title: e.title,
      date: toLocalInput(e.date),
      location: e.location ?? "",
      description: e.description ?? "",
      opponent: e.opponent ?? "",
      result: e.result ?? "",
      published: e.published ?? true,
    };
    setEditingId(e.id);
    setForm(next);
    setImageKey(e.imageKey ?? null);
    markClean({ form: next, imageKey: e.imageKey ?? null });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving) return;
    const payload = {
      title: form.title,
      date: new Date(form.date).toISOString(),
      location: form.location || null,
      description: form.description || null,
      opponent: form.opponent || null,
      result: form.result || null,
      imageKey: imageKey,
      published: form.published,
    };
    const ok = await run(
      () =>
        editingId
          ? adminFetch(`/api/admin/events/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            })
          : adminFetch("/api/admin/events", {
              method: "POST",
              body: JSON.stringify(payload),
            }),
      { tags: ADMIN_AREA_TAGS.events },
    );
    if (ok) {
      resetForm();
      await load().catch(console.error);
    }
  }

  async function remove(id: string, label: string) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(label, "este evento") }))) return;
    const ok = await run(() => adminFetch(`/api/admin/events/${id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.events,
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
        <h1 className="font-display text-5xl">Eventos</h1>
        {editingId && (
          <Button type="button" variant="secondary" onClick={resetForm}>
            Novo evento
          </Button>
        )}
      </div>

      <form onSubmit={onSubmit} className="grid max-w-xl gap-3 border border-line bg-panel text-cream p-5">
        <p className="text-sm font-semibold text-muted">
          {editingId ? "A editar" : "Criar novo"}
        </p>
        <Label>Título</Label>
        <Input
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          required
        />
        <Label>Data</Label>
        <Input
          type="datetime-local"
          value={form.date}
          onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
          required
        />
        <Label>Local</Label>
        <Input
          value={form.location}
          onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
        />
        <Label>Adversário</Label>
        <Input
          value={form.opponent}
          onChange={(e) => setForm((f) => ({ ...f, opponent: e.target.value }))}
        />
        <Label>Resultado</Label>
        <Input
          value={form.result}
          onChange={(e) => setForm((f) => ({ ...f, result: e.target.value }))}
        />
        <Label>Descrição</Label>
        <Textarea
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
        />
        <KrajeeFileInput
          label="Imagem do evento"
          folder="events"
          value={imageKey}
          onChange={setImageKey}
          optional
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
          entityType="event"
          entityId={editingId}
          disabled={dirty}
          onDirtyChange={setTranslationDirty}
          disabledReason={UNSAVED_PT_REASON}
          fields={[
            { field: "title", ptValue: form.title },
            { field: "location", ptValue: form.location },
            { field: "description", ptValue: form.description },
            { field: "result", ptValue: form.result },
          ]}
        />
      )}

      <ul className="space-y-2">
        {events.map((e) => (
          <li
            key={e.id}
            className="flex items-center justify-between gap-4 border border-line bg-panel text-cream p-4"
          >
            <div className="flex items-center gap-3">
              {mediaUrl(e.imageKey) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaUrl(e.imageKey)!} alt="" className="h-12 w-12 object-cover" />
              ) : null}
              <span>
                {e.title} · {new Date(e.date).toLocaleString("pt-PT")}
                {e.published === false && (
                  <span className="ml-2 text-xs text-muted">rascunho</span>
                )}
              </span>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline" onClick={() => startEdit(e)}>
                Editar
              </Button>
              <Button size="sm" variant="destructive" onClick={() => remove(e.id, e.title)}>
                Apagar
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
