"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import type { SiteLimitKey } from "@vh/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { AdminToast } from "@/components/admin/admin-toast";
import { adminFetch } from "@/lib/admin-api";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { BACKOFFICE_COPY } from "@/lib/i18n/backoffice";
import { localize } from "@/lib/i18n/pack";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { useSiteLimits, type SiteLimits } from "@/hooks/use-site-limits";

/** Backoffice copy (pt-PT) for the site limits fields, from UI_COPY. */
export const SITE_LIMITS_COPY = localize(BACKOFFICE_COPY.siteLimits, "pt");

/** Limits each area edits from its own page (associationBarDaysBefore lives in Definições). */
export type EditableSiteLimit = Exclude<SiteLimitKey, "associationBarDaysBefore">;

/** Same ranges as the API DTO and the database CHECKs. */
export const SITE_LIMIT_RANGES: Record<SiteLimitKey, readonly [min: number, max: number]> = {
  associationBarDaysBefore: [0, 60],
  scheduleNoticeDaysAhead: [1, 60],
  homeNewsCount: [1, 12],
  homeEventsCount: [1, 12],
  homeFeaturedMax: [1, 12],
  footerSponsorsMax: [0, 24],
};

/** pt-PT error for a value outside its range, or null when it is a valid whole number. */
export function siteLimitError(key: SiteLimitKey, raw: string): string | null {
  const [min, max] = SITE_LIMIT_RANGES[key];
  const trimmed = raw.trim();
  const value = Number(trimmed);
  if (trimmed !== "" && /^-?\d+$/.test(trimmed) && value >= min && value <= max) return null;
  return SITE_LIMITS_COPY.rangeError.replace("{min}", String(min)).replace("{max}", String(max));
}

type Field = { key: EditableSiteLimit; label: string; help: string };

type Props = {
  title: string;
  fields: Field[];
  /** Called with the stored limits after load and after each save. */
  onChange?: (limits: SiteLimits) => void;
  testId?: string;
};

/** Small form for one area's display limits (PUT /api/admin/site-limits). */
export function SiteLimitsCard({ title, fields, onChange, testId }: Props) {
  const copy = SITE_LIMITS_COPY;
  const { limits, loaded, replace } = useSiteLimits();
  const { toast, dismiss, saving, run } = useAdminSave();
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const formRef = useRef<HTMLFormElement>(null);
  /** Typed text, or the stored value when the field was not touched. */
  const valueOf = (key: EditableSiteLimit) => values[key] ?? String(limits[key]);

  useEffect(() => {
    if (loaded) onChange?.(limits);
    // onChange is a callback prop; only stored values should trigger it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, limits]);

  const dirty = fields.some((f) => valueOf(f.key) !== String(limits[f.key]));
  useUnsavedChangesWarning(dirty, saving);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving || !dirty) return;
    const nextErrors: Record<string, string | null> = {};
    for (const f of fields) nextErrors[f.key] = siteLimitError(f.key, valueOf(f.key));
    setErrors(nextErrors);
    const firstInvalid = fields.find((f) => nextErrors[f.key]);
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLInputElement>(`#site-limit-${firstInvalid.key}`)?.focus();
      return;
    }
    const payload = Object.fromEntries(fields.map((f) => [f.key, Number(valueOf(f.key))]));
    await run(
      async () => {
        const saved = await adminFetch<SiteLimits>("/api/admin/site-limits", {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        replace(saved);
        setValues({});
      },
      { tags: ADMIN_AREA_TAGS.settings },
    );
  }

  return (
    <>
      <form
        ref={formRef}
        onSubmit={onSubmit}
        noValidate
        className="space-y-3 border border-line bg-panel p-5 text-cream"
        data-testid={testId}
      >
        <h2 className="font-semibold">{title}</h2>
        {!loaded ? <p className="text-sm text-muted">{copy.loading}</p> : null}
        {loaded
          ? fields.map((f) => {
              const [min, max] = SITE_LIMIT_RANGES[f.key];
              const id = `site-limit-${f.key}`;
              const error = errors[f.key];
              return (
                <div key={f.key} className="space-y-2">
                  <FieldLabel htmlFor={id} required>
                    {f.label}
                  </FieldLabel>
                  <Input
                    id={id}
                    name={f.key}
                    type="number"
                    inputMode="numeric"
                    min={min}
                    max={max}
                    step={1}
                    required
                    value={valueOf(f.key)}
                    onChange={(e) => {
                      const value = e.target.value;
                      setValues((prev) => ({ ...prev, [f.key]: value }));
                      if (error) setErrors((prev) => ({ ...prev, [f.key]: siteLimitError(f.key, value) }));
                    }}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}
                    className="max-w-32"
                  />
                  <p id={`${id}-hint`} className="text-xs text-muted">
                    {f.help}
                  </p>
                  <FieldError id={`${id}-error`}>{error}</FieldError>
                </div>
              );
            })
          : null}
        {loaded ? (
          <Button type="submit" variant="secondary" disabled={saving || !dirty} aria-busy={saving}>
            {saving ? copy.saving : copy.save}
          </Button>
        ) : null}
      </form>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </>
  );
}
