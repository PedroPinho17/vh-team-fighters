"use client";

import * as React from "react";
import { formatCentsAsEuros } from "@vh/shared";
import { Input } from "@/components/ui/input";
import { eurosInputToCents } from "@/lib/billing";
import { cn } from "@/lib/utils";

export type EuroInputProps = Omit<React.ComponentProps<"input">, "type" | "value" | "onChange"> & {
  value: string;
  onChange: (euros: string) => void;
  /** When true, blur formats to pt-PT "35,00". */
  formatOnBlur?: boolean;
};

/**
 * Money field that accepts "35,00" and "35.00". Shows EUR hint; formats on blur.
 */
export const EuroInput = React.forwardRef<HTMLInputElement, EuroInputProps>(
  ({ className, value, onChange, formatOnBlur = true, onBlur, inputMode = "decimal", ...props }, ref) => {
    return (
      <div className="relative">
        <Input
          {...props}
          ref={ref}
          type="text"
          inputMode={inputMode}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={(e) => {
            if (formatOnBlur) {
              const cents = eurosInputToCents(e.target.value);
              if (cents != null) onChange(formatCentsAsEuros(cents));
            }
            onBlur?.(e);
          }}
          className={cn("pr-10", className)}
        />
        <span
          className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted"
          aria-hidden
        >
          €
        </span>
      </div>
    );
  },
);
EuroInput.displayName = "EuroInput";
