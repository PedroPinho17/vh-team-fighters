"use client";

import { useAdminSave } from "@/hooks/use-admin-save";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import type { Modality } from "@/lib/site-content";
import type { Slot, ScheduleExceptionRow, PanelTab } from "./types";
import { groupSlotsByDay } from "./utils";
import { useScheduleSlots } from "./use-schedule-slots";
import { useScheduleExceptions } from "./use-schedule-exceptions";

export type SaveRun = ReturnType<typeof useAdminSave>["run"];
export type RunLoad = ReturnType<typeof useListLoading>["runLoad"];

/** State and actions of Horários; the parts in this folder render it. */
export function useSchedule() {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const { loading, runLoad } = useListLoading();
  const [tab, setTab] = useState<PanelTab>("slots");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [exceptions, setExceptions] = useState<ScheduleExceptionRow[]>([]);
  const [modalities, setModalities] = useState<Modality[]>([]);
  const { toast, dismiss, saving, run } = useAdminSave();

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

  const slotsState = useScheduleSlots({ runLoad, slots, saving, run, load });
  const exceptionsState = useScheduleExceptions({ runLoad, exceptions, saving, run, load });
  useUnsavedChangesWarning(slotsState.slotDirty || exceptionsState.exceptionDirty, saving);

  useEffect(() => {
    if (userId) {
      runLoad(async () => {
        await load();
      }).catch(console.error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial list
  }, [userId, runLoad]);

  const grouped = groupSlotsByDay(slots);

  return {
    ...slotsState,
    ...exceptionsState,
    session,
    userId,
    loading,
    runLoad,
    tab,
    setTab,
    slots,
    setSlots,
    exceptions,
    setExceptions,
    modalities,
    setModalities,
    toast,
    dismiss,
    saving,
    run,
    load,
    grouped,
  };
}

export type ScheduleState = ReturnType<typeof useSchedule>;
