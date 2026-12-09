"use client";

import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDialogFocus } from "@/hooks/use-dialog-focus";

export type AdminModalSize = "sm" | "md" | "lg" | "xl";

type AdminModalProps = {
  title: string;
  /** Short line under the title, announced as the dialog description (aria-describedby). */
  description?: ReactNode;
  error?: string;
  onClose: () => void;
  children: ReactNode;
  /**
   * Width from sm up: sm ~420px (short notices), md ~560px (confirmations, 1–2 fields),
   * lg ~720px (forms), xl ~920px (multi-step flows such as «Enviar notificação»).
   */
  size?: AdminModalSize;
  /**
   * Content between the header and the scrollable body (e.g. step chips). Stays visible
   * while the body scrolls (`shrink-0`).
   */
  chrome?: ReactNode;
};

/** Max width per size (from the sm breakpoint; phones are always full screen). */
export const MODAL_SIZE_CLASS: Record<AdminModalSize, string> = {
  sm: "sm:max-w-[420px]",
  md: "sm:max-w-[560px]",
  lg: "sm:max-w-[720px]",
  xl: "sm:max-w-[920px]",
};

type ModalActionsProps = { children: ReactNode; className?: string };

function isModalActions(node: ReactNode): node is ReactElement<ModalActionsProps> {
  return isValidElement(node) && node.type === ModalActions;
}

/** Separa ModalActions do corpo com scroll para as fixar na barra de ações. */
export function splitModalChildren(children: ReactNode): {
  body: ReactNode[];
  actions: ReactElement<ModalActionsProps> | null;
} {
  const body: ReactNode[] = [];
  let actions: ReactElement<ModalActionsProps> | null = null;
  Children.forEach(children, (child) => {
    if (isModalActions(child) && !actions) {
      actions = child;
      return;
    }
    body.push(child);
  });
  return { body, actions };
}

/**
 * Diálogo admin: só monta enquanto aberto. Escape fecha; Tab fica dentro; o foco
 * inicial vai para o primeiro campo (não «Fechar»); ao fechar o foco volta ao botão de abertura.
 *
 * Telemóvel (< 640px): folha em ecrã inteiro com safe-area; cabeçalho fixo, corpo com scroll,
 * ModalActions fora da zona de scroll. A partir de sm: caixa centrada com máx. 90dvh.
 */
export function AdminModal({
  title,
  description,
  error,
  onClose,
  children,
  size = "md",
  chrome,
}: AdminModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const onCloseRef = useDialogFocus(dialogRef, onClose);
  const [bodyScrollable, setBodyScrollable] = useState(false);

  const { body, actions } = splitModalChildren(children);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const update = () => setBodyScrollable(el.scrollHeight > el.clientHeight + 1);
    update();
    el.addEventListener("scroll", update, { passive: true });
    if (typeof ResizeObserver === "undefined") {
      return () => el.removeEventListener("scroll", update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, [body, chrome, error, actions]);

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/60 sm:items-center sm:p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Fechar diálogo"
        className="absolute inset-0 cursor-default"
        onClick={() => onCloseRef.current()}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        data-size={size}
        className={cn(
          "relative z-10 flex h-dvh w-full min-w-0 flex-col bg-panel text-cream shadow-xl",
          "sm:h-auto sm:max-h-[min(90dvh,900px)] sm:rounded-md sm:border sm:border-line",
          MODAL_SIZE_CLASS[size],
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line pb-2 pl-safe pr-safe-tight pt-safe sm:border-b-0 sm:px-5 sm:pb-0 sm:pt-4">
          <div className="min-w-0 pt-1">
            <h2 id={titleId} className="break-words font-display text-2xl leading-tight sm:text-3xl">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="mt-1 break-words text-sm text-muted">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Fechar"
            title="Fechar"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-white/5 hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            onClick={() => onCloseRef.current()}
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        {chrome ? (
          <div data-modal-chrome className="shrink-0 px-safe pt-3 sm:px-5">
            {chrome}
          </div>
        ) : null}

        <div
          ref={bodyRef}
          data-modal-body
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-safe pb-4 pt-4 [overflow-wrap:anywhere] sm:px-5"
        >
          {error ? (
            <p
              role="alert"
              className="mb-3 rounded-md border border-red-400/40 bg-red-500/10 p-2 text-sm text-red-300"
            >
              {error}
            </p>
          ) : null}
          {body}
        </div>

        {actions
          ? (
              <div
                data-modal-actions-bar
                data-scrollable={bodyScrollable ? "true" : undefined}
                className={cn(
                  "shrink-0 border-t border-line bg-panel pl-safe pr-safe pb-safe-tight pt-3 sm:px-5 sm:pb-4",
                  bodyScrollable && "shadow-[0_-6px_12px_-8px_rgba(0,0,0,0.45)]",
                )}
              >
                {actions}
              </div>
            )
          : null}
      </div>
    </div>
  );
}

/**
 * Botões de ação do diálogo. Filho directo de AdminModal: sobem para a barra fixa
 * fora do scroll. Dentro de um formulário: ficam sticky no fundo do corpo para o
 * envio continuar associado ao formulário.
 */
export function ModalActions({ children, className }: ModalActionsProps) {
  return (
    <div
      data-modal-actions
      className={cn(
        "sticky bottom-0 z-10 mt-4 flex flex-wrap-reverse gap-2 border-t border-line bg-panel pt-3",
        "sm:justify-end",
        "[&>*]:min-w-fit [&>*]:flex-1 sm:[&>*]:flex-none",
        // Na barra fixa o contentor já traz borda e padding.
        "[data-modal-actions-bar_&]:static [data-modal-actions-bar_&]:mt-0 [data-modal-actions-bar_&]:border-0 [data-modal-actions-bar_&]:bg-transparent [data-modal-actions-bar_&]:pt-0",
        className,
      )}
    >
      {children}
    </div>
  );
}
