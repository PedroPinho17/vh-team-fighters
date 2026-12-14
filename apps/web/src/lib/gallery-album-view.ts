import { galleryAlbumName, type PublicGalleryItem } from "@/lib/gallery";

type Countable = Pick<PublicGalleryItem, "videoKey" | "createdAt">;

export type AlbumStats = { photos: number; videos: number; latestDate: string | null };

/** Photos and videos counted apart, and the most recent date (ISO), of an album's items. */
export function albumStats(items: readonly Countable[]): AlbumStats {
  let videos = 0;
  let latest = "";
  for (const item of items) {
    if (item.videoKey?.trim()) videos += 1;
    const date = item.createdAt?.trim() ?? "";
    if (date > latest) latest = date;
  }
  return { photos: items.length - videos, videos, latestDate: latest || null };
}

export type CountCopy = { photoOne: string; photoMany: string; videoOne: string; videoMany: string };

/** «3 fotos · 1 vídeo»; a part that is 0 is left out. */
export function albumCountParts(stats: Pick<AlbumStats, "photos" | "videos">, copy: CountCopy): string[] {
  const parts: string[] = [];
  if (stats.photos > 0) {
    parts.push((stats.photos === 1 ? copy.photoOne : copy.photoMany).replace("{count}", String(stats.photos)));
  }
  if (stats.videos > 0) {
    parts.push((stats.videos === 1 ? copy.videoOne : copy.videoMany).replace("{count}", String(stats.videos)));
  }
  return parts;
}

/**
 * Mosaic tile size (4 columns from md up, 2 on phones): the 1st item is 2×2 (2 columns wide on
 * phones); from the 5th on, every 5th item is 2 columns wide. With exactly 4 items the 4th is
 * wide, so the block next to the big tile has no hole (as in the mockup).
 */
export function mosaicTileClass(index: number, total: number): string {
  if (index === 0) return "col-span-2 md:row-span-2";
  const wide = (index >= 4 && (index - 4) % 5 === 0) || (total === 4 && index === 3);
  return wide ? "md:col-span-2" : "";
}

/** «0:42», «12:05», «1:02:03». */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** Page URL with `?foto=<id>` (or without it), keeping the other query parameters. */
export function photoUrl(href: string, photoId: string | null): string {
  const url = new URL(href);
  if (photoId) url.searchParams.set("foto", photoId);
  else url.searchParams.delete("foto");
  return url.toString();
}

export type Album = {
  /** Stable key (album id): the same in every language, unlike the translated name. */
  id: string;
  slug: string;
  name: string;
  sortOrder: number;
  coverItemId: string | null;
  category: string | null;
  items: PublicGalleryItem[];
  coverKey: string;
  latestDate: string | null;
};

/** Groups photos by album id; albums follow the admin order, then the name. */
export function groupAlbums(items: PublicGalleryItem[], locale: string = "pt"): Album[] {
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
        category: ref.category ?? null,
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

/** The `limit` most recent albums other than `currentId` (by their latest item), with their counts. */
export function otherAlbums(albums: readonly Album[], currentId: string, limit = 4) {
  return albums
    .filter((a) => a.id !== currentId)
    .sort((a, b) => (b.latestDate ?? "").localeCompare(a.latestDate ?? ""))
    .slice(0, limit)
    .map((a) => {
      const { photos, videos } = albumStats(a.items);
      return { id: a.id, slug: a.slug, name: a.name, coverKey: a.coverKey, latestDate: a.latestDate, photos, videos };
    });
}
