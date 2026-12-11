"use client";

import { AdminToast } from "@/components/admin/admin-toast";
import { SITE_LIMITS_COPY, SiteLimitsCard } from "@/components/admin/site-limits-card";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { clearAdminFormDraft, useAdminFormDraft } from "@/hooks/use-admin-form-draft";
import { shouldHandleRowDoubleClick } from "@/lib/admin-row-dblclick";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { buildDeleteConfirm, scheduleSlotLabel } from "@/lib/admin-delete";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { SelectAllNone } from "@/components/admin/select-all-none";
import { allOptionsSelected, selectAllKeepingUnlisted } from "@/lib/bulk-select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { DateField } from "@/components/ui/date-field";
import { TimeField } from "@/components/ui/time-field";
import { nextListOrder, ORDER_FIELD_HINT } from "@/lib/next-list-order";
import { dayLabels } from "@/lib/utils";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import { formatDate } from "@/lib/format";
import type { Modality } from "@/lib/site-content";
import { lisbonTodayYmd, WEEK_DAY_ORDER, type WeekDayCode } from "@/lib/schedule-week";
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

type ExceptionKind = "CLOSED" | "SPECIAL_HOURS";

type ScheduleExceptionRow = {
  id: string;
  startDate: string;
  endDate: string;
  kind: ExceptionKind;
  title: string;
  note?: string | null;
  specialStartTime?: string | null;
  specialEndTime?: string | null;
  published?: boolean;
};

type PanelTab = "slots" | "exceptions";

function emptySlotForm(nextOrder = 1) {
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

function emptyExceptionForm(today = lisbonTodayYmd()) {
  return {
    startDate: today,
    endDate: today,
    kind: "CLOSED" as ExceptionKind,
    title: "",
    note: "",
    specialStartTime: "",
    specialEndTime: "",
    published: true,
  };
}

function modalityIdsOf(s: Slot): string[] {
  if (s.modalityIds?.length) return [...s.modalityIds];
  if (s.modalities?.length) return s.modalities.map((m) => m.id);
  if (s.modalityId) return [s.modalityId];
  return [];
}

function formatExceptionDates(row: ScheduleExceptionRow): string {
  const start = formatDate(row.startDate);
  if (row.endDate === row.startDate) return start;
  return `${start} – ${formatDate(row.endDate)}`;
}

export default function AdminSchedulePage() {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const { loading, runLoad } = useListLoading();
  const [tab, setTab] = useState<PanelTab>("slots");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [exceptions, setExceptions] = useState<ScheduleExceptionRow[]>([]);
  const [modalities, setModalities] = useState<Modality[]>([]);
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [exceptionModalOpen, setExceptionModalOpen] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [editingExceptionId, setEditingExceptionId] = useState<string | null>(null);
  const [slotForm, setSlotForm] = useState(() => emptySlotForm());
  const [exceptionForm, setExceptionForm] = useState(() => emptyExceptionForm());
  const [slotFieldErrors, setSlotFieldErrors] = useState<Record<string, string>>({});
  const [exceptionFieldErrors, setExceptionFieldErrors] = useState<Record<string, string>>({});
  const [pastOpen, setPastOpen] = useState(false);
  const { toast, dismiss, saving, run } = useAdminSave();
  const { dirty: slotDirty, markClean: markSlotClean } = useDirtyState(slotForm);
  const { dirty: exceptionDirty, markClean: markExceptionClean } = useDirtyState(exceptionForm);
  useUnsavedChangesWarning(slotDirty || exceptionDirty, saving);
  useAdminFormDraft({
    screen: "schedule-slot",
    draftId: slotModalOpen ? (editingSlotId ?? "new") : null,
    value: slotForm,
    dirty: slotDirty,
    onRestore: (draft) => setSlotForm(draft),
  });
  useAdminFormDraft({
    screen: "schedule-exception",
    draftId: exceptionModalOpen ? (editingExceptionId ?? "new") : null,
    value: exceptionForm,
    dirty: exceptionDirty,
    onRestore: (draft) => setExceptionForm(draft),
  });

  const slotButton = saveButtonState({
    saving,
    dirty: slotDirty,
    idleLabel: editingSlotId ? "Guardar alterações" : "Adicionar",
  });
  const exceptionButton = saveButtonState({
    saving,
    dirty: exceptionDirty,
    idleLabel: editingExceptionId ? "Guardar alterações" : "Criar exceção",
  });

  const overlapHint = useMemo(() => {
    if (
      !slotForm.startTime ||
      !slotForm.endTime ||
      !isEndAfterStart(slotForm.startTime, slotForm.endTime)
    ) {
      return null;
    }
    const days = editingSlotId ? [slotForm.day] : slotForm.days;
    const warnings: string[] = [];
    for (const day of days) {
      for (const other of slots) {
        if (editingSlotId && other.id === editingSlotId) continue;
        if (other.day !== day) continue;
        if (!(slotForm.startTime < other.endTime && other.startTime < slotForm.endTime)) continue;
        const otherIds = modalityIdsOf(other);
        if (slotForm.modalityIds.length && otherIds.length) {
          const shared = slotForm.modalityIds.filter((id) => otherIds.includes(id));
          if (!shared.length) continue;
        } else if (slotForm.modalityIds.length || otherIds.length) {
          continue;
        } else if (
          normalizeTextInput(slotForm.modality).toLowerCase() !==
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
  }, [slotForm, slots, editingSlotId]);

  const todayYmd = lisbonTodayYmd();
  const { upcomingExceptions, pastExceptions } = useMemo(() => {
    const upcoming: ScheduleExceptionRow[] = [];
    const past: ScheduleExceptionRow[] = [];
    for (const row of exceptions) {
      if (row.endDate >= todayYmd) upcoming.push(row);
      else past.push(row);
    }
    upcoming.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate));
    past.sort((a, b) => b.endDate.localeCompare(a.endDate) || b.startDate.localeCompare(a.startDate));
    return { upcomingExceptions: upcoming, pastExceptions: past };
  }, [exceptions, todayYmd]);

  async function load() {
    const [nextSlots, nextModalities, nextExceptions] = await Promise.all([
      adminFetch<Slot[]>("/api/admin/schedule"),
      adminFetch<Modality[]>("/api/admin/modalities"),
      adminFetch<ScheduleExceptionRow[]>("/api/admin/schedule-exceptions"),
    ]);
    setSlots(nextSlots);
    setModalities(nextModalities.filter((m) => m.published !== false));
    setExceptions(nextExceptions);
    return { slots: nextSlots, exceptions: nextExceptions };
  }

  useEffect(() => {
    if (userId) {
      runLoad(async () => {
        await load();
      }).catch(console.error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial list
  }, [userId, runLoad]);

  function openNewSlot() {
    const next = emptySlotForm(nextListOrder(slots.map((s) => s.sortOrder)));
    setEditingSlotId(null);
    setSlotForm(next);
    setSlotFieldErrors({});
    markSlotClean(next);
    setSlotModalOpen(true);
  }

  async function startEditSlot(s: Slot) {
    if (slotDirty && slotModalOpen && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    const modalityIds = modalityIdsOf(s);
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
    setEditingSlotId(s.id);
    setSlotForm(next);
    setSlotFieldErrors({});
    markSlotClean(next);
    setSlotModalOpen(true);
  }

  async function duplicateSlot(s: Slot) {
    if (slotDirty && slotModalOpen && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    const modalityIds = modalityIdsOf(s);
    const next = {
      ...emptySlotForm(nextListOrder(slots.map((x) => x.sortOrder))),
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
    setEditingSlotId(null);
    setSlotForm(next);
    setSlotFieldErrors({});
    markSlotClean(next);
    setSlotModalOpen(true);
  }

  async function closeSlotModal() {
    if (slotDirty && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    clearAdminFormDraft("schedule-slot", editingSlotId ?? "new");
    setSlotModalOpen(false);
    setEditingSlotId(null);
    setSlotFieldErrors({});
  }

  function setStart(hhmm: string) {
    setSlotForm((f) => {
      const next = { ...f, startTime: hhmm };
      if (!f.endTouched || !f.endTime) {
        const suggested = addMinutesHhmm(hhmm, 90);
        if (suggested) next.endTime = suggested;
      }
      return next;
    });
    setSlotFieldErrors((prev) => {
      const { startTime: _s, endTime: _e, ...rest } = prev;
      return rest;
    });
  }

  function setEnd(hhmm: string) {
    setSlotForm((f) => ({ ...f, endTime: hhmm, endTouched: true }));
    setSlotFieldErrors((prev) => {
      const { endTime: _e, ...rest } = prev;
      return rest;
    });
  }

  async function onSubmitSlot(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!slotDirty || saving) return;
    const formEl = e.currentTarget;
    setSlotFieldErrors({});
    const nextErrors: Record<string, string> = {};
    if (!slotForm.startTime) nextErrors.startTime = "Indique a hora";
    if (!slotForm.endTime) nextErrors.endTime = "Indique a hora";
    if (
      slotForm.startTime &&
      slotForm.endTime &&
      !isEndAfterStart(slotForm.startTime, slotForm.endTime)
    ) {
      nextErrors.endTime = "A hora de fim tem de ser depois da hora de início.";
    }
    if (!editingSlotId && !slotForm.days.length) nextErrors.days = "Escolhe pelo menos um dia.";
    if (!slotForm.modalityIds.length && !normalizeTextInput(slotForm.modality)) {
      nextErrors.modality = "Indica um texto livre ou escolhe pelo menos uma modalidade.";
    }
    if (Object.keys(nextErrors).length) {
      setSlotFieldErrors(nextErrors);
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    if (!formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }

    const base = {
      startTime: slotForm.startTime,
      endTime: slotForm.endTime,
      modality: normalizeTextInput(slotForm.modality),
      modalityIds: slotForm.modalityIds,
      level: normalizeTextInput(slotForm.level) || null,
      sortOrder: Number(slotForm.sortOrder) || 0,
      published: slotForm.published,
    };

    const ok = await run(
      () =>
        editingSlotId
          ? adminFetch(`/api/admin/schedule/${editingSlotId}`, {
              method: "PUT",
              body: JSON.stringify({ ...base, day: slotForm.day }),
            })
          : slotForm.days.length === 1
            ? adminFetch("/api/admin/schedule", {
                method: "POST",
                body: JSON.stringify({ ...base, day: slotForm.days[0] }),
              })
            : adminFetch("/api/admin/schedule/bulk", {
                method: "POST",
                body: JSON.stringify({ ...base, days: slotForm.days }),
              }),
      { tags: ADMIN_AREA_TAGS.schedule },
    );
    if (ok) {
      await runLoad(async () => {
        await load();
      }).catch(console.error);
      setSlotModalOpen(false);
      setEditingSlotId(null);
      setSlotFieldErrors({});
      const clean = emptySlotForm();
      setSlotForm(clean);
      markSlotClean(clean);
    }
  }

  async function removeSlot(id: string, label: string) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(label, "este horário") }))) return;
    const ok = await run(() => adminFetch(`/api/admin/schedule/${id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.schedule,
      kind: "delete",
    });
    if (ok) {
      await runLoad(async () => {
        await load();
      }).catch(console.error);
      if (editingSlotId === id) {
        setSlotModalOpen(false);
        setEditingSlotId(null);
      }
    }
  }

  function openNewException() {
    const next = emptyExceptionForm();
    setEditingExceptionId(null);
    setExceptionForm(next);
    setExceptionFieldErrors({});
    markExceptionClean(next);
    setExceptionModalOpen(true);
  }

  async function startEditException(row: ScheduleExceptionRow) {
    if (exceptionDirty && exceptionModalOpen && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) {
      return;
    }
    const next = {
      startDate: row.startDate,
      endDate: row.endDate,
      kind: row.kind,
      title: row.title,
      note: row.note ?? "",
      specialStartTime: row.specialStartTime ?? "",
      specialEndTime: row.specialEndTime ?? "",
      published: row.published ?? true,
    };
    setEditingExceptionId(row.id);
    setExceptionForm(next);
    setExceptionFieldErrors({});
    markExceptionClean(next);
    setExceptionModalOpen(true);
  }

  async function closeExceptionModal() {
    if (exceptionDirty && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    clearAdminFormDraft("schedule-exception", editingExceptionId ?? "new");
    setExceptionModalOpen(false);
    setEditingExceptionId(null);
    setExceptionFieldErrors({});
  }

  async function onSubmitException(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!exceptionDirty || saving) return;
    const formEl = e.currentTarget;
    setExceptionFieldErrors({});
    const nextErrors: Record<string, string> = {};
    if (!exceptionForm.startDate) nextErrors.startDate = "Indique a data de início.";
    const endDate = exceptionForm.endDate || exceptionForm.startDate;
    if (exceptionForm.startDate && endDate && endDate < exceptionForm.startDate) {
      nextErrors.endDate = "A data de fim tem de ser igual ou posterior à data de início.";
    }
    if (!normalizeTextInput(exceptionForm.title)) {
      nextErrors.title = "Indica o título ou motivo.";
    }
    if (exceptionForm.kind === "SPECIAL_HOURS") {
      const hasStart = Boolean(exceptionForm.specialStartTime);
      const hasEnd = Boolean(exceptionForm.specialEndTime);
      if (hasStart !== hasEnd) {
        nextErrors.specialEndTime =
          "Indica a hora de início e a hora de fim, ou deixa ambas em branco.";
      } else if (
        hasStart &&
        hasEnd &&
        !isEndAfterStart(exceptionForm.specialStartTime, exceptionForm.specialEndTime)
      ) {
        nextErrors.specialEndTime = "A hora de fim tem de ser depois da hora de início.";
      }
    }
    if (Object.keys(nextErrors).length) {
      setExceptionFieldErrors(nextErrors);
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }

    const body = {
      startDate: exceptionForm.startDate,
      endDate,
      kind: exceptionForm.kind,
      title: normalizeTextInput(exceptionForm.title),
      note: normalizeTextInput(exceptionForm.note) || null,
      specialStartTime:
        exceptionForm.kind === "SPECIAL_HOURS" ? exceptionForm.specialStartTime || null : null,
      specialEndTime:
        exceptionForm.kind === "SPECIAL_HOURS" ? exceptionForm.specialEndTime || null : null,
      published: exceptionForm.published,
    };

    const ok = await run(
      () =>
        editingExceptionId
          ? adminFetch(`/api/admin/schedule-exceptions/${editingExceptionId}`, {
              method: "PUT",
              body: JSON.stringify(body),
            })
          : adminFetch("/api/admin/schedule-exceptions", {
              method: "POST",
              body: JSON.stringify(body),
            }),
      { tags: ADMIN_AREA_TAGS.schedule },
    );
    if (ok) {
      await runLoad(async () => {
        await load();
      }).catch(console.error);
      setExceptionModalOpen(false);
      setEditingExceptionId(null);
      setExceptionFieldErrors({});
      const clean = emptyExceptionForm();
      setExceptionForm(clean);
      markExceptionClean(clean);
    }
  }

  async function removeException(row: ScheduleExceptionRow) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(row.title, "esta exceção") }))) return;
    const ok = await run(
      () => adminFetch(`/api/admin/schedule-exceptions/${row.id}`, { method: "DELETE" }),
      { tags: ADMIN_AREA_TAGS.schedule, kind: "delete" },
    );
    if (ok) {
      await runLoad(async () => {
        await load();
      }).catch(console.error);
      if (editingExceptionId === row.id) {
        setExceptionModalOpen(false);
        setEditingExceptionId(null);
      }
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

  function renderExceptionCard(row: ScheduleExceptionRow) {
    return (
      <li
        key={row.id}
        title="Duplo clique para editar"
        onDoubleClick={(e) => {
          if (shouldHandleRowDoubleClick(e)) void startEditException(row);
        }}
        className="flex cursor-pointer flex-col gap-3 border border-line bg-panel p-4 text-cream hover:bg-panel-2/40 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`border px-2 py-0.5 text-xs font-medium ${
                row.kind === "CLOSED"
                  ? "border-red-400/50 bg-red-500/10 text-red-100"
                  : "border-amber-400/50 bg-amber-500/10 text-amber-100"
              }`}
            >
              {row.kind === "CLOSED" ? "Encerrado" : "Horário especial"}
            </span>
            {row.published === false && (
              <span className="text-xs text-muted">rascunho</span>
            )}
          </div>
          <p className="font-semibold">{row.title}</p>
          <p className="text-sm text-muted">{formatExceptionDates(row)}</p>
          {row.kind === "SPECIAL_HOURS" && row.specialStartTime && row.specialEndTime ? (
            <p className="text-sm text-cream/80">
              {row.specialStartTime}–{row.specialEndTime}
            </p>
          ) : null}
          {row.note ? <p className="text-sm text-cream/70">{row.note}</p> : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
          <Button size="sm" variant="outline" onClick={() => startEditException(row)}>
            Editar
          </Button>
          <Button size="sm" variant="destructive" onClick={() => removeException(row)}>
            Apagar
          </Button>
        </div>
      </li>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl sm:text-5xl">Horários</h1>
        {tab === "slots" ? (
          <Button type="button" onClick={openNewSlot}>
            Novo horário
          </Button>
        ) : (
          <Button type="button" onClick={openNewException}>
            Nova exceção
          </Button>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Secções de horários"
        className="flex flex-wrap gap-2 border-b border-line pb-3"
      >
        <Button
          type="button"
          role="tab"
          aria-selected={tab === "slots"}
          variant={tab === "slots" ? "secondary" : "outline"}
          onClick={() => setTab("slots")}
        >
          Horário semanal
        </Button>
        <Button
          type="button"
          role="tab"
          aria-selected={tab === "exceptions"}
          variant={tab === "exceptions" ? "secondary" : "outline"}
          onClick={() => setTab("exceptions")}
        >
          Exceções e feriados
        </Button>
      </div>

      {tab === "slots" ? (
        <AdminListBody
          loading={loading}
          empty={!loading && slots.length === 0}
          emptyTitle="Ainda sem horários"
          emptyDescription="Cria o primeiro horário."
          actionLabel="Novo horário"
          onAction={openNewSlot}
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
                    const chips = s.modalities?.length
                      ? s.modalities
                      : s.modality
                        ? [{ id: s.id, name: s.modality, slug: "" }]
                        : [];
                    return (
                      <li
                        key={s.id}
                        title="Duplo clique para editar"
                        onDoubleClick={(e) => {
                          if (shouldHandleRowDoubleClick(e)) void startEditSlot(s);
                        }}
                        className="flex cursor-pointer flex-col gap-3 border border-line bg-panel p-4 text-cream hover:bg-panel-2/40 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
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
                          <Button size="sm" variant="outline" onClick={() => startEditSlot(s)}>
                            Editar
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => duplicateSlot(s)}>
                            Duplicar
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => removeSlot(s.id, scheduleSlotLabel(s, dayLabels))}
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
      ) : (
        <AdminListBody
          loading={loading}
          empty={!loading && exceptions.length === 0}
          emptyTitle="Ainda sem exceções"
          emptyDescription="Marca um feriado ou um horário especial sem alterar a grelha semanal."
          actionLabel="Nova exceção"
          onAction={openNewException}
          skeletonCols={2}
        >
          <div className="space-y-6">
            {upcomingExceptions.length > 0 ? (
              <section>
                <h2 className="mb-2 font-display text-2xl tracking-wide text-cream">
                  Próximas
                </h2>
                <ul className="space-y-2">{upcomingExceptions.map(renderExceptionCard)}</ul>
              </section>
            ) : (
              !loading &&
              pastExceptions.length > 0 && (
                <p className="text-sm text-muted">Não há exceções futuras.</p>
              )
            )}

            {pastExceptions.length > 0 ? (
              <section>
                <button
                  type="button"
                  className="flex w-full items-center justify-between border border-line bg-panel/60 px-4 py-3 text-left text-sm text-cream hover:bg-panel"
                  aria-expanded={pastOpen}
                  onClick={() => setPastOpen((v) => !v)}
                >
                  <span>Exceções passadas ({pastExceptions.length})</span>
                  <span className="text-muted">{pastOpen ? "Ocultar" : "Mostrar"}</span>
                </button>
                {pastOpen ? (
                  <ul className="mt-2 space-y-2 opacity-80">
                    {pastExceptions.map(renderExceptionCard)}
                  </ul>
                ) : null}
              </section>
            ) : null}
          </div>
        </AdminListBody>
      )}

      {slotModalOpen ? (
        <AdminModal
          title={editingSlotId ? "Editar horário" : "Novo horário"}
          onClose={() => {
            void closeSlotModal();
          }}
          size="lg"
        >
          <form
            key={editingSlotId ?? "new-slot"}
            id="schedule-slot-form"
            onSubmit={onSubmitSlot}
            className="grid gap-3"
            noValidate
          >
            {editingSlotId ? (
              <>
                <FieldLabel htmlFor="schedule-day" required>
                  Dia
                </FieldLabel>
                <select
                  id="schedule-day"
                  className={SELECT_CLASS}
                  value={slotForm.day}
                  onChange={(e) =>
                    setSlotForm((f) => ({ ...f, day: e.target.value as WeekDayCode }))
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
                  Dias<span className="text-accent-bright" aria-hidden>
                    {" "}
                    *
                  </span>
                  <span className="sr-only"> (obrigatório, pelo menos um)</span>
                </legend>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setSlotForm((f) => ({
                        ...f,
                        days: setWeekDays(WEEKDAY_SHORTCUTS.weekdays),
                      }))
                    }
                  >
                    Segunda a sexta
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setSlotForm((f) => ({ ...f, days: setWeekDays(WEEKDAY_SHORTCUTS.all) }))
                    }
                  >
                    Todos os dias
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setSlotForm((f) => ({ ...f, days: [] }))}
                  >
                    Limpar
                  </Button>
                </div>
                <div
                  className="flex flex-wrap gap-2"
                  role="group"
                  aria-describedby="schedule-days-err"
                >
                  {WEEK_DAY_ORDER.map((day) => {
                    const checked = slotForm.days.includes(day);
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
                            setSlotForm((f) => ({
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
                <FieldError id="schedule-days-err">{slotFieldErrors.days}</FieldError>
              </fieldset>
            )}

            <FieldLabel htmlFor="schedule-start" required>
              Início
            </FieldLabel>
            <TimeField
              id="schedule-start"
              value={slotForm.startTime}
              onChange={setStart}
              optional={false}
              required
              invalid={Boolean(slotFieldErrors.startTime)}
              aria-describedby={slotFieldErrors.startTime ? "schedule-start-err" : undefined}
            />
            <FieldError id="schedule-start-err">{slotFieldErrors.startTime}</FieldError>

            <FieldLabel htmlFor="schedule-end" required>
              Fim
            </FieldLabel>
            <TimeField
              id="schedule-end"
              value={slotForm.endTime}
              onChange={setEnd}
              optional={false}
              required
              invalid={Boolean(slotFieldErrors.endTime)}
              aria-describedby={
                slotFieldErrors.endTime
                  ? "schedule-end-err schedule-end-hint"
                  : "schedule-end-hint"
              }
            />
            <FieldError id="schedule-end-err">{slotFieldErrors.endTime}</FieldError>
            <FieldHint id="schedule-end-hint">
              Se deixares o fim em branco, sugerimos início + 1 h 30 (podes alterar).
            </FieldHint>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-cream">Modalidades</legend>
              {modalities.length > 0 ? (
                <SelectAllNone
                  noun="modalidades"
                  allSelected={allOptionsSelected(modalities, slotForm.modalityIds)}
                  noneSelected={slotForm.modalityIds.length === 0}
                  onSelectAll={() =>
                    setSlotForm((f) => ({
                      ...f,
                      modalityIds: selectAllKeepingUnlisted(modalities, f.modalityIds),
                      modality: "",
                    }))
                  }
                  onSelectNone={() => setSlotForm((f) => ({ ...f, modalityIds: [], modality: "" }))}
                />
              ) : null}
              <div className="flex flex-wrap gap-2">
                {modalities.map((m) => {
                  const checked = slotForm.modalityIds.includes(m.id);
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
                          setSlotForm((f) => ({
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

            {slotForm.modalityIds.length === 0 ? (
              <>
                <FieldLabel htmlFor="schedule-modality-name" required>
                  Texto livre
                </FieldLabel>
                <Input
                  id="schedule-modality-name"
                  value={slotForm.modality}
                  onChange={(e) => setSlotForm((f) => ({ ...f, modality: e.target.value }))}
                  placeholder="Ex.: Treino livre"
                  required
                  aria-invalid={slotFieldErrors.modality ? true : undefined}
                  aria-describedby={
                    slotFieldErrors.modality
                      ? "schedule-modality-name-err schedule-modality-hint"
                      : "schedule-modality-hint"
                  }
                />
                <FieldError id="schedule-modality-name-err">{slotFieldErrors.modality}</FieldError>
                <FieldHint id="schedule-modality-hint">
                  Usa texto livre quando o horário não corresponde a uma modalidade do catálogo.
                </FieldHint>
              </>
            ) : null}

            {overlapHint ? (
              <p
                role="status"
                className="border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-100"
              >
                {overlapHint.join(" ")}
              </p>
            ) : null}

            <FieldLabel htmlFor="schedule-level">Nível</FieldLabel>
            <Input
              id="schedule-level"
              value={slotForm.level}
              onChange={(e) => setSlotForm((f) => ({ ...f, level: e.target.value }))}
            />
            <FieldLabel htmlFor="schedule-order">Ordem</FieldLabel>
            <Input
              id="schedule-order"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={slotForm.sortOrder}
              onChange={(e) => setSlotForm((f) => ({ ...f, sortOrder: e.target.value }))}
              aria-describedby="schedule-order-hint"
            />
            <FieldHint id="schedule-order-hint">{ORDER_FIELD_HINT}</FieldHint>
            <label className="flex min-h-11 items-center gap-2 text-sm sm:pointer-fine:min-h-0">
              <input
                type="checkbox"
                checked={slotForm.published}
                onChange={(e) => setSlotForm((f) => ({ ...f, published: e.target.checked }))}
              />
              Publicado no site
            </label>

            <ModalActions>
              <Button type="button" variant="outline" onClick={() => void closeSlotModal()}>
                Cancelar
              </Button>
              <Button type="submit" form="schedule-slot-form" disabled={slotButton.disabled}>
                {slotButton.label}
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      ) : null}

      {exceptionModalOpen ? (
        <AdminModal
          title={editingExceptionId ? "Editar exceção" : "Nova exceção"}
          description="Feriados e horários especiais substituem a grelha semanal nestas datas."
          onClose={() => {
            void closeExceptionModal();
          }}
          size="lg"
        >
          <form
            key={editingExceptionId ?? "new-exception"}
            id="schedule-exception-form"
            onSubmit={onSubmitException}
            className="grid gap-3"
            noValidate
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <FieldLabel htmlFor="exception-start" required>
                  Data de início
                </FieldLabel>
                <DateField
                  id="exception-start"
                  value={exceptionForm.startDate || null}
                  onChange={(iso) => {
                    setExceptionForm((f) => ({
                      ...f,
                      startDate: iso ?? "",
                      endDate: !f.endDate || f.endDate === f.startDate ? (iso ?? "") : f.endDate,
                    }));
                    setExceptionFieldErrors((prev) => {
                      const { startDate: _s, endDate: _e, ...rest } = prev;
                      return rest;
                    });
                  }}
                  required
                  invalid={Boolean(exceptionFieldErrors.startDate)}
                  aria-describedby={
                    exceptionFieldErrors.startDate ? "exception-start-err" : undefined
                  }
                />
                <FieldError id="exception-start-err">{exceptionFieldErrors.startDate}</FieldError>
              </div>
              <div className="space-y-1">
                <FieldLabel htmlFor="exception-end">Data de fim</FieldLabel>
                <DateField
                  id="exception-end"
                  value={exceptionForm.endDate || null}
                  onChange={(iso) => {
                    setExceptionForm((f) => ({ ...f, endDate: iso ?? "" }));
                    setExceptionFieldErrors((prev) => {
                      const { endDate: _e, ...rest } = prev;
                      return rest;
                    });
                  }}
                  invalid={Boolean(exceptionFieldErrors.endDate)}
                  aria-describedby={
                    exceptionFieldErrors.endDate
                      ? "exception-end-err exception-end-hint"
                      : "exception-end-hint"
                  }
                />
                <FieldError id="exception-end-err">{exceptionFieldErrors.endDate}</FieldError>
                <FieldHint id="exception-end-hint">
                  Opcional: se ficares em branco, usa-se a data de início.
                </FieldHint>
              </div>
            </div>

            <FieldLabel htmlFor="exception-kind" required>
              Tipo
            </FieldLabel>
            <select
              id="exception-kind"
              className={SELECT_CLASS}
              value={exceptionForm.kind}
              onChange={(e) =>
                setExceptionForm((f) => ({
                  ...f,
                  kind: e.target.value as ExceptionKind,
                }))
              }
              required
            >
              <option value="CLOSED">Encerrado</option>
              <option value="SPECIAL_HOURS">Horário especial</option>
            </select>

            {exceptionForm.kind === "SPECIAL_HOURS" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <FieldLabel htmlFor="exception-special-start">Hora início</FieldLabel>
                  <TimeField
                    id="exception-special-start"
                    value={exceptionForm.specialStartTime}
                    onChange={(hhmm) =>
                      setExceptionForm((f) => ({ ...f, specialStartTime: hhmm }))
                    }
                    optional
                  />
                </div>
                <div className="space-y-1">
                  <FieldLabel htmlFor="exception-special-end">Hora fim</FieldLabel>
                  <TimeField
                    id="exception-special-end"
                    value={exceptionForm.specialEndTime}
                    onChange={(hhmm) => {
                      setExceptionForm((f) => ({ ...f, specialEndTime: hhmm }));
                      setExceptionFieldErrors((prev) => {
                        const { specialEndTime: _t, ...rest } = prev;
                        return rest;
                      });
                    }}
                    optional
                    invalid={Boolean(exceptionFieldErrors.specialEndTime)}
                    aria-describedby={
                      exceptionFieldErrors.specialEndTime
                        ? "exception-special-end-err"
                        : undefined
                    }
                  />
                  <FieldError id="exception-special-end-err">
                    {exceptionFieldErrors.specialEndTime}
                  </FieldError>
                </div>
              </div>
            ) : null}

            <FieldLabel htmlFor="exception-title" required>
              Título / Motivo
            </FieldLabel>
            <Input
              id="exception-title"
              value={exceptionForm.title}
              onChange={(e) => setExceptionForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Ex.: Feriado — 25 de Abril"
              required
              aria-invalid={exceptionFieldErrors.title ? true : undefined}
              aria-describedby={exceptionFieldErrors.title ? "exception-title-err" : undefined}
            />
            <FieldError id="exception-title-err">{exceptionFieldErrors.title}</FieldError>

            <FieldLabel htmlFor="exception-note">Nota</FieldLabel>
            <Textarea
              id="exception-note"
              value={exceptionForm.note}
              onChange={(e) => setExceptionForm((f) => ({ ...f, note: e.target.value }))}
              rows={3}
              placeholder="Opcional: mensagem extra no site"
            />

            <label className="flex min-h-11 items-center gap-2 text-sm sm:pointer-fine:min-h-0">
              <input
                type="checkbox"
                checked={exceptionForm.published}
                onChange={(e) =>
                  setExceptionForm((f) => ({ ...f, published: e.target.checked }))
                }
              />
              Publicado no site
            </label>

            <ModalActions>
              <Button type="button" variant="outline" onClick={() => void closeExceptionModal()}>
                Cancelar
              </Button>
              <Button
                type="submit"
                form="schedule-exception-form"
                disabled={exceptionButton.disabled}
              >
                {exceptionButton.label}
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      ) : null}

      <div className="max-w-3xl">
        <SiteLimitsCard
          testId="schedule-notice-limits"
          title={SITE_LIMITS_COPY.scheduleTitle}
          fields={[
            {
              key: "scheduleNoticeDaysAhead",
              label: SITE_LIMITS_COPY.scheduleNoticeDays,
              help: SITE_LIMITS_COPY.scheduleNoticeDaysHelp,
            },
          ]}
        />
      </div>

      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
