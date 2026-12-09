"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DateField } from "@/components/ui/date-field";
import { TimeField } from "@/components/ui/time-field";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { mediaUrl } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";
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

function toLocalParts(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

const empty = {
  title: "",
  date: "",
  time: "",
  location: "",
  description: "",
  opponent: "",
  result: "",
  published: true,
};

export default function AdminEventsPage() {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const { loading, runLoad } = useListLoading();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [imageKey, setImageKey] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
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
    if (userId) {
      runLoad(() => load()).catch(console.error);
    }
  }, [userId, runLoad]);

  function resetForm() {
    setEditingId(null);
    setForm(empty);
    setImageKey(null);
    setFieldErrors({});
    markClean({ form: empty, imageKey: null });
  }

  function goToCreate() {
    resetForm();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function startEdit(e: EventItem) {
    if ((dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    const parts = toLocalParts(e.date);
    const next = {
      title: e.title,
      date: parts.date,
      time: parts.time,
      location: e.location ?? "",
      description: e.description ?? "",
      opponent: e.opponent ?? "",
      result: e.result ?? "",
      published: e.published ?? true,
    };
    setEditingId(e.id);
    setForm(next);
    setImageKey(e.imageKey ?? null);
    setFieldErrors({});
    markClean({ form: next, imageKey: e.imageKey ?? null });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving) return;
    const formEl = e.currentTarget;
    const nextErrors: Record<string, string> = {};
    if (!form.date) nextErrors.date = "Indique a data";
    if (!form.time) nextErrors.time = "Indique a hora";
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    if (!formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const payload = {
      title: normalizeTextInput(form.title),
      date: new Date(`${form.date}T${form.time}`).toISOString(),
      location: normalizeTextInput(form.location) || null,
      description: normalizeTextInput(form.description) || null,
      opponent: normalizeTextInput(form.opponent) || null,
      result: normalizeTextInput(form.result) || null,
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
      await runLoad(() => load()).catch(console.error);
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
      await runLoad(() => load()).catch(console.error);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl sm:text-5xl">Eventos</h1>
        {editingId && (
          <Button type="button" variant="secondary" onClick={resetForm}>
            Novo evento
          </Button>
        )}
      </div>

      <form
        onSubmit={onSubmit}
        className="grid max-w-xl gap-3 border border-line bg-panel p-4 sm:p-5 text-cream"
        noValidate
      >
        <p className="text-sm font-semibold text-muted">
          {editingId ? "A editar" : "Criar novo"}
        </p>
        <FieldLabel htmlFor="event-title" required>
          Título
        </FieldLabel>
        <Input
          id="event-title"
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          required
          aria-invalid={fieldErrors.title ? true : undefined}
          aria-describedby={fieldErrors.title ? "event-title-err" : undefined}
        />
        <FieldError id="event-title-err">{fieldErrors.title}</FieldError>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <FieldLabel htmlFor="event-date" required>
              Data
            </FieldLabel>
            <DateField
              id="event-date"
              value={form.date || null}
              onChange={(iso) => {
                setForm((f) => ({ ...f, date: iso ?? "" }));
                setFieldErrors((prev) => {
                  const { date: _d, ...rest } = prev;
                  return rest;
                });
              }}
              required
              invalid={Boolean(fieldErrors.date)}
              aria-describedby={fieldErrors.date ? "event-date-err" : undefined}
            />
            <FieldError id="event-date-err">{fieldErrors.date}</FieldError>
          </div>
          <div className="space-y-1">
            <FieldLabel htmlFor="event-time" required>
              Hora
            </FieldLabel>
            <TimeField
              id="event-time"
              value={form.time}
              onChange={(hhmm) => {
                setForm((f) => ({ ...f, time: hhmm }));
                setFieldErrors((prev) => {
                  const { time: _t, ...rest } = prev;
                  return rest;
                });
              }}
              optional={false}
              invalid={Boolean(fieldErrors.time)}
              aria-describedby={fieldErrors.time ? "event-time-err" : undefined}
            />
            <FieldError id="event-time-err">{fieldErrors.time}</FieldError>
          </div>
        </div>
        <FieldLabel htmlFor="event-location">Local</FieldLabel>
        <Input
          id="event-location"
          value={form.location}
          onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
        />
        <FieldLabel htmlFor="event-opponent">Adversário</FieldLabel>
        <Input
          id="event-opponent"
          value={form.opponent}
          onChange={(e) => setForm((f) => ({ ...f, opponent: e.target.value }))}
        />
        <FieldLabel htmlFor="event-result">Resultado</FieldLabel>
        <Input
          id="event-result"
          value={form.result}
          onChange={(e) => setForm((f) => ({ ...f, result: e.target.value }))}
        />
        <FieldLabel htmlFor="event-description">Descrição</FieldLabel>
        <Textarea
          id="event-description"
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
        />
        <KrajeeFileInput
          key={editingId ?? "new"}
          label="Imagem do evento"
          folder="events"
          value={imageKey}
          onChange={setImageKey}
          preview="wide"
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

      <AdminListBody
        loading={loading}
        empty={!loading && events.length === 0}
        emptyTitle="Ainda sem eventos"
        emptyDescription="Cria o primeiro evento."
        actionLabel="Novo evento"
        onAction={goToCreate}
        skeletonCols={4}
      >
        <ul className="space-y-2">
          {events.map((e) => (
            <li
              key={e.id}
              className="flex flex-col gap-3 border border-line bg-panel p-4 text-cream sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                {mediaUrl(e.imageKey) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaUrl(e.imageKey)!} alt="" className="h-12 w-12 shrink-0 object-cover" />
                ) : null}
                <span className="min-w-0 break-words">
                  {e.title} · {formatDateTime(e.date)}
                  {e.published === false && (
                    <span className="ml-2 text-xs text-muted">rascunho</span>
                  )}
                </span>
              </div>
              <div className="flex shrink-0 gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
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
      </AdminListBody>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}