"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type PasswordInputProps = Omit<React.ComponentProps<"input">, "type"> & {
  /** Reset visibility to hidden (e.g. after a successful submit). */
  hideSignal?: number | string | boolean;
};

/**
 * Password field with show/hide control inside the input.
 * Preserves cursor position; Caps Lock warning via getModifierState.
 */
export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  (
    {
      className,
      hideSignal,
      onKeyDown,
      onKeyUp,
      onBlur,
      id,
      disabled,
      ...props
    },
    ref,
  ) => {
    const innerRef = React.useRef<HTMLInputElement | null>(null);
    const [visible, setVisible] = React.useState(false);
    const [capsLock, setCapsLock] = React.useState(false);

    React.useImperativeHandle(ref, () => innerRef.current as HTMLInputElement);

    React.useEffect(() => {
      setVisible(false);
    }, [hideSignal]);

    function setRefs(node: HTMLInputElement | null) {
      innerRef.current = node;
    }

    function toggleVisible() {
      const el = innerRef.current;
      const start = el?.selectionStart ?? null;
      const end = el?.selectionEnd ?? null;
      setVisible((v) => !v);
      // Restore caret after React updates type.
      requestAnimationFrame(() => {
        const input = innerRef.current;
        if (!input || start == null || end == null) return;
        try {
          input.setSelectionRange(start, end);
        } catch {
          /* type=password may reject selection in some browsers */
        }
        input.focus();
      });
    }

    function updateCaps(e: React.KeyboardEvent<HTMLInputElement>) {
      try {
        setCapsLock(e.getModifierState("CapsLock"));
      } catch {
        setCapsLock(false);
      }
    }

    const describedBy = [
      props["aria-describedby"],
      capsLock ? `${id ?? "password"}-caps` : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;

    return (
      <div className="space-y-1">
        <div className="relative">
          <Input
            {...props}
            id={id}
            ref={setRefs}
            type={visible ? "text" : "password"}
            disabled={disabled}
            aria-describedby={describedBy}
            className={cn("pr-12", className)}
            onKeyDown={(e) => {
              updateCaps(e);
              onKeyDown?.(e);
            }}
            onKeyUp={(e) => {
              updateCaps(e);
              onKeyUp?.(e);
            }}
            onBlur={(e) => {
              setCapsLock(false);
              onBlur?.(e);
            }}
          />
          <button
            type="button"
            tabIndex={0}
            disabled={disabled}
            aria-label={visible ? "Esconder palavra-passe" : "Mostrar palavra-passe"}
            aria-pressed={visible}
            className="absolute inset-y-0 right-0 inline-flex h-11 w-11 items-center justify-center rounded-r-lg text-muted hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink disabled:opacity-50"
            onClick={toggleVisible}
          >
            {visible ? (
              <EyeOff className="h-4 w-4" aria-hidden />
            ) : (
              <Eye className="h-4 w-4" aria-hidden />
            )}
          </button>
        </div>
        {capsLock ? (
          <p id={`${id ?? "password"}-caps`} className="text-xs text-amber-200" role="status">
            Caps Lock está ativo
          </p>
        ) : null}
      </div>
    );
  },
);
PasswordInput.displayName = "PasswordInput";
