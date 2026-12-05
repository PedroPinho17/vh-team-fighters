"use client";

import { useCallback, useMemo } from "react";
import {
  buildErrorToast,
  buildSuccessToast,
  type AdminToastLink,
  type AdminToastModel,
} from "@/lib/admin-feedback";
import { toastError, toastSuccess } from "@/lib/admin-dialog";

export type UseAdminToastResult = {
  /** Kept for API compatibility; always null — toasts render via SweetAlert2. */
  toast: AdminToastModel | null;
  showSuccess: (message?: string, options?: { link?: AdminToastLink | false }) => void;
  showError: (reason?: string | null) => void;
  dismiss: () => void;
};

/**
 * Public API unchanged for useAdminSave and admin pages.
 * Visual layer is SweetAlert2 toasts (top-right).
 */
export function useAdminToast(): UseAdminToastResult {
  const dismiss = useCallback(() => {
    void import("sweetalert2").then(({ default: Swal }) => {
      Swal.close();
    });
  }, []);

  const showSuccess = useCallback<UseAdminToastResult["showSuccess"]>((message, options) => {
    const model = buildSuccessToast(message, options);
    void toastSuccess(model.message, { link: model.link ?? false });
  }, []);

  const showError = useCallback<UseAdminToastResult["showError"]>((reason) => {
    const model = buildErrorToast(reason);
    void toastError(model.message);
  }, []);

  return useMemo(
    () => ({ toast: null, showSuccess, showError, dismiss }),
    [showSuccess, showError, dismiss],
  );
}

type AdminToastProps = {
  toast: AdminToastModel | null;
  onDismiss: () => void;
};

/** No-op: toasts are rendered by SweetAlert2 at top-end. */
export function AdminToast(_props: AdminToastProps) {
  void _props;
  return null;
}
