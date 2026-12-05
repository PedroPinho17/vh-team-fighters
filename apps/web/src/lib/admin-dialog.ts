/**
 * SSR-safe SweetAlert2 helpers for the admin panel.
 * Only call from client components / event handlers (dynamic import).
 */
import { ADMIN_TOAST_SUCCESS_MS, ADMIN_VIEW_SITE_LINK, type AdminToastLink } from "@/lib/admin-feedback";

export type ConfirmOptions = {
  title?: string;
  text: string;
  confirmText?: string;
};

type SwalModule = typeof import("sweetalert2").default;

let swalReady: Promise<SwalModule> | null = null;
let stylesInjected = false;

async function loadSwal(): Promise<SwalModule> {
  if (!swalReady) {
    swalReady = (async () => {
      const [{ default: Swal }] = await Promise.all([
        import("sweetalert2"),
        stylesInjected
          ? Promise.resolve()
          : Promise.all([import("sweetalert2/dist/sweetalert2.min.css"), import("./admin-dialog.css")]).then(() => {
              stylesInjected = true;
            }),
      ]);
      return Swal;
    })();
  }
  return swalReady;
}

const POPUP_CLASS = {
  popup: "admin-swal-popup",
  container: "admin-swal-container",
  confirmButton: "admin-swal-confirm",
  cancelButton: "admin-swal-cancel",
  title: "admin-swal-title",
  htmlContainer: "admin-swal-html",
  actions: "admin-swal-actions",
};

async function openConfirm(
  options: ConfirmOptions,
  kind: "danger" | "generic",
): Promise<boolean> {
  const Swal = await loadSwal();
  const result = await Swal.fire({
    title: options.title,
    text: options.text,
    icon: undefined,
    showCancelButton: true,
    focusCancel: kind === "danger",
    reverseButtons: kind === "danger",
    confirmButtonText: options.confirmText ?? (kind === "danger" ? "Apagar" : "Continuar"),
    cancelButtonText: "Cancelar",
    allowEscapeKey: true,
    allowOutsideClick: false,
    buttonsStyling: true,
    heightAuto: false,
    customClass: {
      ...POPUP_CLASS,
      popup: kind === "danger" ? `${POPUP_CLASS.popup} admin-swal-danger` : POPUP_CLASS.popup,
    },
  });
  return result.isConfirmed;
}

/** Destructive confirm — Cancel is focused; Esc returns false. */
export async function confirmDanger(options: ConfirmOptions): Promise<boolean> {
  return openConfirm(options, "danger");
}

/** Generic confirm (discard, toggle, reset, etc.). Esc returns false. */
export async function confirm(options: ConfirmOptions): Promise<boolean> {
  return openConfirm(options, "generic");
}

export async function alertError(text: string): Promise<void> {
  const Swal = await loadSwal();
  await Swal.fire({
    text,
    icon: undefined,
    confirmButtonText: "OK",
    allowEscapeKey: true,
    heightAuto: false,
    customClass: POPUP_CLASS,
  });
}

function toastHtml(message: string, link?: AdminToastLink): string {
  const escaped = escapeHtml(message);
  if (!link) return escaped;
  return `${escaped}<br/><a class="admin-swal-toast-link" href="${escapeAttr(link.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.label)}</a>`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttr(value: string): string {
  return escapeHtml(value).replaceAll("'", "&#39;");
}

export async function toastSuccess(
  text: string,
  options?: { link?: AdminToastLink | false },
): Promise<void> {
  const Swal = await loadSwal();
  const link =
    options?.link === false ? undefined : (options?.link ?? ADMIN_VIEW_SITE_LINK);
  await Swal.fire({
    toast: true,
    position: "top-end",
    icon: undefined,
    html: toastHtml(text, link),
    showConfirmButton: false,
    showCloseButton: true,
    timer: ADMIN_TOAST_SUCCESS_MS,
    timerProgressBar: true,
    allowOutsideClick: true,
    heightAuto: false,
    customClass: {
      popup: "admin-swal-toast",
      container: "admin-swal-container",
      htmlContainer: "admin-swal-html",
      closeButton: "admin-swal-close",
      timerProgressBar: "admin-swal-timer",
    },
    didOpen: (el) => {
      el.onmouseenter = Swal.stopTimer;
      el.onmouseleave = Swal.resumeTimer;
    },
  });
}

/** Persistent until dismissed — matches buildErrorToast (dismissMs: null). */
export async function toastError(text: string): Promise<void> {
  const Swal = await loadSwal();
  await Swal.fire({
    toast: true,
    position: "top-end",
    icon: undefined,
    html: toastHtml(text),
    showConfirmButton: false,
    showCloseButton: true,
    timer: undefined,
    allowOutsideClick: true,
    heightAuto: false,
    customClass: {
      popup: "admin-swal-toast admin-swal-toast-error",
      container: "admin-swal-container",
      htmlContainer: "admin-swal-html",
      closeButton: "admin-swal-close",
    },
  });
}

/** Close only a visible admin toast — never an open confirm dialog. */
export async function dismissAdminToast(): Promise<void> {
  const Swal = await loadSwal();
  const popup = Swal.getPopup?.();
  if (popup?.classList.contains("admin-swal-toast")) {
    Swal.close();
  }
}
