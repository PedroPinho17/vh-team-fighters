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

export const ADMIN_DELETE_SUCCESS_MESSAGE = "Apagado e retirado do site.";

/**
 * Saved in the database, but the immediate site refresh failed (session expired, network).
 * The Data Cache safety revalidate (PUBLIC_SAFETY_REVALIDATE_SECONDS = 5 min) still
 * publishes it, so never claim "publicadas" here.
 */
export const ADMIN_SAVE_DELAYED_MESSAGE =
  "Guardado. O site pode demorar até 5 minutos a atualizar.";

export const ADMIN_DELETE_DELAYED_MESSAGE =
  "Apagado. O site pode demorar até 5 minutos a atualizar.";

export const ADMIN_SAVE_ERROR_MESSAGE =
  "Não foi possível guardar. Tenta novamente.";

export const ADMIN_VIEW_SITE_LINK: AdminToastLink = {
  label: "Ver site",
  href: "/",
};

export const ADMIN_TOAST_SUCCESS_MS = 4000;

/** Asked before an in-page action (edit another item, switch page) would drop edits. */
export const ADMIN_DISCARD_CONFIRM = "Tens alterações por guardar. Continuar e perdê-las?";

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

/** Success copy after a save / delete, depending on whether the site refresh went through. */
export function publishedMessage(
  kind: "save" | "delete",
  published: boolean,
  custom?: string,
): string {
  if (!published) return kind === "delete" ? ADMIN_DELETE_DELAYED_MESSAGE : ADMIN_SAVE_DELAYED_MESSAGE;
  return custom ?? (kind === "delete" ? ADMIN_DELETE_SUCCESS_MESSAGE : ADMIN_SAVE_SUCCESS_MESSAGE);
}

/** Stable text snapshot of form state, for dirty checks against a saved baseline. */
export function formSnapshot(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => (v === undefined ? null : v));
}

/** Snapshot of an uncontrolled <form>: its named fields (files skipped) in DOM order. */
export function serializeFormData(entries: Iterable<[string, FormDataEntryValue]>): string {
  const rows: Array<[string, string]> = [];
  for (const [name, value] of entries) {
    if (typeof value === "string") rows.push([name, value]);
  }
  return JSON.stringify(rows);
}
