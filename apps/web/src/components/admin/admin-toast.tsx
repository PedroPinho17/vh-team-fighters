"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  buildErrorToast,
  buildSuccessToast,
  type AdminToastLink,
  type AdminToastModel,
} from "@/lib/admin-feedback";

type UseAdminToastResult = {
  toast: AdminToastModel | null;
  showSuccess: (message?: string, options?: { link?: AdminToastLink | false }) => void;
  showError: (reason?: string | null) => void;
  dismiss: () => void;
};

export function useAdminToast(): UseAdminToastResult {
  const [toast, setToast] = useState<AdminToastModel | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const show = useCallback(
    (next: AdminToastModel) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setToast(next);
      if (next.dismissMs != null) {
        timerRef.current = setTimeout(() => {
          setToast((current) => (current?.id === next.id ? null : current));
          timerRef.current = null;
        }, next.dismissMs);
      }
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return {
    toast,
    showSuccess: (message, options) => show(buildSuccessToast(message, options)),
    showError: (reason) => show(buildErrorToast(reason)),
    dismiss,
  };
}

type AdminToastProps = {
  toast: AdminToastModel | null;
  onDismiss: () => void;
};

export function AdminToast({ toast, onDismiss }: AdminToastProps) {
  if (!toast) return null;

  const isError = toast.tone === "error";

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex justify-end p-4 sm:p-6"
      aria-live={isError ? "assertive" : "polite"}
    >
      <div
        role="status"
        className={cn(
          "pointer-events-auto flex w-full max-w-sm items-start gap-3 border px-4 py-3 shadow-lg shadow-black/40",
          isError
            ? "border-red-400/40 bg-panel text-red-100"
            : "border-line-strong bg-panel text-cream",
        )}
      >
        <div className="min-w-0 flex-1 space-y-1.5 text-sm">
          <p className="leading-snug">{toast.message}</p>
          {toast.link ? (
            <a
              href={toast.link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex text-xs font-semibold uppercase tracking-widest text-accent-bright hover:text-cream"
            >
              {toast.link.label}
            </a>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-white/5 hover:text-cream"
          aria-label="Fechar notificação"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
