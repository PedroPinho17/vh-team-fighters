"use client";

import { MediaImage } from "@/components/ui/media-image";
import { useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { BrandCover } from "@/components/brand-cover";
import { SEE_MORE_CLASS } from "@/components/see-more-link";
import { GalleryGrid, type GalleryLabels } from "@/components/gallery-grid";
import { getFormat } from "@/lib/format";
import type { PublicLocale } from "@/lib/locale";
import { mediaUrl } from "@/lib/utils";
import { galleryAlbumName, type PublicGalleryItem } from "@/lib/gallery";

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

type Album = {
  /** Stable key (album id): the same in every language, unlike the translated name. */
  id: string;
  slug: string;
  name: string;
  sortOrder: number;
  coverItemId: string | null;
  items: Item[];
  coverKey: string;
  latestDate: string | null;
};

/** Groups photos by album id; albums follow the admin order, then the name. */
export function groupAlbums(items: Item[], locale: string = "pt"): Album[] {
  const map = new Map<string, Album>();
  for (const item of items) {
    const ref = item.album;
    const name = galleryAlbumName(item);
    if (!ref?.id || !name) continue;
    const album =
      map.get(ref.id) ??
      ({
        id: ref.id,
        slug: ref.slug,
        name,
        sortOrder: ref.sortOrder ?? 0,
        coverItemId: ref.coverItemId ?? null,
        items: [],
        coverKey: "",
        latestDate: null,
      } satisfies Album);
    album.items.push(item);
    map.set(ref.id, album);
  }
  return [...map.values()]
    .map((album) => {
      const dated = album.items
        .map((i) => i.createdAt?.trim() || "")
        .filter(Boolean)
        .sort()
        .reverse();
      // The chosen cover only while it is a published photo of this album; else the first one.
      const chosen = album.coverItemId ? album.items.find((i) => i.id === album.coverItemId) : undefined;
      return {
        ...album,
        coverKey: (chosen ?? album.items[0])?.imageKey ?? "",
        latestDate: dated[0] || null,
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, locale));
}

export function GalleryAlbums({ items, labels, albumCopy, clubName, locale }: Props) {
  const { formatDate } = getFormat(locale);
  const albums = useMemo(() => groupAlbums(items, locale), [items, locale]);
  const uncategorized = useMemo(
    () => items.filter((i) => !i.album?.id || !galleryAlbumName(i)),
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

  const countLabel = (count: number) =>
    count === 1
      ? albumCopy.photoCountOne.replace("{count}", "1")
      : albumCopy.photoCount.replace("{count}", String(count));
  const visibleAlbums = filter ? albums.filter((a) => a.id === filter) : albums;
  const opened = activeAlbum ? albums.find((a) => a.id === activeAlbum) : null;

  if (opened) {
    const cover = mediaUrl(opened.coverKey);
    return (
      <div className="mt-8">
        <button
          type="button"
          onClick={() => setActiveAlbum(null)}
          className={SEE_MORE_CLASS}
          data-testid="album-back"
        >
          <ArrowLeft className="h-4 w-4 shrink-0 text-accent-bright" aria-hidden />
          {albumCopy.albumsLabel}
        </button>
        <header
          className="relative mt-6 aspect-[16/9] max-h-[420px] w-full overflow-hidden rounded-xl border border-line bg-panel-2 sm:aspect-[21/9]"
          data-testid="album-cover"
        >
          {cover ? (
            <MediaImage src={cover} alt="" fill priority sizes="(min-width: 1200px) 1152px, 100vw" className="object-cover" />
          ) : (
            <BrandCover clubName={clubName} subtitle={opened.name} />
          )}
          <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
            <h2 className="font-display text-4xl tracking-wide text-cream sm:text-5xl">{opened.name}</h2>
            <p className="mt-1 text-sm text-cream/80">
              {countLabel(opened.items.length)}
              {opened.latestDate ? ` · ${formatDate(opened.latestDate)}` : ""}
            </p>
          </div>
        </header>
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
            <button
              key={album.id}
              type="button"
              data-album={album.slug}
              onClick={() => setActiveAlbum(album.id)}
              className="overflow-hidden rounded-xl border border-line bg-panel text-left transition hover:border-accent"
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
