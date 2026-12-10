"use client";

import { useMemo, useState } from "react";
import { BrandCover } from "@/components/brand-cover";
import { GalleryGrid, type GalleryLabels } from "@/components/gallery-grid";
import { getFormat } from "@/lib/format";
import type { PublicLocale } from "@/lib/locale";
import { mediaUrl } from "@/lib/utils";

type Item = {
  id: string;
  imageKey: string;
  alt?: string | null;
  album?: string | null;
  createdAt?: string | null;
};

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

type Album = {
  name: string;
  items: Item[];
  coverKey: string;
  latestDate: string | null;
};

function groupAlbums(items: Item[]): Album[] {
  const map = new Map<string, Item[]>();
  for (const item of items) {
    const name = item.album?.trim() || "";
    if (!name) continue;
    const list = map.get(name) ?? [];
    list.push(item);
    map.set(name, list);
  }
  return [...map.entries()]
    .map(([name, albumItems]) => {
      const dated = albumItems
        .map((i) => i.createdAt?.trim() || "")
        .filter(Boolean)
        .sort()
        .reverse();
      return {
        name,
        items: albumItems,
        coverKey: albumItems[0]?.imageKey ?? "",
        latestDate: dated[0] || null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "pt"));
}

export function GalleryAlbums({ items, labels, albumCopy, clubName, locale }: Props) {
  const { formatDate } = getFormat(locale);
  const albums = useMemo(() => groupAlbums(items), [items]);
  const uncategorized = useMemo(
    () => items.filter((i) => !i.album?.trim()),
    [items],
  );
  const [activeAlbum, setActiveAlbum] = useState<string | null>(null);
  const [filter, setFilter] = useState<string | null>(null);

  if (!items.length) {
    return <p className="mt-8 text-muted">{labels.empty}</p>;
  }

  // No albums: keep the classic grid.
  if (!albums.length) {
    return <GalleryGrid items={items} labels={labels} />;
  }

  const visibleAlbums = filter ? albums.filter((a) => a.name === filter) : albums;
  const opened = activeAlbum ? albums.find((a) => a.name === activeAlbum) : null;

  if (opened) {
    return (
      <div className="mt-8">
        <button
          type="button"
          onClick={() => setActiveAlbum(null)}
          className="inline-flex min-h-11 items-center text-sm text-accent-bright hover:text-cream"
        >
          ← {albumCopy.albumsLabel}
        </button>
        <h2 className="mt-4 font-display text-4xl tracking-wide text-cream">{opened.name}</h2>
        <GalleryGrid items={opened.items} labels={labels} />
      </div>
    );
  }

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
            key={album.name}
            type="button"
            aria-pressed={filter === album.name}
            onClick={() => setFilter(album.name)}
            className={`inline-flex h-10 min-h-11 items-center rounded-full border px-4 text-xs uppercase tracking-widest ${
              filter === album.name ? "border-accent bg-accent text-white" : "border-line text-muted"
            }`}
          >
            {album.name}
          </button>
        ))}
      </div>

      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {visibleAlbums.map((album) => {
          const cover = mediaUrl(album.coverKey);
          const countLabel =
            album.items.length === 1
              ? albumCopy.photoCountOne.replace("{count}", "1")
              : albumCopy.photoCount.replace("{count}", String(album.items.length));
          return (
            <button
              key={album.name}
              type="button"
              onClick={() => setActiveAlbum(album.name)}
              className="overflow-hidden rounded-xl border border-line bg-panel text-left transition hover:border-accent"
            >
              <div className="relative aspect-[4/3] bg-panel-2">
                {cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cover} alt="" className="h-full w-full object-cover" />
                ) : (
                  <BrandCover clubName={clubName} subtitle={album.name} />
                )}
                <span className="absolute bottom-3 left-3 rounded-sm bg-ink/90 px-2 py-1 text-[11px] font-semibold uppercase tracking-widest text-cream">
                  {countLabel}
                </span>
              </div>
              <div className="p-4">
                <h3 className="font-display text-2xl tracking-wide text-cream">{album.name}</h3>
                {album.latestDate ? (
                  <p className="mt-1 text-sm text-muted">{formatDate(album.latestDate)}</p>
                ) : null}
                <span className="mt-3 inline-flex min-h-11 items-center text-sm text-accent-bright">
                  {albumCopy.openAlbum}
                </span>
              </div>
            </button>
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
