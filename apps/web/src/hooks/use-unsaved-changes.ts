"use client";

import { useEffect } from "react";
import { shouldWarnBeforeLeave } from "@/lib/admin-feedback";

/** Browser leave / refresh warning while the admin form has unsaved edits. */
export function useUnsavedChangesWarning(dirty: boolean, saving = false) {
  useEffect(() => {
    if (!shouldWarnBeforeLeave(dirty, saving)) return;
    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty, saving]);
}
