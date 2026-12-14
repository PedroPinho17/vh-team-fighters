"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import { ChevronLeft, ChevronRight, Download, Share2, X } from "lucide-react";
import type { PublicGalleryItem } from "@/lib/gallery";
import { photoUrl } from "@/lib/gallery-album-view";
import { mediaUrl } from "@/lib/utils";

export type ViewerItem = Pick<PublicGalleryItem, "id" | "imageKey" | "videoKey" | "alt" | "createdAt">;

export type ViewerLabels = {
  close: string;
  previous: string;
  next: string;
  /** «{current} / {total}» */
  position: string;
  share: string;
  download: string;
  /** Shown after the link was copied (no Web Share API). */
  linkCopied: string;
  thumbnails: string;
  photoAlt: string;
  video: string;
};

type Props = {
  items: readonly ViewerItem[];
  /** Open item, or null when closed. */
  index: number | null;
  onIndexChange: (index: number | null) => void;
  title: string;
  labels: ViewerLabels;
  formatDate: (iso: string) => string;
};

const ICON_BUTTON =
  "inline-flex h-11 w-11 items-center justify-center rounded-md border border-white/15 bg-white/5 text-cream transition hover:border-accent hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
const ARROW_BUTTON =
  "absolute top-1/2 z-10 inline-flex h-[52px] w-[52px] -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-panel/80 text-cream shadow-lg transition hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-35";
const SWIPE_MIN_PX = 50;

const FOCUSABLE = 'button:not([disabled]), a[href], video[controls], [tabindex]:not([tabindex="-1"])';

/** Full-screen viewer of an album: arrows, keyboard, swipe, share, download and thumbnails. */
export function GalleryViewer({ items, index, onIndexChange, title, labels, formatDate }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<Element | null>(null);
  const touchX = useRef<number | null>(null);
  const [notice, setNotice] = useState("");
  const open = index !== null && index >= 0 && index < items.length;
  const current = open ? items[index] : null;
  const total = items.length;

  const close = useCallback(() => onIndexChange(null), [onIndexChange]);
  const go = useCallback(
    (delta: number) => {
      if (index === null) return;
      const next = index + delta;
      if (next >= 0 && next < total) onIndexChange(next);
    },
    [index, total, onIndexChange],
  );

  // Open as a modal (the rest of the page becomes inert) and give the focus back on close.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;
    openerRef.current = document.activeElement;
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
    dialog.querySelector<HTMLElement>("[data-viewer-close]")?.focus();
    return () => {
      if (typeof dialog.close === "function" && dialog.open) dialog.close();
      else dialog.removeAttribute("open");
      const opener = openerRef.current;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [open]);

  // Load the next photo ahead, so moving on shows it straight away.
  useEffect(() => {
    if (index === null) return;
    const next = items[index + 1];
    const src = next && !next.videoKey ? mediaUrl(next.imageKey) : null;
    if (src && typeof Image !== "undefined") new Image().src = src;
  }, [index, items]);

  useEffect(() => setNotice(""), [index]);

  function onKeyDown(e: KeyboardEvent<HTMLDialogElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === "Tab") {
      const nodes = [...(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
    // On the player the arrows seek (native controls): they do not change item.
    if (e.target instanceof HTMLVideoElement) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      go(1);
    }
  }

  function onTouchStart(e: TouchEvent) {
    touchX.current = e.touches[0]?.clientX ?? null;
  }

  function onTouchEnd(e: TouchEvent) {
    const start = touchX.current;
    touchX.current = null;
    const end = e.changedTouches[0]?.clientX;
    if (start === null || end === undefined) return;
    const dx = end - start;
    if (Math.abs(dx) >= SWIPE_MIN_PX) go(dx < 0 ? 1 : -1);
  }

  async function onShare() {
    if (!current) return;
    const url = photoUrl(window.location.href, current.id);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNotice(labels.linkCopied);
    } catch {
      setNotice(url);
    }
  }

  const image = current ? mediaUrl(current.imageKey) : null;
  const video = current ? mediaUrl(current.videoKey) : null;
  const caption = current?.alt?.trim() ?? "";
  const position = labels.position.replace("{current}", String((index ?? 0) + 1)).replace("{total}", String(total));

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={onKeyDown}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-[rgba(6,7,9,0.97)] p-0 text-cream backdrop:bg-transparent open:flex open:flex-col"
      data-testid="gallery-viewer"
    >
      {current ? (
        <>
          <header className="flex items-start justify-between gap-4 px-4 pt-4 sm:px-8 sm:pt-4">
            <div className="min-w-0">
              <p className="truncate font-display text-2xl tracking-wide">{title}</p>
              <p className="text-sm text-muted" aria-live="polite">
                {position}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button type="button" className={ICON_BUTTON} onClick={() => void onShare()} aria-label={labels.share}>
                <Share2 className="h-5 w-5" aria-hidden />
              </button>
              <a
                href={video ?? image ?? "#"}
                download
                target="_blank"
                rel="noopener noreferrer"
                className={ICON_BUTTON}
                aria-label={labels.download}
              >
                <Download className="h-5 w-5" aria-hidden />
              </a>
              <button
                type="button"
                className={ICON_BUTTON}
                onClick={close}
                aria-label={labels.close}
                data-viewer-close
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
          </header>

          <div
            className="relative flex min-h-0 flex-1 items-center justify-center px-4 py-4 sm:px-24"
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            {total > 1 ? (
              <button
                type="button"
                className={`${ARROW_BUTTON} left-3 sm:left-6`}
                onClick={() => go(-1)}
                disabled={index === 0}
                aria-label={labels.previous}
              >
                <ChevronLeft className="h-6 w-6" aria-hidden />
              </button>
            ) : null}
            {video ? (
              <video
                key={current.id}
                src={video}
                poster={image ?? undefined}
                controls
                autoPlay
                playsInline
                preload="metadata"
                aria-label={caption || labels.video}
                className="max-h-full max-w-full rounded-lg bg-black object-contain"
                data-testid="gallery-viewer-video"
              />
            ) : image ? (
              // Raw media URL (no resize): the viewer shows the photo at full size.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={current.id}
                src={image}
                alt={caption || labels.photoAlt}
                className="max-h-full max-w-full rounded-lg object-contain"
                data-testid="gallery-viewer-image"
              />
            ) : null}
            {total > 1 ? (
              <button
                type="button"
                className={`${ARROW_BUTTON} right-3 sm:right-6`}
                onClick={() => go(1)}
                disabled={index === total - 1}
                aria-label={labels.next}
              >
                <ChevronRight className="h-6 w-6" aria-hidden />
              </button>
            ) : null}
          </div>

          <footer className="flex flex-col gap-3 px-4 pb-4 sm:flex-row sm:items-end sm:justify-between sm:px-8 sm:pb-6">
            <div className="min-w-0">
              {caption ? <p className="font-semibold text-cream">{caption}</p> : null}
              {current.createdAt ? <p className="text-sm text-muted">{formatDate(current.createdAt)}</p> : null}
              {notice ? (
                <p className="mt-1 break-all text-sm text-cream/80" role="status">
                  {notice}
                </p>
              ) : null}
            </div>
            {total > 1 ? (
              <div className="flex max-w-full gap-2 overflow-x-auto pb-1" role="group" aria-label={labels.thumbnails}>
                {items.map((item, i) => {
                  const thumb = mediaUrl(item.imageKey);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onIndexChange(i)}
                      aria-label={labels.position.replace("{current}", String(i + 1)).replace("{total}", String(total))}
                      aria-current={i === index ? "true" : undefined}
                      className={`h-12 w-[70px] shrink-0 overflow-hidden rounded-md border-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        i === index ? "border-accent" : "border-transparent opacity-70 hover:opacity-100"
                      }`}
                    >
                      {thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </footer>
        </>
      ) : null}
    </dialog>
  );
}
