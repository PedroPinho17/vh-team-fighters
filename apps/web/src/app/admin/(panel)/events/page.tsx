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
import { buildDeleteConfirm } from "@/lib/admin-delete";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import { can } from "@vh/shared";
import { TranslationStatusBadges } from "@/components/admin/translation-status-badges";
import { useTranslationSummary } from "@/hooks/use-translation-summary";
import { useDeeplStatus } from "@/hooks/use-deepl-status";
import { useAdminEditQuery, scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { normalizeRole } from "@/lib/roles";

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
  const canTranslate = can(
    normalizeRole((session?.user as { role?: string } | undefined)?.role),
    "sistema.traducoes",
  );
  const { summary, refresh: refreshTranslationSummary } = useTranslationSummary("event", canTranslate);
  const { deeplConfigured } = useDeeplStatus(canTranslate);
  const { loading, runLoad } = useListLoading();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [imageKey, setImageKey] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { toast, dismiss, saving, run, showError, showSuccess } = useAdminSave();
  const [translating, setTranslating] = useState(false);
  const { dirty, markClean } = useDirtyState({ form, imageKey });
  // Unsaved text in a translation tab counts as unsaved work too.
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  useAdminFormDraft({
    screen: "events",
    draftId: modalOpen ? (editingId ?? "new") : null,
    value: { form, imageKey },
    dirty,
    onRestore: (draft) => {
      setForm(draft.form);
      setImageKey(draft.imageKey);
    },
  });
  const button = saveButtonState({
    saving: saving || translating,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : "Adicionar",
  });

  useAdminEditQuery({
    ready: !loading,
    onOpen: (id, focusTranslations) => {
      const item = events.find((e) => e.id === id);
      if (!item) return;
      void (async () => {
        await startEdit(item);
        if (focusTranslations) scrollToTranslationsSection();
      })();
    },
  });

  function buildEventPayload(formEl: HTMLFormElement | null): Record<string, unknown> | null {
    const nextErrors: Record<string, string> = {};
    if (!form.date) nextErrors.date = "Indique a data";
    if (!form.time) nextErrors.time = "Indique a hora";
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      if (formEl) requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    if (formEl && !formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    return {
      title: normalizeTextInput(form.title),
      date: new Date(`${form.date}T${form.time}`).toISOString(),
      location: normalizeTextInput(form.location) || null,
      description: normalizeTextInput(form.description) || null,
      opponent: normalizeTextInput(form.opponent) || null,
      result: normalizeTextInput(form.result) || null,
      imageKey: imageKey,
      published: form.published,
    };
  }

  async function onSaveAndTranslate() {
    if (saving || translating) return;
    if (editingId && !dirty) return;
    const formEl = document.getElementById("event-form") as HTMLFormElement | null;
    const payload = buildEventPayload(formEl);
    if (!payload) return;
    setTranslating(true);
    try {
      const outcome = await saveAndTranslate({
        entityType: "event",
        save: async () => {
          if (editingId) {
            await adminFetch(`/api/admin/events/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            });
            return editingId;
          }
          const created = await adminFetch<EventItem>("/api/admin/events", {
            method: "POST",
            body: JSON.stringify(payload),
          });
          return created.id;
        },
      });
      showSuccess(outcome.message);
      resetForm();
      await runLoad(() => load()).catch(console.error);
      void refreshTranslationSummary();
    } catch (err) {
      showError(err instanceof Error ? err.message : null);
    } finally {
      setTranslating(false);
    }
  }

  async function load() {
    setEvents(await adminFetch<EventItem[]>("/api/admin/events"));
  }

  useEffect(() => {
    if (userId) {
      runLoad(() => load()).catch(console.error);
    }
  }, [userId, runLoad]);

  function resetForm() {
    clearAdminFormDraft("events", editingId ?? "new");
    setModalOpen(false);
    setEditingId(null);
    setForm(empty);
    setImageKey(null);
    setFieldErrors({});
    markClean({ form: empty, imageKey: null });
  }

  function openNew() {
    setEditingId(null);
    setForm(empty);
    setImageKey(null);
    setFieldErrors({});
    markClean({ form: empty, imageKey: null });
    setModalOpen(true);
  }

  async function closeModal() {
    if ((dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    clearAdminFormDraft("events", editingId ?? "new");
    setModalOpen(false);
    setEditingId(null);
    setFieldErrors({});
  }

  async function startEdit(e: EventItem) {
    if (
      (dirty || translationDirty) &&
      modalOpen &&
      !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))
    ) {
      return;
    }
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
    setModalOpen(true);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving || translating) return;
    const formEl = e.currentTarget;
    const payload = buildEventPayload(formEl);
    if (!payload) return;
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
      void refreshTranslationSummary();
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
      void refreshTranslationSummary();
      if (editingId === id) resetForm();
      await runLoad(() => load()).catch(console.error);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl sm:text-5xl">Eventos</h1>
        <Button type="button" onClick={openNew}>
          Novo evento
        </Button>
      </div>

      <AdminListBody
        loading={loading}
        empty={!loading && events.length === 0}
        emptyTitle="Ainda sem eventos"
        emptyDescription="Cria o primeiro evento."
        actionLabel="Novo evento"
        onAction={openNew}
        skeletonCols={4}
      >
        <ul className="space-y-2">
          {events.map((e) => (
            <li
              key={e.id}
              className="flex cursor-pointer flex-col gap-3 border border-line bg-panel p-4 text-cream hover:bg-panel-2/50 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              onDoubleClick={(ev) => {
                if (shouldHandleRowDoubleClick(ev)) void startEdit(e);
              }}
            >
              <div className="flex min-w-0 items-center gap-3">
                {mediaUrl(e.imageKey) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaUrl(e.imageKey)!} alt="" className="h-12 w-12 shrink-0 object-cover" />
                ) : null}
                <div className="min-w-0 break-words">
                  <span>
                    {e.title} · {formatDateTime(e.date)}
                    {e.published === false && (
                      <span className="ml-2 text-xs text-muted">rascunho</span>
                    )}
                  </span>
                  {canTranslate ? (
                    <TranslationStatusBadges
                      placement="inline"
                      summary={summary?.items[e.id]}
                      onClick={() => {
                        void startEdit(e);
                        scrollToTranslationsSection();
                      }}
                    />
                  ) : null}
                </div>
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

      {modalOpen ? (
        <AdminModal
          title={editingId ? "Editar evento" : "Novo evento"}
          onClose={() => {
            void closeModal();
          }}
          size="lg"
        >
          <form
            key={editingId ?? "new"}
            id="event-form"
            onSubmit={onSubmit}
            className="grid gap-3"
            noValidate
          >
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
          aspect={null}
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
            {editingId ? (
              <div className="mt-6">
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
              <Button type="submit" form="event-form" disabled={button.disabled}>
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