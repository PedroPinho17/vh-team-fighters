"use client";

import Link from "next/link";
import { MediaImage } from "@/components/ui/media-image";
import { useMemo, useState } from "react";
import { BrandCover } from "@/components/brand-cover";
import { GalleryGrid, type GalleryLabels } from "@/components/gallery-grid";
import { getFormat } from "@/lib/format";
import type { PublicLocale } from "@/lib/locale";
import { mediaUrl } from "@/lib/utils";
import { galleryAlbumName, type PublicGalleryItem } from "@/lib/gallery";
import { groupAlbums } from "@/lib/gallery-album-view";

export { groupAlbums };

type Item = PublicGalleryItem;

type AlbumCopy = {
  photoCount: string;
  photoCountOne: string;
  albumsLabel: string;
  allAlbums: string;
  openAlbum: string;
};

type Props = {
  items: Item[];
  labels: GalleryLabels;
  albumCopy: AlbumCopy;
  clubName?: string | null;
  /** Locale for date formatting — never pass a formatDate function (RSC boundary). */
  locale: PublicLocale;
};

export function GalleryAlbums({ items, labels, albumCopy, clubName, locale }: Props) {
  const { formatDate } = getFormat(locale);
  const albums = useMemo(() => groupAlbums(items, locale), [items, locale]);
  const uncategorized = useMemo(
    () => items.filter((i) => !i.album?.id || !galleryAlbumName(i)),
    [items],
  );
  const [filter, setFilter] = useState<string | null>(null);

  if (!items.length) {
    return <p className="mt-8 text-muted">{labels.empty}</p>;
  }

  // No albums: keep the classic grid.
  if (!albums.length) {
    return <GalleryGrid items={items} labels={labels} />;
  }

  const countLabel = (count: number) =>
    count === 1
      ? albumCopy.photoCountOne.replace("{count}", "1")
      : albumCopy.photoCount.replace("{count}", String(count));
  const visibleAlbums = filter ? albums.filter((a) => a.id === filter) : albums;

  return (
    <div className="mt-8">
      <div className="flex flex-wrap gap-2" role="group" aria-label={albumCopy.albumsLabel}>
        <button
          type="button"
          aria-pressed={filter === null}
          onClick={() => setFilter(null)}
          className={`inline-flex h-10 min-h-11 items-center rounded-full border px-4 text-xs uppercase tracking-widest ${
            filter === null ? "border-accent bg-accent text-white" : "border-line text-muted"
          }`}
        >
          {albumCopy.allAlbums}
        </button>
        {albums.map((album) => (
          <button
            key={album.id}
            type="button"
            data-album={album.slug}
            aria-pressed={filter === album.id}
            onClick={() => setFilter(album.id)}
            className={`inline-flex h-10 min-h-11 items-center rounded-full border px-4 text-xs uppercase tracking-widest ${
              filter === album.id ? "border-accent bg-accent text-white" : "border-line text-muted"
            }`}
          >
            {album.name}
          </button>
        ))}
      </div>

      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {visibleAlbums.map((album, index) => {
          const cover = mediaUrl(album.coverKey);
          return (
            <Link
              key={album.id}
              href={`/galeria/${encodeURIComponent(album.slug)}`}
              data-album={album.slug}
              className="block overflow-hidden rounded-xl border border-line bg-panel text-left transition hover:border-accent"
            >
              <div className="relative aspect-[4/3] bg-panel-2">
                {cover ? (
                  <MediaImage
                    src={cover}
                    alt=""
                    fill
                    // First cover is the LCP on phones: load it straight away.
                    priority={index === 0}
                    sizes="(min-width: 1024px) 368px, (min-width: 640px) 50vw, 100vw"
                    className="object-cover"
                  />
                ) : (
                  <BrandCover clubName={clubName} subtitle={album.name} />
                )}
                <span className="absolute bottom-3 left-3 rounded-sm bg-ink/90 px-2 py-1 text-[11px] font-semibold uppercase tracking-widest text-cream">
                  {countLabel(album.items.length)}
                </span>
              </div>
              <div className="p-4">
                <h2 className="font-display text-2xl tracking-wide text-cream">{album.name}</h2>
                {album.latestDate ? (
                  <p className="mt-1 text-sm text-muted">{formatDate(album.latestDate)}</p>
                ) : null}
                <span className="mt-3 inline-flex min-h-11 items-center text-sm text-accent-bright">
                  {albumCopy.openAlbum}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {uncategorized.length > 0 && filter === null ? (
        <div className="mt-12">
          <GalleryGrid items={uncategorized} labels={labels} />
        </div>
      ) : null}
    </div>
  );
}
