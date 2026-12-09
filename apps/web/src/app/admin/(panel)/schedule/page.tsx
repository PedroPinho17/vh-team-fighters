"use client";

import { AdminToast } from "@/components/admin/admin-toast";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { buildDeleteConfirm, scheduleSlotLabel } from "@/lib/admin-delete";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { TimeField } from "@/components/ui/time-field";
import { nextListOrder, ORDER_FIELD_HINT } from "@/lib/next-list-order";
import { dayLabels } from "@/lib/utils";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import type { Modality } from "@/lib/site-content";
import { WEEK_DAY_ORDER, type WeekDayCode } from "@/lib/schedule-week";
import {
  addMinutesHhmm,
  isEndAfterStart,
  setWeekDays,
  toggleScheduleModalityId,
  toggleWeekDay,
  WEEKDAY_SHORTCUTS,
} from "@/lib/schedule-form";

const SELECT_CLASS =
  "h-11 rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

type SlotModality = { id: string; name: string; slug: string };

type Slot = {
  id: string;
  day: string;
  startTime: string;
  endTime: string;
  modality: string;
  modalityId?: string | null;
  modalityIds?: string[];
  modalities?: SlotModality[];
  level?: string | null;
  note?: string | null;
  sortOrder?: number;
  published?: boolean;
  overlapWarnings?: string[];
};

function emptyForm(nextOrder = 1) {
  return {
    days: ["MONDAY"] as WeekDayCode[],
    day: "MONDAY" as WeekDayCode,
    startTime: "19:00",
    endTime: "20:30",
    modality: "",
    modalityIds: [] as string[],
    level: "",
    sortOrder: String(nextOrder),
    published: true,
    endTouched: false,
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

  const overlapHint = useMemo(() => {
    if (!form.startTime || !form.endTime || !isEndAfterStart(form.startTime, form.endTime)) {
      return null;
    }
    const days = editingId ? [form.day] : form.days;
    const warnings: string[] = [];
    for (const day of days) {
      for (const other of slots) {
        if (editingId && other.id === editingId) continue;
        if (other.day !== day) continue;
        if (!(form.startTime < other.endTime && other.startTime < form.endTime)) continue;
        const otherIds = other.modalityIds?.length
          ? other.modalityIds
          : other.modalityId
            ? [other.modalityId]
            : [];
        if (form.modalityIds.length && otherIds.length) {
          const shared = form.modalityIds.filter((id) => otherIds.includes(id));
          if (!shared.length) continue;
        } else if (form.modalityIds.length || otherIds.length) {
          continue;
        } else if (
          normalizeTextInput(form.modality).toLowerCase() !==
          normalizeTextInput(other.modality).toLowerCase()
        ) {
          continue;
        }
        warnings.push(
          `${dayLabels[day] ?? day}: sobreposição com ${other.startTime}–${other.endTime} (${other.modality}).`,
        );
      }
    }
    return warnings.length ? warnings : null;
  }, [form, slots, editingId]);

  async function load() {
    const [nextSlots, nextModalities] = await Promise.all([
      adminFetch<Slot[]>("/api/admin/schedule"),
      adminFetch<Modality[]>("/api/admin/modalities"),
    ]);
    setSlots(nextSlots);
    setModalities(nextModalities.filter((m) => m.published !== false));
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
    const modalityIds =
      s.modalityIds?.length
        ? [...s.modalityIds]
        : s.modalities?.length
          ? s.modalities.map((m) => m.id)
          : s.modalityId
            ? [s.modalityId]
            : [];
    const next = {
      days: [s.day as WeekDayCode],
      day: s.day as WeekDayCode,
      startTime: s.startTime,
      endTime: s.endTime,
      modality: modalityIds.length ? "" : s.modality,
      modalityIds,
      level: s.level ?? "",
      sortOrder: String(s.sortOrder ?? 0),
      published: s.published ?? true,
      endTouched: true,
    };
    setEditingId(s.id);
    setForm(next);
    setFieldErrors({});
    markClean(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function duplicate(s: Slot) {
    if (dirty && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    const modalityIds =
      s.modalityIds?.length
        ? [...s.modalityIds]
        : s.modalities?.length
          ? s.modalities.map((m) => m.id)
          : s.modalityId
            ? [s.modalityId]
            : [];
    const next = {
      ...emptyForm(nextListOrder(slots.map((x) => x.sortOrder))),
      days: [s.day as WeekDayCode],
      day: s.day as WeekDayCode,
      startTime: s.startTime,
      endTime: s.endTime,
      modality: modalityIds.length ? "" : s.modality,
      modalityIds,
      level: s.level ?? "",
      published: s.published ?? true,
      endTouched: true,
    };
    setEditingId(null);
    setForm(next);
    setFieldErrors({});
    markClean(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function setStart(hhmm: string) {
    setForm((f) => {
      const next = { ...f, startTime: hhmm };
      if (!f.endTouched || !f.endTime) {
        const suggested = addMinutesHhmm(hhmm, 90);
        if (suggested) next.endTime = suggested;
      }
      return next;
    });
    setFieldErrors((prev) => {
      const { startTime: _s, endTime: _e, ...rest } = prev;
      return rest;
    });
  }

  function setEnd(hhmm: string) {
    setForm((f) => ({ ...f, endTime: hhmm, endTouched: true }));
    setFieldErrors((prev) => {
      const { endTime: _e, ...rest } = prev;
      return rest;
    });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving) return;
    const formEl = e.currentTarget;
    setFieldErrors({});
    const nextErrors: Record<string, string> = {};
    if (!form.startTime) nextErrors.startTime = "Indique a hora";
    if (!form.endTime) nextErrors.endTime = "Indique a hora";
    if (form.startTime && form.endTime && !isEndAfterStart(form.startTime, form.endTime)) {
      nextErrors.endTime = "A hora de fim tem de ser depois da hora de início.";
    }
    if (!editingId && !form.days.length) nextErrors.days = "Escolhe pelo menos um dia.";
    if (!form.modalityIds.length && !normalizeTextInput(form.modality)) {
      nextErrors.modality = "Indica um texto livre ou escolhe pelo menos uma modalidade.";
    }
    if (Object.keys(nextErrors).length) {
      setFieldErrors(nextErrors);
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    if (!formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }

    const base = {
      startTime: form.startTime,
      endTime: form.endTime,
      modality: normalizeTextInput(form.modality),
      modalityIds: form.modalityIds,
      level: normalizeTextInput(form.level) || null,
      sortOrder: Number(form.sortOrder) || 0,
      published: form.published,
    };

    const ok = await run(
      () =>
        editingId
          ? adminFetch(`/api/admin/schedule/${editingId}`, {
              method: "PUT",
              body: JSON.stringify({ ...base, day: form.day }),
            })
          : form.days.length === 1
            ? adminFetch("/api/admin/schedule", {
                method: "POST",
                body: JSON.stringify({ ...base, day: form.days[0] }),
              })
            : adminFetch("/api/admin/schedule/bulk", {
                method: "POST",
                body: JSON.stringify({ ...base, days: form.days }),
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

  const grouped = WEEK_DAY_ORDER.map((day) => ({
    day,
    items: slots
      .filter((s) => s.day === day)
      .sort(
        (a, b) =>
          (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.startTime.localeCompare(b.startTime),
      ),
  })).filter((g) => g.items.length > 0);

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
        key={editingId ?? "new"}
        onSubmit={onSubmit}
        className="grid max-w-xl gap-3 border border-line bg-panel p-4 sm:p-5 text-cream"
        noValidate
      >
        <p className="text-sm font-semibold text-muted">
          {editingId ? "A editar" : "Criar novo"}
        </p>

        {editingId ? (
          <>
            <FieldLabel htmlFor="schedule-day" required>
              Dia
            </FieldLabel>
            <select
              id="schedule-day"
              className={SELECT_CLASS}
              value={form.day}
              onChange={(e) =>
                setForm((f) => ({ ...f, day: e.target.value as WeekDayCode }))
              }
              required
            >
              {WEEK_DAY_ORDER.map((value) => (
                <option key={value} value={value}>
                  {dayLabels[value]}
                </option>
              ))}
            </select>
          </>
        ) : (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-cream">
              Dias<span className="text-accent-bright" aria-hidden> *</span>
              <span className="sr-only"> (obrigatório, pelo menos um)</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setForm((f) => ({ ...f, days: setWeekDays(WEEKDAY_SHORTCUTS.weekdays) }))
                }
              >
                Segunda a sexta
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setForm((f) => ({ ...f, days: setWeekDays(WEEKDAY_SHORTCUTS.all) }))
                }
              >
                Todos os dias
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setForm((f) => ({ ...f, days: [] }))}
              >
                Limpar
              </Button>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-describedby="schedule-days-err">
              {WEEK_DAY_ORDER.map((day) => {
                const checked = form.days.includes(day);
                return (
                  <label
                    key={day}
                    className={`flex min-h-11 cursor-pointer items-center gap-2 border px-3 py-1.5 text-sm sm:pointer-fine:min-h-0 ${
                      checked
                        ? "border-accent bg-accent/20 text-cream"
                        : "border-line-strong text-cream/75"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="accent-accent"
                      checked={checked}
                      onChange={() =>
                        setForm((f) => ({
                          ...f,
                          days: setWeekDays(toggleWeekDay(f.days, day)),
                        }))
                      }
                    />
                    {dayLabels[day]}
                  </label>
                );
              })}
            </div>
            <FieldError id="schedule-days-err">{fieldErrors.days}</FieldError>
          </fieldset>
        )}

        <FieldLabel htmlFor="schedule-start" required>
          Início
        </FieldLabel>
        <TimeField
          id="schedule-start"
          value={form.startTime}
          onChange={setStart}
          optional={false}
          required
          invalid={Boolean(fieldErrors.startTime)}
          aria-describedby={fieldErrors.startTime ? "schedule-start-err" : undefined}
        />
        <FieldError id="schedule-start-err">{fieldErrors.startTime}</FieldError>

        <FieldLabel htmlFor="schedule-end" required>
          Fim
        </FieldLabel>
        <TimeField
          id="schedule-end"
          value={form.endTime}
          onChange={setEnd}
          optional={false}
          required
          invalid={Boolean(fieldErrors.endTime)}
          aria-describedby={fieldErrors.endTime ? "schedule-end-err" : undefined}
        />
        <FieldError id="schedule-end-err">{fieldErrors.endTime}</FieldError>
        <FieldHint id="schedule-end-hint">
          Se deixares o fim em branco, sugerimos início + 1 h 30 (podes alterar).
        </FieldHint>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-cream">Modalidades</legend>
          <div className="flex flex-wrap gap-2">
            {modalities.map((m) => {
              const checked = form.modalityIds.includes(m.id);
              return (
                <label
                  key={m.id}
                  className={`flex min-h-11 cursor-pointer items-center gap-2 border px-3 py-1.5 text-sm sm:pointer-fine:min-h-0 ${
                    checked
                      ? "border-accent bg-accent/20 text-cream"
                      : "border-line-strong text-cream/75"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="accent-accent"
                    checked={checked}
                    onChange={() =>
                      setForm((f) => ({
                        ...f,
                        modalityIds: toggleScheduleModalityId(f.modalityIds, m.id),
                        modality: "",
                      }))
                    }
                  />
                  {m.name}
                </label>
              );
            })}
            {!modalities.length && (
              <p className="text-xs text-muted">Sem modalidades publicadas.</p>
            )}
          </div>
        </fieldset>

        {form.modalityIds.length === 0 ? (
          <>
            <FieldLabel htmlFor="schedule-modality-name" required>
              Texto livre
            </FieldLabel>
            <Input
              id="schedule-modality-name"
              value={form.modality}
              onChange={(e) => setForm((f) => ({ ...f, modality: e.target.value }))}
              placeholder="Ex.: Treino livre"
              required
              aria-invalid={fieldErrors.modality ? true : undefined}
              aria-describedby={
                fieldErrors.modality
                  ? "schedule-modality-name-err schedule-modality-hint"
                  : "schedule-modality-hint"
              }
            />
            <FieldError id="schedule-modality-name-err">{fieldErrors.modality}</FieldError>
            <FieldHint id="schedule-modality-hint">
              Usa texto livre quando o horário não corresponde a uma modalidade do catálogo.
            </FieldHint>
          </>
        ) : null}

        {overlapHint ? (
          <p role="status" className="border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-100">
            {overlapHint.join(" ")}
          </p>
        ) : null}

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
        <div className="space-y-6">
          {grouped.map((group) => (
            <section key={group.day}>
              <h2 className="mb-2 font-display text-2xl tracking-wide text-cream">
                {dayLabels[group.day] ?? group.day}
              </h2>
              <ul className="space-y-2">
                {group.items.map((s) => {
                  const chips =
                    s.modalities?.length
                      ? s.modalities
                      : s.modality
                        ? [{ id: s.id, name: s.modality, slug: "" }]
                        : [];
                  return (
                    <li
                      key={s.id}
                      className="flex flex-col gap-3 border border-line bg-panel p-4 text-cream sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold">
                          {s.startTime}–{s.endTime}
                          {s.level ? ` · ${s.level}` : ""}
                          {s.published === false && (
                            <span className="ml-2 text-xs text-muted">rascunho</span>
                          )}
                        </p>
                        {chips.length > 0 ? (
                          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Modalidades">
                            {chips.map((m) => (
                              <li
                                key={m.id}
                                className="border border-line-strong px-2 py-0.5 text-xs text-cream/80"
                              >
                                {m.name}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        {s.overlapWarnings?.length ? (
                          <p className="mt-2 text-xs text-amber-100/90">
                            {s.overlapWarnings.join(" ")}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
                        <Button size="sm" variant="outline" onClick={() => startEdit(s)}>
                          Editar
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => duplicate(s)}>
                          Duplicar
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
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </AdminListBody>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
