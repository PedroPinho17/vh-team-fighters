"use client";

import * as React from "react";
import { FieldError } from "@/components/ui/field";
import { FORM_FIELDS_COPY } from "@/lib/i18n/form-fields";
import { localize } from "@/lib/i18n/pack";
import type { PublicLocale } from "@/lib/locale";
import { cn } from "@/lib/utils";

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export type TimeFieldMessages = {
  placeholder: string;
  invalid: string;
  required: string;
  openList: string;
  listLabel: string;
};

export type TimeFieldProps = Omit<
  React.ComponentProps<"input">,
  "type" | "value" | "onChange" | "inputMode"
> & {
  value: string;
  onChange: (hhmm: string) => void;
  /** When true, empty is allowed; otherwise submit/required empty uses `required` message. */
  optional?: boolean;
  invalid?: boolean;
  /** Active site language; admin should pass `"pt"` (default). */
  locale?: PublicLocale;
  messages?: Partial<TimeFieldMessages>;
};

/** Mask digits into HH:mm while typing. */
export function maskTimeInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

/**
 * Auto-complete common partial inputs on blur:
 * "11" → 11:00, "930" → 09:30, "9h" → 09:00, "18h30" → 18:30.
 */
export function autocompleteTimeInput(raw: string): string {
  let text = raw.trim().toLowerCase().replace(/\s+/g, "");
  if (!text) return "";
  text = text.replace(/h/g, ":").replace(/\./g, ":");
  if (TIME_RE.test(text)) return text;

  const digits = text.replace(/\D/g, "").slice(0, 4);
  if (!digits) return text;

  if (digits.length <= 2) {
    const h = Number(digits);
    if (h >= 0 && h <= 23) return `${String(h).padStart(2, "0")}:00`;
  }
  if (digits.length === 3) {
    const h = Number(digits.slice(0, 1));
    const m = Number(digits.slice(1));
    if (h <= 9 && m <= 59) return `0${h}:${String(m).padStart(2, "0")}`;
    const h2 = Number(digits.slice(0, 2));
    const m2 = Number(digits.slice(2));
    if (h2 <= 23 && m2 <= 9) return `${String(h2).padStart(2, "0")}:0${m2}`;
  }
  if (digits.length === 4) {
    const h = Number(digits.slice(0, 2));
    const m = Number(digits.slice(2));
    if (h <= 23 && m <= 59) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
  return text;
}

export function parseTimeValue(
  text: string,
  optional = true,
  messages?: Pick<TimeFieldMessages, "invalid" | "required">,
): { ok: true; value: string } | { ok: false; error: string } {
  const invalid = messages?.invalid ?? "Hora inválida";
  const required = messages?.required ?? "Indique a hora";
  const trimmed = text.trim();
  if (!trimmed) {
    if (optional) return { ok: true, value: "" };
    return { ok: false, error: required };
  }
  const completed = autocompleteTimeInput(trimmed);
  if (!TIME_RE.test(completed)) return { ok: false, error: invalid };
  return { ok: true, value: completed };
}

/** 15-minute steps for the listbox (00:00 … 23:45). */
export function timeStepOptions(stepMinutes = 15): string[] {
  const out: string[] = [];
  for (let m = 0; m < 24 * 60; m += stepMinutes) {
    const h = Math.floor(m / 60);
    const min = m % 60;
    out.push(`${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`);
  }
  return out;
}

const STEPS = timeStepOptions(15);

/**
 * 24h HH:mm field: typing + listbox (15 min), autocomplete on blur, errors only after blur/submit.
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
      locale = "pt",
      messages: messagesProp,
      disabled,
      "aria-describedby": ariaDescribedBy,
      ...props
    },
    ref,
  ) => {
    const copy = localize(FORM_FIELDS_COPY.timeField, locale);
    const messages: TimeFieldMessages = {
      placeholder: messagesProp?.placeholder ?? copy.placeholder,
      invalid: messagesProp?.invalid ?? copy.invalid,
      required: messagesProp?.required ?? copy.required,
      openList: messagesProp?.openList ?? copy.openList,
      listLabel: messagesProp?.listLabel ?? copy.listLabel,
    };

    const autoId = React.useId();
    const inputId = id ?? autoId;
    const errorId = `${inputId}-err`;
    const listId = `${inputId}-list`;
    const [text, setText] = React.useState(value);
    const [error, setError] = React.useState("");
    const [touched, setTouched] = React.useState(false);
    const [open, setOpen] = React.useState(false);
    const [activeIndex, setActiveIndex] = React.useState(-1);
    const rootRef = React.useRef<HTMLDivElement>(null);
    const inputRef = React.useRef<HTMLInputElement>(null);

    React.useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);

    React.useEffect(() => {
      setText(value);
      if (!touched) setError("");
    }, [value, touched]);

    React.useEffect(() => {
      function onDoc(e: MouseEvent) {
        if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
      }
      document.addEventListener("mousedown", onDoc);
      return () => document.removeEventListener("mousedown", onDoc);
    }, []);

    function commit(raw: string, fromBlur: boolean) {
      const completed = autocompleteTimeInput(raw);
      const parsed = parseTimeValue(completed, optional, messages);
      if (!parsed.ok) {
        // Empty required: wait for submit (parent) unless we already have garbage text.
        if (!completed.trim() && !optional) {
          setText("");
          setError("");
          if (value) onChange("");
          return;
        }
        if (fromBlur) setError(parsed.error);
        return;
      }
      setError("");
      setText(parsed.value);
      if (parsed.value !== value) onChange(parsed.value);
    }

    function pick(hhmm: string) {
      setText(hhmm);
      setError("");
      setOpen(false);
      if (hhmm !== value) onChange(hhmm);
      inputRef.current?.focus();
    }

    const showError = Boolean(error) || invalid;
    const describedBy =
      [ariaDescribedBy, error ? errorId : null].filter(Boolean).join(" ") || undefined;

    const filteredSteps = React.useMemo(() => {
      const digits = text.replace(/\D/g, "");
      if (!digits) return STEPS;
      return STEPS.filter((s) => s.replace(":", "").startsWith(digits) || s.startsWith(text));
    }, [text]);

    return (
      <div ref={rootRef} className={cn("relative", className)}>
        <div className="flex gap-1">
          <input
            {...props}
            ref={inputRef}
            id={inputId}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder={messages.placeholder}
            value={text}
            disabled={disabled}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-invalid={showError ? true : undefined}
            aria-describedby={describedBy}
            className={cn(
              "flex h-11 w-full rounded-md border border-line-strong bg-field px-3 py-2 text-sm text-cream placeholder:text-muted/80 transition-colors hover:border-cream/25 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-not-allowed disabled:opacity-60",
            )}
            onChange={(e) => {
              setText(maskTimeInput(e.target.value));
              if (error) setError("");
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={(e) => {
              setTouched(true);
              // Delay so listbox click can fire first.
              window.setTimeout(() => {
                if (!rootRef.current?.contains(document.activeElement)) {
                  commit(text, true);
                  setOpen(false);
                }
              }, 0);
              onBlur?.(e);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setOpen(true);
                setActiveIndex((i) => Math.min(i + 1, filteredSteps.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                if (open && activeIndex >= 0 && filteredSteps[activeIndex]) {
                  pick(filteredSteps[activeIndex]);
                } else {
                  commit(text, true);
                  setOpen(false);
                }
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
          />
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            className="inline-flex h-11 shrink-0 items-center border border-line-strong bg-field px-2 text-xs text-muted hover:text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:opacity-60"
            aria-label={messages.openList}
            onClick={() => {
              setOpen((o) => !o);
              inputRef.current?.focus();
            }}
          >
            ▾
          </button>
        </div>
        {open && !disabled ? (
          <ul
            id={listId}
            role="listbox"
            aria-label={messages.listLabel}
            className="absolute z-20 mt-1 max-h-48 w-full overflow-auto border border-line bg-panel py-1 text-sm shadow-lg"
          >
            {filteredSteps.map((step, index) => (
              <li key={step} role="option" aria-selected={step === value || index === activeIndex}>
                <button
                  type="button"
                  className={cn(
                    "flex w-full px-3 py-1.5 text-left text-cream hover:bg-accent/20",
                    (step === value || index === activeIndex) && "bg-accent/15",
                  )}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(step)}
                >
                  {step}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <FieldError id={errorId}>{error || null}</FieldError>
      </div>
    );
  },
);
TimeField.displayName = "TimeField";
