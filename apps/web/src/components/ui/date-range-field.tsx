"use client";

import { FieldLabel } from "@/components/ui/field";
import { DateField } from "@/components/ui/date-field";
import { cn } from "@/lib/utils";

export type DateRangeFieldProps = {
  from: string | null;
  to: string | null;
  onFromChange: (iso: string | null) => void;
  onToChange: (iso: string | null) => void;
  fromId?: string;
  toId?: string;
  fromLabel?: string;
  toLabel?: string;
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
};

/**
 * Period filter: two DateFields labelled «De» / «Até» with ISO yyyy-mm-dd values.
 */
export function DateRangeField({
  from,
  to,
  onFromChange,
  onToChange,
  fromId = "date-from",
  toId = "date-to",
  fromLabel = "De",
  toLabel = "Até",
  clearable = true,
  disabled = false,
  className,
}: DateRangeFieldProps) {
  return (
    <div className={cn("grid gap-3 sm:grid-cols-2", className)}>
      <div className="space-y-1">
        <FieldLabel htmlFor={fromId}>{fromLabel}</FieldLabel>
        <DateField
          id={fromId}
          value={from}
          onChange={onFromChange}
          max={to}
          clearable={clearable}
          disabled={disabled}
        />
      </div>
      <div className="space-y-1">
        <FieldLabel htmlFor={toId}>{toLabel}</FieldLabel>
        <DateField
          id={toId}
          value={to}
          onChange={onToChange}
          min={from}
          clearable={clearable}
          disabled={disabled}
        />
      </div>
    </div>
  );
}
