"use client";

import { AdminToast } from "@/components/admin/admin-toast";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { buildDeleteConfirm, scheduleSlotLabel } from "@/lib/admin-delete";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { nextListOrder, ORDER_FIELD_HINT } from "@/lib/next-list-order";
import { dayLabels } from "@/lib/utils";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import type { Modality } from "@/lib/site-content";

const SELECT_CLASS =
  "h-11 rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

type Slot = {
  id: string;
  day: string;
  startTime: string;
  endTime: string;
  modality: string;
  modalityId?: string | null;
  level?: string | null;
  note?: string | null;
  sortOrder?: number;
  published?: boolean;
};

function emptyForm(nextOrder = 1) {
  return {
    day: "MONDAY",
    startTime: "19:00",
    endTime: "20:30",
    modality: "",
    modalityId: "",
    level: "",
    sortOrder: String(nextOrder),
    published: true,
  };
}

export default function AdminSchedulePage() {
  const { data: session } = authClient.useSession();
  const { loading, runLoad } = useListLoading();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [modalities, setModalities] = useState<Modality[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(() => emptyForm());
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { toast, dismiss, saving, run } = useAdminSave();
  const { dirty, markClean } = useDirtyState(form);
  useUnsavedChangesWarning(dirty, saving);
  const button = saveButtonState({
    saving,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : "Adicionar",
  });

  async function load() {
    const [nextSlots, nextModalities] = await Promise.all([
      adminFetch<Slot[]>("/api/admin/schedule"),
      adminFetch<Modality[]>("/api/admin/modalities"),
    ]);
    setSlots(nextSlots);
    setModalities(nextModalities);
    return nextSlots;
  }

  useEffect(() => {
    if (session) {
      runLoad(async () => {
        const data = await load();
        resetForm(data);
      }).catch(console.error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial list + create prefill
  }, [session, runLoad]);

  function resetForm(list?: Slot[]) {
    const source = Array.isArray(list) ? list : slots;
    const next = emptyForm(nextListOrder(source.map((s) => s.sortOrder)));
    setEditingId(null);
    setForm(next);
    setFieldErrors({});
    markClean(next);
  }

  function goToCreate() {
    resetForm();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function startEdit(s: Slot) {
    if (dirty && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    const next = {
      day: s.day,
      startTime: s.startTime,
      endTime: s.endTime,
      modality: s.modality,
      modalityId: s.modalityId ?? "",
      level: s.level ?? "",
      sortOrder: String(s.sortOrder ?? 0),
      published: s.published ?? true,
    };
    setEditingId(s.id);
    setForm(next);
    setFieldErrors({});
    markClean(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving) return;
    const formEl = e.currentTarget;
    setFieldErrors({});
    if (!formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const payload = {
      day: form.day,
      startTime: normalizeTextInput(form.startTime),
      endTime: normalizeTextInput(form.endTime),
      modality: normalizeTextInput(form.modality),
      modalityId: form.modalityId || null,
      level: normalizeTextInput(form.level) || null,
      sortOrder: Number(form.sortOrder) || 0,
      published: form.published,
    };
    const ok = await run(
      () =>
        editingId
          ? adminFetch(`/api/admin/schedule/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            })
          : adminFetch("/api/admin/schedule", {
              method: "POST",
              body: JSON.stringify(payload),
            }),
      { tags: ADMIN_AREA_TAGS.schedule },
    );
    if (ok) {
      await runLoad(async () => {
        const data = await load();
        resetForm(data);
      }).catch(console.error);
    }
  }

  async function remove(id: string, label: string) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(label, "este horário") }))) return;
    const ok = await run(() => adminFetch(`/api/admin/schedule/${id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.schedule,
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
        <h1 className="font-display text-4xl sm:text-5xl">Horários</h1>
        {editingId && (
          <Button type="button" variant="secondary" onClick={() => resetForm()}>
            Novo horário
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
        <FieldLabel htmlFor="schedule-day" required>
          Dia
        </FieldLabel>
        <select
          id="schedule-day"
          className={SELECT_CLASS}
          value={form.day}
          onChange={(e) => setForm((f) => ({ ...f, day: e.target.value }))}
          required
        >
          {Object.entries(dayLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <FieldLabel htmlFor="schedule-start" required>
          Início
        </FieldLabel>
        <Input
          id="schedule-start"
          value={form.startTime}
          onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))}
          placeholder="19:00"
          required
          aria-invalid={fieldErrors.startTime ? true : undefined}
          aria-describedby={fieldErrors.startTime ? "schedule-start-err" : undefined}
        />
        <FieldError id="schedule-start-err">{fieldErrors.startTime}</FieldError>
        <FieldLabel htmlFor="schedule-end" required>
          Fim
        </FieldLabel>
        <Input
          id="schedule-end"
          value={form.endTime}
          onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))}
          placeholder="20:30"
          required
          aria-invalid={fieldErrors.endTime ? true : undefined}
          aria-describedby={fieldErrors.endTime ? "schedule-end-err" : undefined}
        />
        <FieldError id="schedule-end-err">{fieldErrors.endTime}</FieldError>
        <FieldLabel htmlFor="schedule-modality-id">Modalidade</FieldLabel>
        <select
          id="schedule-modality-id"
          className={SELECT_CLASS}
          value={form.modalityId}
          onChange={(e) => {
            const modalityId = e.target.value;
            const picked = modalities.find((m) => m.id === modalityId);
            setForm((f) => ({
              ...f,
              modalityId,
              modality: picked?.name ?? f.modality,
            }));
          }}
        >
          <option value="">Texto livre</option>
          {modalities.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <FieldLabel htmlFor="schedule-modality-name" required>
          Nome apresentado no horário
        </FieldLabel>
        <Input
          id="schedule-modality-name"
          value={form.modality}
          onChange={(e) =>
            setForm((f) => ({ ...f, modality: e.target.value, modalityId: "" }))
          }
          placeholder="Nome apresentado no horário"
          required
          aria-invalid={fieldErrors.modality ? true : undefined}
          aria-describedby={fieldErrors.modality ? "schedule-modality-name-err" : undefined}
        />
        <FieldError id="schedule-modality-name-err">{fieldErrors.modality}</FieldError>
        <FieldLabel htmlFor="schedule-level">Nível</FieldLabel>
        <Input
          id="schedule-level"
          value={form.level}
          onChange={(e) => setForm((f) => ({ ...f, level: e.target.value }))}
        />
        <FieldLabel htmlFor="schedule-order">Ordem</FieldLabel>
        <Input
          id="schedule-order"
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          value={form.sortOrder}
          onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
          aria-describedby="schedule-order-hint"
        />
        <FieldHint id="schedule-order-hint">{ORDER_FIELD_HINT}</FieldHint>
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

      <AdminListBody
        loading={loading}
        empty={!loading && slots.length === 0}
        emptyTitle="Ainda sem horários"
        emptyDescription="Cria o primeiro horário."
        actionLabel="Novo horário"
        onAction={goToCreate}
        skeletonCols={3}
      >
        <ul className="space-y-2">
          {[...slots]
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
            .map((s) => (
            <li
              key={s.id}
              className="flex flex-col gap-3 border border-line bg-panel p-4 text-cream sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <span className="min-w-0 break-words">
                {dayLabels[s.day] ?? s.day} · {s.startTime}-{s.endTime} · {s.modality}
                {s.level ? ` · ${s.level}` : ""}
                {s.published === false && <span className="ml-2 text-xs text-muted">rascunho</span>}
              </span>
              <div className="flex shrink-0 gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
                <Button size="sm" variant="outline" onClick={() => startEdit(s)}>
                  Editar
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => remove(s.id, scheduleSlotLabel(s, dayLabels))}
                >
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