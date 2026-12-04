"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  buildErrorToast,
  buildSuccessToast,
  type AdminToastLink,
  type AdminToastModel,
} from "@/lib/admin-feedback";

export type UseAdminToastResult = {
  toast: AdminToastModel | null;
  showSuccess: (message?: string, options?: { link?: AdminToastLink | false }) => void;
  showError: (reason?: string | null) => void;
  dismiss: () => void;
};

export function useAdminToast(): UseAdminToastResult {
  const [toast, setToast] = useState<AdminToastModel | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearTimer();
    setToast(null);
  }, [clearTimer]);

  const show = useCallback(
    (next: AdminToastModel) => {
      clearTimer();
      setToast(next);
      // Only success toasts auto-dismiss; errors stay until closed.
      if (next.dismissMs != null) {
        timerRef.current = setTimeout(() => {
          setToast((current) => (current?.id === next.id ? null : current));
          timerRef.current = null;
        }, next.dismissMs);
      }
    },
    [clearTimer],
  );

  const showSuccess = useCallback<UseAdminToastResult["showSuccess"]>(
    (message, options) => show(buildSuccessToast(message, options)),
    [show],
  );
  const showError = useCallback<UseAdminToastResult["showError"]>(
    (reason) => show(buildErrorToast(reason)),
    [show],
  );

  useEffect(() => clearTimer, [clearTimer]);

  return useMemo(
    () => ({ toast, showSuccess, showError, dismiss }),
    [toast, showSuccess, showError, dismiss],
  );
}

type AdminToastProps = {
  toast: AdminToastModel | null;
  onDismiss: () => void;
};

/**
 * The polite live region is always mounted (screen readers ignore regions inserted
 * together with their text); the toast renders inside it. Errors use role="alert",
 * which is announced assertively on its own.
 */
export function AdminToast({ toast, onDismiss }: AdminToastProps) {
  const isError = toast?.tone === "error";

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex justify-end p-4 sm:p-6"
    >
      {toast ? (
        <div
          key={toast.id}
          role={isError ? "alert" : "status"}
          className={cn(
            "pointer-events-auto flex w-full max-w-sm items-start gap-3 border bg-panel px-4 py-3 shadow-lg shadow-black/40",
            isError ? "border-red-400/40 text-red-100" : "border-line-strong text-cream",
          )}
        >
          <div className="min-w-0 flex-1 space-y-1.5 text-sm">
            <p className="leading-snug">{toast.message}</p>
            {toast.link ? (
              <a
                href={toast.link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex text-xs font-semibold uppercase tracking-widest text-accent-bright hover:text-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {toast.link.label}
              </a>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-white/5 hover:text-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            aria-label="Fechar notificação"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ) : null}
    </div>
  );
}
