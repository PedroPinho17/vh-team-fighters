"use client";

import { MediaImage } from "@/components/ui/media-image";
import { useCallback, useEffect, useState } from "react";
import { Play, X } from "lucide-react";
import { mediaUrl } from "@/lib/utils";
import { galleryAlbumName, type PublicGalleryItem } from "@/lib/gallery";

type Item = Pick<PublicGalleryItem, "id" | "imageKey" | "alt" | "album" | "videoKey">;

export type GalleryLabels = {
  empty: string;
  photoAlt: string;
  enlarged: string;
  close: string;
  previous: string;
  next: string;
  position: string;
  /** Badge / accessible name of a video tile, and of the player. */
  video: string;
  playVideo: string;
};

function formatPosition(template: string, current: number, total: number): string {
  return template.replace("{current}", String(current)).replace("{total}", String(total));
}

export function GalleryGrid({ items, labels }: { items: Item[]; labels: GalleryLabels }) {
  const [active, setActive] = useState<number | null>(null);

  const close = useCallback(() => setActive(null), []);
  const prev = useCallback(() => {
    setActive((i) => (i == null ? i : (i + items.length - 1) % items.length));
  }, [items.length]);
  const next = useCallback(() => {
    setActive((i) => (i == null ? i : (i + 1) % items.length));
  }, [items.length]);

  useEffect(() => {
    if (active == null) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
      // On the player the arrows seek (native controls): do not change item.
      if (e.target instanceof HTMLVideoElement) return;
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, close, prev, next]);

  if (!items.length) {
    return (
      <p className="mt-8 text-muted">{labels.empty}</p>
    );
  }

  const current = active != null ? items[active] : null;
  const currentSrc = current ? mediaUrl(current.imageKey) : null;
  const currentVideo = current ? mediaUrl(current.videoKey) : null;
  const currentIndex = active ?? 0;

  return (
    <>
      <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, index) => {
          const src = mediaUrl(item.imageKey);
          if (!src) return null;
          const caption = item.alt?.trim();
          const album = galleryAlbumName(item);
          const isVideo = Boolean(item.videoKey && mediaUrl(item.videoKey));
          return (
            <button
              key={item.id}
              type="button"
              className="group relative block w-full overflow-hidden border border-line text-left transition hover:border-accent"
              onClick={() => setActive(index)}
              aria-label={isVideo ? `${labels.playVideo}: ${caption || labels.video}` : undefined}
              data-gallery-kind={isVideo ? "video" : "photo"}
            >
              {/* Every tile is 4:3 (a portrait phone video would otherwise tower over the photos);
                  the lightbox shows the whole photo or video. */}
              <MediaImage
                src={src}
                alt={item.alt ?? labels.photoAlt}
                width={800}
                height={600}
                sizes="(min-width: 1024px) 368px, (min-width: 640px) 50vw, 100vw"
                className="aspect-[4/3] h-auto w-full object-cover"
              />
              {isVideo ? (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 flex items-center justify-center"
                >
                  <span className="inline-flex h-16 w-16 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white shadow-lg backdrop-blur-sm transition group-hover:scale-105 group-hover:bg-accent">
                    <Play className="ml-1 h-7 w-7" fill="currentColor" />
                  </span>
                </span>
              ) : null}
              {(caption || album) && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-3 pb-2 pt-10">
                  {caption ? (
                    <p className="line-clamp-2 text-sm text-cream/95">{caption}</p>
                  ) : null}
                  {album ? (
                    <p className="mt-0.5 text-[11px] uppercase tracking-widest text-cream/70">
                      {album}
                    </p>
                  ) : null}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {current && currentSrc && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-ink/92 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={current.alt ?? labels.enlarged}
          onClick={close}
        >
          <button
            type="button"
            className="absolute right-4 top-4 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/45 text-cream shadow-lg backdrop-blur-sm transition hover:bg-black/60"
            onClick={(e) => {
              e.stopPropagation();
              close();
            }}
            aria-label={labels.close}
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
          {items.length > 1 && (
            <>
              <button
                type="button"
                className="absolute left-3 top-1/2 z-10 inline-flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/45 text-2xl text-cream shadow-lg backdrop-blur-sm transition hover:bg-black/60 md:left-6"
                onClick={(e) => {
                  e.stopPropagation();
                  prev();
                }}
                aria-label={labels.previous}
              >
                ‹
              </button>
              <button
                type="button"
                className="absolute right-3 top-1/2 z-10 inline-flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/45 text-2xl text-cream shadow-lg backdrop-blur-sm transition hover:bg-black/60 md:right-6"
                onClick={(e) => {
                  e.stopPropagation();
                  next();
                }}
                aria-label={labels.next}
              >
                ›
              </button>
            </>
          )}
          <div
            className="flex max-h-[85vh] w-full max-w-5xl flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            {currentVideo ? (
              <video
                key={current.id}
                src={currentVideo}
                poster={currentSrc}
                controls
                autoPlay
                playsInline
                preload="metadata"
                aria-label={current.alt?.trim() || labels.video}
                className="max-h-[min(72vh,800px)] w-full bg-black object-contain"
                data-testid="gallery-video-player"
              />
            ) : (
              <MediaImage
                src={currentSrc}
                alt={current.alt ?? labels.photoAlt}
                width={1600}
                height={1200}
                sizes="(min-width: 1024px) 1024px, 100vw"
                loading="eager"
                className="h-auto max-h-[min(72vh,800px)] w-full object-contain"
              />
            )}
            <div className="mt-4 flex w-full max-w-3xl flex-col items-center gap-2 px-2 text-center">
              {current.alt?.trim() ? (
                <p className="text-sm leading-relaxed text-cream/85">{current.alt.trim()}</p>
              ) : null}
              {items.length > 1 ? (
                <p className="text-xs uppercase tracking-widest text-muted">
                  {formatPosition(labels.position, currentIndex + 1, items.length)}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </>
  );
}