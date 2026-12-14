"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Expand, Play, Share2 } from "lucide-react";
import { MediaImage } from "@/components/ui/media-image";
import { buttonVariants } from "@/components/ui/button";
import { SEE_MORE_CLASS } from "@/components/see-more-link";
import { BrandCover } from "@/components/brand-cover";
import { GalleryViewer, type ViewerLabels } from "@/components/gallery-viewer";
import {
  albumCountParts,
  albumStats,
  formatDuration,
  mosaicTileClass,
  photoUrl,
  type CountCopy,
} from "@/lib/gallery-album-view";
import type { PublicGalleryItem } from "@/lib/gallery";
import { getFormat } from "@/lib/format";
import type { PublicLocale } from "@/lib/locale";
import { mediaUrl } from "@/lib/utils";

export type AlbumViewCopy = CountCopy &
  ViewerLabels & {
    allAlbums: string;
    shareAlbum: string;
    fullscreen: string;
    otherAlbums: string;
    photoNumber: string;
    videoNumber: string;
    playVideo: string;
  };

/** Another album, for the «Outros álbuns» cards. */
export type OtherAlbum = {
  id: string;
  slug: string;
  name: string;
  coverKey: string;
  latestDate: string | null;
  photos: number;
  videos: number;
};

type Props = {
  album: { name: string; items: PublicGalleryItem[] };
  /** Category already translated; empty = no pill. */
  categoryLabel?: string | null;
  otherAlbums: OtherAlbum[];
  copy: AlbumViewCopy;
  clubName?: string | null;
  /** Locale for date formatting — never pass a formatDate function (RSC boundary). */
  locale: PublicLocale;
};

/** Index of `?foto=<id>` among the items, or null. */
function photoIndexFromUrl(items: readonly PublicGalleryItem[]): number | null {
  if (typeof window === "undefined") return null;
  const id = new URLSearchParams(window.location.search).get("foto");
  if (!id) return null;
  const index = items.findIndex((i) => i.id === id);
  return index >= 0 ? index : null;
}

/** Duration of a gallery video, read from its metadata only (no download of the video). */
function VideoDuration({ src }: { src: string }) {
  const [duration, setDuration] = useState("");
  return (
    <>
      <video
        src={src}
        preload="metadata"
        muted
        aria-hidden
        tabIndex={-1}
        className="hidden"
        onLoadedMetadata={(e) => setDuration(formatDuration(e.currentTarget.duration))}
      />
      {duration ? (
        <span
          className="absolute bottom-2.5 right-2.5 rounded-sm bg-ink/85 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-cream"
          data-testid="video-duration"
        >
          {duration}
        </span>
      ) : null}
    </>
  );
}

function PlayBadge() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute left-1/2 top-1/2 inline-flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-ink/75 text-cream ring-1 ring-white/20"
    >
      <Play className="ml-1 h-7 w-7 fill-current" />
    </span>
  );
}

export function GalleryAlbumView({ album, categoryLabel, otherAlbums, copy, clubName, locale }: Props) {
  const { formatDate } = getFormat(locale);
  const items = album.items;
  const stats = useMemo(() => albumStats(items), [items]);
  const [index, setIndex] = useState<number | null>(null);
  const [notice, setNotice] = useState("");

  // A shared photo link (?foto=<id>) opens the viewer on that photo.
  useEffect(() => {
    const fromUrl = photoIndexFromUrl(items);
    if (fromUrl !== null) setIndex(fromUrl);
  }, [items]);

  const changeIndex = useCallback(
    (next: number | null) => {
      setIndex(next);
      const id = next === null ? null : (items[next]?.id ?? null);
      window.history.replaceState(window.history.state, "", photoUrl(window.location.href, id));
    },
    [items],
  );

  async function shareAlbum() {
    const url = photoUrl(window.location.href, null);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: album.name, url });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNotice(copy.linkCopied);
    } catch {
      setNotice(url);
    }
  }

  const meta = [
    stats.latestDate ? formatDate(stats.latestDate) : "",
    ...albumCountParts(stats, copy),
  ].filter(Boolean);

  const itemLabel = (item: PublicGalleryItem, i: number) =>
    item.alt?.trim() ||
    (item.videoKey ? copy.videoNumber : copy.photoNumber).replace("{n}", String(i + 1));

  return (
    <div className="mt-8">
      <Link href="/galeria" className={SEE_MORE_CLASS} data-testid="album-back">
        <ArrowLeft className="h-4 w-4 shrink-0 text-accent-bright" aria-hidden />
        {copy.allAlbums}
      </Link>

      <header className="mt-6 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          {categoryLabel ? (
            <span
              className="inline-flex rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold uppercase tracking-widest text-accent-bright"
              data-testid="album-category"
            >
              {categoryLabel}
            </span>
          ) : null}
          <h1 className="mt-3 break-words font-display text-5xl leading-none tracking-wide text-cream md:text-[72px]">
            {album.name}
          </h1>
          {meta.length ? (
            <p className="mt-3 text-sm text-muted" data-testid="album-meta">
              {meta.join(" · ")}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button type="button" className={buttonVariants({ variant: "outline" })} onClick={() => void shareAlbum()}>
            <Share2 className="h-4 w-4" aria-hidden />
            {copy.shareAlbum}
          </button>
          <button type="button" className={buttonVariants()} onClick={() => changeIndex(0)}>
            <Expand className="h-4 w-4" aria-hidden />
            {copy.fullscreen}
          </button>
        </div>
      </header>
      {notice ? (
        <p className="mt-3 break-all text-sm text-cream/80" role="status">
          {notice}
        </p>
      ) : null}

      {items.length === 1 ? (
        <SingleItem item={items[0]} label={itemLabel(items[0], 0)} onOpen={() => changeIndex(0)} />
      ) : (
        <div
          className="mt-8 grid auto-rows-[160px] grid-cols-2 gap-3 md:auto-rows-[220px] md:grid-cols-4"
          data-testid="album-mosaic"
        >
          {items.map((item, i) => {
            const src = mediaUrl(item.imageKey);
            const video = mediaUrl(item.videoKey);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => changeIndex(i)}
                aria-label={itemLabel(item, i)}
                className={`group relative overflow-hidden rounded-[10px] bg-panel-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${mosaicTileClass(i, items.length)}`}
              >
                {src ? (
                  <MediaImage
                    src={src}
                    alt=""
                    fill
                    priority={i === 0}
                    sizes={i === 0 ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 768px) 25vw, 50vw"}
                    className="object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                ) : null}
                {video ? (
                  <>
                    <PlayBadge />
                    <VideoDuration src={video} />
                  </>
                ) : null}
              </button>
            );
          })}
        </div>
      )}

      {otherAlbums.length ? (
        <section className="mt-16" aria-labelledby="other-albums-title">
          <h2 id="other-albums-title" className="font-display text-3xl tracking-wide text-cream">
            {copy.otherAlbums}
          </h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {otherAlbums.map((other) => {
              const cover = mediaUrl(other.coverKey);
              const parts = albumCountParts(other, copy);
              return (
                <li key={other.id}>
                  <Link
                    href={`/galeria/${encodeURIComponent(other.slug)}`}
                    className="flex items-center gap-3 rounded-xl border border-line bg-panel p-2.5 transition hover:border-accent"
                    data-album={other.slug}
                  >
                    <span className="relative h-16 w-20 shrink-0 overflow-hidden rounded-md bg-panel-2">
                      {cover ? (
                        <MediaImage src={cover} alt="" fill sizes="80px" className="object-cover" />
                      ) : (
                        <BrandCover clubName={clubName} subtitle={other.name} />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-cream">{other.name}</span>
                      <span className="block text-xs text-muted">
                        {[other.latestDate ? formatDate(other.latestDate) : "", ...parts]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <GalleryViewer
        items={items}
        index={index}
        onIndexChange={changeIndex}
        title={album.name}
        labels={copy}
        formatDate={formatDate}
      />
    </div>
  );
}

/** An album with one item: shown at full width, no mosaic (and no repeated cover). */
function SingleItem({ item, label, onOpen }: { item: PublicGalleryItem; label: string; onOpen: () => void }) {
  const src = mediaUrl(item.imageKey);
  const video = mediaUrl(item.videoKey);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={label}
      className="relative mt-8 block w-full overflow-hidden rounded-[10px] bg-panel-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      data-testid="album-single"
    >
      {src ? (
        // Natural proportions up to 70vh: next/image with fill would crop or need a fixed box.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="mx-auto max-h-[70vh] w-full object-contain" />
      ) : null}
      {video ? (
        <>
          <PlayBadge />
          <VideoDuration src={video} />
        </>
      ) : null}
    </button>
  );
}
