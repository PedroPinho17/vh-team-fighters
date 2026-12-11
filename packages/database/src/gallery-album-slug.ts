/**
 * Album slugs: stable keys for public filters and links. Kept in the database package so the
 * GalleryAlbums migration and the API build slugs the same way.
 */

/** "Torneio de Verão 2024" → "torneio-de-verao-2024"; empty or symbols only → "album". */
export function galleryAlbumSlug(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return slug || "album";
}

/** First free slug for `name`: "treinos", then "treinos-2", "treinos-3", ... */
export function uniqueGalleryAlbumSlug(name: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const base = galleryAlbumSlug(name);
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

/** Album names compare without case and extra spaces ("Treinos " = "treinos"). */
export function galleryAlbumKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export type LegacyAlbumGroup = {
  name: string;
  slug: string;
  sortOrder: number;
  /** Raw column values (as stored) that belong to this album. */
  variants: string[];
};

/**
 * Groups the old free-text `GalleryItem.album` values into albums: same text ignoring case and
 * spaces → one album, named after its most used spelling (ties: capitalised first, then A–Z).
 * Albums are ordered A–Z (Portuguese) and get unique slugs.
 */
export function groupLegacyAlbums(
  rows: ReadonlyArray<{ album: string | null; count: number | string }>,
): LegacyAlbumGroup[] {
  const groups = new Map<string, { spellings: Map<string, number>; variants: string[] }>();
  for (const row of rows) {
    if (typeof row.album !== "string") continue;
    const key = galleryAlbumKey(row.album);
    if (!key) continue;
    const group = groups.get(key) ?? { spellings: new Map<string, number>(), variants: [] };
    groups.set(key, group);
    const spelling = row.album.trim().replace(/\s+/g, " ");
    group.spellings.set(spelling, (group.spellings.get(spelling) ?? 0) + Number(row.count || 0));
    group.variants.push(row.album);
  }

  const named = [...groups.values()].map((group) => {
    const [name] = [...group.spellings.entries()].sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      const capA = /^\p{Lu}/u.test(a[0]) ? 0 : 1;
      const capB = /^\p{Lu}/u.test(b[0]) ? 0 : 1;
      if (capA !== capB) return capA - capB;
      return a[0].localeCompare(b[0], "pt");
    })[0];
    return { name, variants: group.variants };
  });
  named.sort((a, b) => a.name.localeCompare(b.name, "pt", { sensitivity: "base" }));

  const taken: string[] = [];
  return named.map((group, index) => {
    const slug = uniqueGalleryAlbumSlug(group.name, taken);
    taken.push(slug);
    return { name: group.name, slug, sortOrder: index + 1, variants: group.variants };
  });
}
