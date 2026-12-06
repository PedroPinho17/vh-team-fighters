import * as React from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Asterisk for required fields (visible + announced). */
export function RequiredMark() {
  return (
    <span className="text-accent-bright" aria-hidden="true">
      {" "}
      *
    </span>
  );
}

type FieldLabelProps = React.ComponentProps<typeof Label> & {
  required?: boolean;
};

export function FieldLabel({ children, required, className, ...props }: FieldLabelProps) {
  return (
    <Label className={cn(className)} {...props}>
      {children}
      {required ? <RequiredMark /> : null}
      {required ? <span className="sr-only"> (obrigatório)</span> : null}
    </Label>
  );
}

type FieldErrorProps = {
  id: string;
  children?: React.ReactNode;
  className?: string;
};

export function FieldError({ id, children, className }: FieldErrorProps) {
  if (!children) return null;
  return (
    <p id={id} className={cn("text-sm text-red-300", className)} role="alert">
      {children}
    </p>
  );
}

type FieldHintProps = {
  id: string;
  children?: React.ReactNode;
  className?: string;
};

export function FieldHint({ id, children, className }: FieldHintProps) {
  if (!children) return null;
  return (
    <p id={id} className={cn("text-xs text-muted", className)}>
      {children}
    </p>
  );
}
