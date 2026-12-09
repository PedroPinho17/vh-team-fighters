"use client";

import * as React from "react";
import { FieldError } from "@/components/ui/field";
import { cn } from "@/lib/utils";

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export type TimeFieldProps = Omit<
  React.ComponentProps<"input">,
  "type" | "value" | "onChange" | "inputMode"
> & {
  value: string;
  onChange: (hhmm: string) => void;
  /** When true, empty is allowed; otherwise incomplete blur shows an error. */
  optional?: boolean;
  invalid?: boolean;
};

/** Mask digits into HH:mm while typing. */
export function maskTimeInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

export function parseTimeValue(text: string, optional = true): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = text.trim();
  if (!trimmed) {
    if (optional) return { ok: true, value: "" };
    return { ok: false, error: "Hora inválida" };
  }
  if (!TIME_RE.test(trimmed)) return { ok: false, error: "Hora inválida" };
  return { ok: true, value: trimmed };
}

/**
 * 24h HH:mm text field for contact hours / schedule. Value stays `HH:mm`.
 */
export const TimeField = React.forwardRef<HTMLInputElement, TimeFieldProps>(
  (
    {
      className,
      value,
      onChange,
      optional = true,
      onBlur,
      id,
      invalid,
      "aria-describedby": ariaDescribedBy,
      ...props
    },
    ref,
  ) => {
    const autoId = React.useId();
    const inputId = id ?? autoId;
    const errorId = `${inputId}-err`;
    const [text, setText] = React.useState(value);
    const [error, setError] = React.useState("");

    React.useEffect(() => {
      setText(value);
      setError("");
    }, [value]);

    function commit(raw: string) {
      const parsed = parseTimeValue(raw, optional);
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      setError("");
      setText(parsed.value);
      if (parsed.value !== value) onChange(parsed.value);
    }

    const showError = Boolean(error) || invalid;
    const describedBy =
      [ariaDescribedBy, error ? errorId : null].filter(Boolean).join(" ") || undefined;

    return (
      <div className={cn(className)}>
        <input
          {...props}
          ref={ref}
          id={inputId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="HH:mm"
          value={text}
          aria-invalid={showError ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            "flex h-11 w-full rounded-md border border-line-strong bg-field px-3 py-2 text-sm text-cream placeholder:text-muted/80 transition-colors hover:border-cream/25 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-not-allowed disabled:opacity-60",
          )}
          onChange={(e) => {
            setText(maskTimeInput(e.target.value));
            if (error) setError("");
          }}
          onBlur={(e) => {
            commit(text);
            onBlur?.(e);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit(text);
            }
          }}
        />
        <FieldError id={errorId}>{error || null}</FieldError>
      </div>
    );
  },
);
TimeField.displayName = "TimeField";
