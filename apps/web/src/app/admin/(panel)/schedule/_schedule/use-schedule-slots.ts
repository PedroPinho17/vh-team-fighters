"use client";

import { useDirtyState } from "@/hooks/use-unsaved-changes";
import { clearAdminFormDraft, useAdminFormDraft } from "@/hooks/use-admin-form-draft";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { buildDeleteConfirm } from "@/lib/admin-delete";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { FormEvent, useMemo, useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { nextListOrder } from "@/lib/next-list-order";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import type { WeekDayCode } from "@/lib/schedule-week";
import { addMinutesHhmm, isEndAfterStart } from "@/lib/schedule-form";
import type { Slot, ScheduleExceptionRow } from "./types";
import { emptySlotForm, modalityIdsOf, scheduleOverlapWarnings } from "./utils";
import type { SaveRun, RunLoad } from "./use-schedule";

/** Weekly slots: form modal, overlap hint, save and delete. */
export function useScheduleSlots({
  runLoad,
  slots,
  saving,
  run,
  load,
}: {
  runLoad: RunLoad;
  slots: Slot[];
  saving: boolean;
  run: SaveRun;
  load: () => Promise<{ slots: Slot[]; exceptions: ScheduleExceptionRow[] }>;
}) {
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [slotForm, setSlotForm] = useState(() => emptySlotForm());
  const [slotFieldErrors, setSlotFieldErrors] = useState<Record<string, string>>({});
  const { dirty: slotDirty, markClean: markSlotClean } = useDirtyState(slotForm);
  useAdminFormDraft({
    screen: "schedule-slot",
    draftId: slotModalOpen ? (editingSlotId ?? "new") : null,
    value: slotForm,
    dirty: slotDirty,
    onRestore: (draft) => setSlotForm(draft),
  });

  const slotButton = saveButtonState({
    saving,
    dirty: slotDirty,
    idleLabel: editingSlotId ? "Guardar alterações" : "Adicionar",
  });

  const overlapHint = useMemo(
    () => scheduleOverlapWarnings(slotForm, slots, editingSlotId),
    [slotForm, slots, editingSlotId],
  );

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

  return {
    slotModalOpen,
    setSlotModalOpen,
    editingSlotId,
    setEditingSlotId,
    slotForm,
    setSlotForm,
    slotFieldErrors,
    setSlotFieldErrors,
    slotDirty,
    markSlotClean,
    slotButton,
    overlapHint,
    openNewSlot,
    startEditSlot,
    duplicateSlot,
    closeSlotModal,
    setStart,
    setEnd,
    onSubmitSlot,
    removeSlot,
  };
}
