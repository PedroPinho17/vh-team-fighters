"use client";

import { useDirtyState } from "@/hooks/use-unsaved-changes";
import { clearAdminFormDraft, useAdminFormDraft } from "@/hooks/use-admin-form-draft";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { buildDeleteConfirm } from "@/lib/admin-delete";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { FormEvent, useMemo, useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import { lisbonTodayYmd } from "@/lib/schedule-week";
import { isEndAfterStart } from "@/lib/schedule-form";
import type { Slot, ScheduleExceptionRow } from "./types";
import { emptyExceptionForm, splitExceptions } from "./utils";
import type { SaveRun, RunLoad } from "./use-schedule";

/** Holidays and special hours: form modal, save and delete. */
export function useScheduleExceptions({
  runLoad,
  exceptions,
  saving,
  run,
  load,
}: {
  runLoad: RunLoad;
  exceptions: ScheduleExceptionRow[];
  saving: boolean;
  run: SaveRun;
  load: () => Promise<{ slots: Slot[]; exceptions: ScheduleExceptionRow[] }>;
}) {
  const [exceptionModalOpen, setExceptionModalOpen] = useState(false);
  const [editingExceptionId, setEditingExceptionId] = useState<string | null>(null);
  const [exceptionForm, setExceptionForm] = useState(() => emptyExceptionForm());
  const [exceptionFieldErrors, setExceptionFieldErrors] = useState<Record<string, string>>({});
  const [pastOpen, setPastOpen] = useState(false);
  const { dirty: exceptionDirty, markClean: markExceptionClean } = useDirtyState(exceptionForm);
  useAdminFormDraft({
    screen: "schedule-exception",
    draftId: exceptionModalOpen ? (editingExceptionId ?? "new") : null,
    value: exceptionForm,
    dirty: exceptionDirty,
    onRestore: (draft) => setExceptionForm(draft),
  });

  const exceptionButton = saveButtonState({
    saving,
    dirty: exceptionDirty,
    idleLabel: editingExceptionId ? "Guardar alterações" : "Criar exceção",
  });

  const todayYmd = lisbonTodayYmd();
  const { upcomingExceptions, pastExceptions } = useMemo(
    () => splitExceptions(exceptions, todayYmd),
    [exceptions, todayYmd],
  );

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

  return {
    exceptionModalOpen,
    setExceptionModalOpen,
    editingExceptionId,
    setEditingExceptionId,
    exceptionForm,
    setExceptionForm,
    exceptionFieldErrors,
    setExceptionFieldErrors,
    pastOpen,
    setPastOpen,
    exceptionDirty,
    markExceptionClean,
    exceptionButton,
    todayYmd,
    upcomingExceptions,
    pastExceptions,
    openNewException,
    startEditException,
    closeExceptionModal,
    onSubmitException,
    removeException,
  };
}
