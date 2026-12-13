"use client";

import { useCallback, useState } from "react";
import { ApiError } from "@/lib/admin-api";
import { focusFirstInvalidField } from "@/lib/form-ux";

/** Field name → pt-PT message shown under that field. */
export type FieldErrors = Record<string, string>;

/** Which field an API message belongs to: the first rule whose pattern matches wins. */
export type ApiFieldRule = readonly [field: string, pattern: RegExp];

/** `aria-invalid` + `aria-describedby` for one field (error id first, then any hints). */
export function fieldA11y(
  errors: FieldErrors,
  name: string,
  errorId: string,
  ...hintIds: Array<string | null | undefined | false>
): { "aria-invalid": true | undefined; "aria-describedby": string | undefined } {
  const ids = [errors[name] ? errorId : null, ...hintIds].filter(Boolean) as string[];
  return {
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": ids.length ? ids.join(" ") : undefined,
  };
}

/** Messages of a Nest error body (`message: string | string[]`), else the error's own text. */
export function apiErrorMessages(err: unknown): string[] {
  if (err instanceof ApiError) {
    const body = err.body as { message?: unknown } | null;
    const raw = body && typeof body === "object" ? body.message : undefined;
    if (Array.isArray(raw)) {
      const list = raw.filter((m): m is string => typeof m === "string" && m.trim() !== "");
      if (list.length) return list;
    }
    if (typeof raw === "string" && raw.trim()) return [raw];
  }
  if (err instanceof Error && err.message.trim()) return [err.message];
  return [];
}

/**
 * Split API messages into field errors (by `rules`) and a form-level message for the rest.
 * Messages are shown as the API wrote them (pt-PT).
 */
export function routeApiErrors(
  err: unknown,
  rules: readonly ApiFieldRule[],
  fallback: string,
): { fields: FieldErrors; form: string } {
  const fields: FieldErrors = {};
  const rest: string[] = [];
  for (const message of apiErrorMessages(err)) {
    const rule = rules.find(([, pattern]) => pattern.test(message));
    if (rule && !fields[rule[0]]) fields[rule[0]] = message;
    else rest.push(message);
  }
  if (!rest.length) return { fields, form: Object.keys(fields).length ? "" : fallback };
  // Unmatched messages: the text adminFetch already prepared for people (apiErrorMessage).
  const prepared = err instanceof Error && err.message.trim() ? err.message : rest.join(" ");
  return { fields, form: Object.keys(fields).length ? rest.join(" ") : prepared };
}

/**
 * Per-field errors for an admin form (docs/ux-checklist.md §2): `FieldError` under the field,
 * `aria-invalid` + `aria-describedby` on it, focus on the first invalid one.
 * Error ids are `${prefix}-${field}-err`.
 */
export function useFieldErrors(prefix: string) {
  const [errors, setErrors] = useState<FieldErrors>({});

  const errorId = useCallback((name: string) => `${prefix}-${name}-err`, [prefix]);

  const field = useCallback(
    (name: string, ...hintIds: Array<string | null | undefined | false>) =>
      fieldA11y(errors, name, `${prefix}-${name}-err`, ...hintIds),
    [errors, prefix],
  );

  /** Drop one field's error (call from its onChange). */
  const clear = useCallback((name: string) => {
    setErrors((prev) => {
      if (!(name in prev)) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }, []);

  const reset = useCallback(() => setErrors({}), []);

  /** Show `next` and focus the first invalid field inside `root`; true when there were errors. */
  const show = useCallback((next: FieldErrors, root?: ParentNode | null) => {
    setErrors(next);
    const has = Object.keys(next).length > 0;
    if (has && root) requestAnimationFrame(() => focusFirstInvalidField(root));
    return has;
  }, []);

  return { errors, errorId, field, clear, reset, show };
}
