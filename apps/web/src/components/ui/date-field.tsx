"use client";

import * as React from "react";
import { DayPicker } from "react-day-picker";
import { pt, enGB, es, fr } from "date-fns/locale";
import type { Locale as DateFnsLocale } from "date-fns";
import { Calendar as CalendarIcon, X } from "lucide-react";
import { FieldError } from "@/components/ui/field";
import { FORM_FIELDS_COPY } from "@/lib/i18n/form-fields";
import { localize } from "@/lib/i18n/pack";
import type { PublicLocale } from "@/lib/locale";
import { cn } from "@/lib/utils";

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const DATE_FNS_LOCALE: Record<PublicLocale, DateFnsLocale> = {
  pt,
  en: enGB,
  es,
  fr,
};

export type DateFieldMessages = {
  placeholder: string;
  invalid: string;
  notFuture: string;
  openCalendar: string;
  clear: string;
  calendar: string;
};

export type DateFieldProps = {
  id?: string;
  value: string | null;
  onChange: (iso: string | null) => void;
  /** ISO yyyy-mm-dd inclusive lower bound. */
  min?: string | null;
  /** ISO yyyy-mm-dd inclusive upper bound. */
  max?: string | null;
  /**
   * Birth-date presets: years 1930…current, max=today, defaultMonth ~20 years ago.
   * Overrides min/max for those bounds when set.
   */
  birthDate?: boolean;
  clearable?: boolean;
  disabled?: boolean;
  required?: boolean;
  /** Defaults from i18n for `locale` (day/month/year mask stays). */
  placeholder?: string;
  /** Active site language; admin should pass `"pt"` (default). */
  locale?: PublicLocale;
  className?: string;
  invalid?: boolean;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  name?: string;
};

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function isoToDate(iso: string): Date | null {
  const m = ISO_RE.exec(iso);
  if (!m) return null;
  const y = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(y, month - 1, day);
  if (d.getFullYear() !== y || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return d;
}

function dateToIso(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** ISO → dd/mm/aaaa for the text field (mask order is always day/month/year). */
export function isoToDisplay(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = ISO_RE.exec(iso);
  if (!m) return "";
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** Digits-only → masked dd/mm/aaaa while typing. */
export function maskDateInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export type ParseDateResult =
  | { ok: true; iso: string | null }
  | { ok: false; error: string };

export type ParseDateMessages = Pick<DateFieldMessages, "invalid" | "notFuture">;

const DEFAULT_PARSE_MESSAGES: ParseDateMessages = {
  invalid: "Data inválida",
  notFuture: "A data não pode ser futura",
};

/** Parse a dd/mm/aaaa (or partial) display string into ISO. */
export function parseDisplayDate(
  text: string,
  opts: {
    min?: string | null;
    max?: string | null;
    birthDate?: boolean;
    messages?: ParseDateMessages;
  } = {},
): ParseDateResult {
  const messages = opts.messages ?? DEFAULT_PARSE_MESSAGES;
  const trimmed = text.trim();
  if (!trimmed) return { ok: true, iso: null };

  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (!m) return { ok: false, error: messages.invalid };

  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return { ok: false, error: messages.invalid };
  }

  const iso = dateToIso(d);
  const today = todayIso();
  const min = opts.birthDate ? "1930-01-01" : opts.min ?? null;
  const max = opts.birthDate ? today : opts.max ?? null;

  if (opts.birthDate && iso > today) {
    return { ok: false, error: messages.notFuture };
  }
  if (max && iso > max) {
    return { ok: false, error: max === today ? messages.notFuture : messages.invalid };
  }
  if (min && iso < min) {
    return { ok: false, error: messages.invalid };
  }
  return { ok: true, iso };
}

function bounds(birthDate?: boolean, min?: string | null, max?: string | null) {
  const today = todayIso();
  if (birthDate) {
    return { min: "1930-01-01", max: today };
  }
  return { min: min ?? null, max: max ?? null };
}

function defaultMonthFor(value: string | null, birthDate?: boolean): Date {
  if (value) {
    const d = isoToDate(value);
    if (d) return d;
  }
  if (birthDate) {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 20);
    return d;
  }
  return new Date();
}

/**
 * Date field: ISO yyyy-mm-dd API value, dd/mm/aaaa text input + calendar popover.
 * Labels follow `locale` (default pt for the backoffice).
 */
export function DateField({
  id,
  value,
  onChange,
  min: minProp,
  max: maxProp,
  birthDate = false,
  clearable = false,
  disabled = false,
  required = false,
  placeholder,
  locale = "pt",
  className,
  invalid = false,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  name,
}: DateFieldProps) {
  const autoId = React.useId();
  const inputId = id ?? autoId;
  const errorId = `${inputId}-err`;
  const popoverId = `${inputId}-cal`;
  const inputRef = React.useRef<HTMLInputElement>(null);
  const rootRef = React.useRef<HTMLDivElement>(null);

  const copy = localize(FORM_FIELDS_COPY.dateField, locale);
  const parseMessages: ParseDateMessages = {
    invalid: copy.invalid,
    notFuture: copy.notFuture,
  };

  const { min, max } = bounds(birthDate, minProp, maxProp);
  const [text, setText] = React.useState(() => isoToDisplay(value));
  const [error, setError] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [month, setMonth] = React.useState(() => defaultMonthFor(value, birthDate));

  React.useEffect(() => {
    setText(isoToDisplay(value));
    setError("");
    if (value) {
      const d = isoToDate(value);
      if (d) setMonth(d);
    }
  }, [value]);

  React.useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function commitText(raw: string) {
    const parsed = parseDisplayDate(raw, { min, max, birthDate, messages: parseMessages });
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError("");
    setText(parsed.iso ? isoToDisplay(parsed.iso) : "");
    if ((parsed.iso ?? null) !== (value ?? null)) onChange(parsed.iso);
  }

  function selectDay(day: Date | undefined) {
    if (!day) return;
    const iso = dateToIso(day);
    const parsed = parseDisplayDate(isoToDisplay(iso), { min, max, birthDate, messages: parseMessages });
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError("");
    setText(isoToDisplay(iso));
    onChange(iso);
    setOpen(false);
    inputRef.current?.focus();
  }

  function clear() {
    setText("");
    setError("");
    onChange(null);
    inputRef.current?.focus();
  }

  const selected = value ? isoToDate(value) ?? undefined : undefined;
  const startMonth = min ? isoToDate(min) ?? undefined : birthDate ? new Date(1930, 0, 1) : undefined;
  const endMonth = max ? isoToDate(max) ?? undefined : undefined;
  const showError = Boolean(error);
  const describedBy = [ariaDescribedBy, showError ? errorId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          id={inputId}
          name={name}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder ?? copy.placeholder}
          disabled={disabled}
          required={required}
          value={text}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-invalid={invalid || showError ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            "flex h-11 w-full rounded-md border border-line-strong bg-field px-3 py-2 pr-20 text-sm text-cream placeholder:text-muted/80 transition-colors hover:border-cream/25 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-not-allowed disabled:opacity-60",
          )}
          onChange={(e) => {
            setText(maskDateInput(e.target.value));
            if (error) setError("");
          }}
          onBlur={() => commitText(text)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitText(text);
            }
            if (e.key === "ArrowDown" && (e.altKey || e.metaKey)) {
              e.preventDefault();
              setOpen(true);
            }
          }}
        />
        <div className="absolute inset-y-0 right-1 flex items-center gap-0.5">
          {clearable && (value || text) && !disabled ? (
            <button
              type="button"
              tabIndex={-1}
              className="inline-flex h-11 w-11 items-center justify-center rounded text-muted transition hover:bg-white/5 hover:text-cream sm:pointer-fine:h-8 sm:pointer-fine:w-8"
              aria-label={copy.clear}
              onClick={clear}
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            className="inline-flex h-11 w-11 items-center justify-center rounded text-muted transition hover:bg-white/5 hover:text-cream disabled:opacity-50 sm:pointer-fine:h-8 sm:pointer-fine:w-8"
            aria-label={copy.openCalendar}
            aria-expanded={open}
            aria-controls={open ? popoverId : undefined}
            onClick={() => {
              setMonth(defaultMonthFor(value, birthDate));
              setOpen((v) => !v);
            }}
          >
            <CalendarIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {open ? (
        <div
          id={popoverId}
          role="dialog"
          aria-label={copy.calendar}
          className="absolute left-0 z-40 mt-1 rounded-md border border-line-strong bg-panel p-3 shadow-xl"
        >
          <DayPicker
            mode="single"
            locale={DATE_FNS_LOCALE[locale]}
            weekStartsOn={1}
            captionLayout="dropdown"
            month={month}
            onMonthChange={setMonth}
            selected={selected}
            onSelect={selectDay}
            startMonth={startMonth}
            endMonth={endMonth}
            disabled={[
              ...(min ? [{ before: isoToDate(min)! }] : []),
              ...(max ? [{ after: isoToDate(max)! }] : []),
            ]}
            className="rdp-vh"
          />
        </div>
      ) : null}

      <FieldError id={errorId}>{showError ? error : null}</FieldError>
    </div>
  );
}
