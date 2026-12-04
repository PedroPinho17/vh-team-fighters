/** Pure helpers for admin save UX (toast copy + dirty / save button state). */

export type AdminToastTone = "success" | "error" | "info";

export type AdminToastLink = {
  label: string;
  href: string;
};

export type AdminToastModel = {
  id: number;
  message: string;
  tone: AdminToastTone;
  /** Auto-dismiss after this many ms; null = persistent (errors). */
  dismissMs: number | null;
  link?: AdminToastLink;
};

export const ADMIN_SAVE_SUCCESS_MESSAGE =
  "Alterações guardadas e publicadas no site.";

export const ADMIN_SAVE_ERROR_MESSAGE =
  "Não foi possível guardar. Tenta novamente.";

export const ADMIN_VIEW_SITE_LINK: AdminToastLink = {
  label: "Ver site",
  href: "/",
};

export const ADMIN_TOAST_SUCCESS_MS = 4000;

let toastSeq = 0;

export function nextToastId(): number {
  toastSeq += 1;
  return toastSeq;
}

/** Reset sequence in tests. */
export function resetToastIdSequence() {
  toastSeq = 0;
}

export function buildSuccessToast(
  message = ADMIN_SAVE_SUCCESS_MESSAGE,
  options?: { link?: AdminToastLink | false; dismissMs?: number },
): AdminToastModel {
  const link =
    options?.link === false ? undefined : (options?.link ?? ADMIN_VIEW_SITE_LINK);
  return {
    id: nextToastId(),
    message,
    tone: "success",
    dismissMs: options?.dismissMs ?? ADMIN_TOAST_SUCCESS_MS,
    link,
  };
}

export function buildErrorToast(
  reason?: string | null,
  fallback = ADMIN_SAVE_ERROR_MESSAGE,
): AdminToastModel {
  const trimmed = reason?.trim();
  return {
    id: nextToastId(),
    message: trimmed && trimmed.length > 0 ? trimmed : fallback,
    tone: "error",
    dismissMs: null,
  };
}

export type SaveButtonState = {
  disabled: boolean;
  label: string;
};

/** Guardar button: disabled while saving or when the form is clean. */
export function saveButtonState(opts: {
  saving: boolean;
  dirty: boolean;
  idleLabel?: string;
  savingLabel?: string;
}): SaveButtonState {
  const idleLabel = opts.idleLabel ?? "Guardar";
  const savingLabel = opts.savingLabel ?? "A guardar…";
  if (opts.saving) {
    return { disabled: true, label: savingLabel };
  }
  return { disabled: !opts.dirty, label: idleLabel };
}

export function shouldWarnBeforeLeave(dirty: boolean, saving: boolean): boolean {
  return dirty && !saving;
}
