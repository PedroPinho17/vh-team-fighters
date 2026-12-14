import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import {
  GalleryAlbum,
  GalleryItem,
  galleryAlbumKey,
  uniqueGalleryAlbumSlug,
} from "@vh/database";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { RedisService } from "../redis/redis.service";
import { nextSortOrder } from "../common/next-sort-order";
import { CreateGalleryAlbumDto, GALLERY_ALBUM_NAME_MAX, UpdateGalleryAlbumDto } from "./gallery-albums.dto";

/** Public gallery snapshot (Portuguese); album names ride inside each photo. */
export const GALLERY_CACHE_KEY = "public:gallery";
export const GALLERY_ALBUM_NAME_TAKEN = "Já existe um álbum com este nome.";
export const GALLERY_ALBUM_NAME_REQUIRED = "Escreve o nome do álbum.";
export const GALLERY_ALBUM_NOT_FOUND = "O álbum escolhido já não existe.";

export const GALLERY_ALBUM_COVER_INVALID = "A capa tem de ser uma foto deste álbum.";

/** What the site and the admin get for a photo's album. */
export type GalleryAlbumRef = {
  id: string;
  slug: string;
  name: string;
  sortOrder: number;
  /** Photo chosen as cover; null = the first photo (the site also falls back when it is gone). */
  coverItemId: string | null;
  /** GALLERY_ALBUM_CATEGORIES value; null = no category. */
  category: string | null;
};

export function albumRef(album: GalleryAlbum | null | undefined): GalleryAlbumRef | null {
  if (!album) return null;
  return {
    id: album.id,
    slug: album.slug,
    name: album.name,
    sortOrder: album.sortOrder,
    coverItemId: album.coverItemId ?? null,
    category: album.category ?? null,
  };
}

function cleanName(name: unknown): string {
  return typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";
}

@Injectable()
export class GalleryAlbumsService {
  constructor(
    @InjectRepository(GalleryAlbum)
    private readonly albums: Repository<GalleryAlbum>,
    @InjectRepository(GalleryItem)
    private readonly items: Repository<GalleryItem>,
    private readonly redis: RedisService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
  ) {}

  /**
   * Albums with how many photos each one has (published or not) and the cover the site shows:
   * the chosen photo while it is a published photo of the album, else the first published one
   * (`coverKey` null = the site shows the club's brand cover).
   */
  async listAdmin() {
    const [albums, photos] = await Promise.all([
      this.albums.find({ order: { sortOrder: "ASC", name: "ASC" } }),
      this.items.find({
        select: { id: true, albumId: true, imageKey: true, published: true },
        order: { sortOrder: "ASC", id: "ASC" },
      }),
    ]);
    const counts = new Map<string, number>();
    const firstPublished = new Map<string, string>();
    const publishedById = new Map<string, { albumId: string; imageKey: string }>();
    for (const photo of photos) {
      if (!photo.albumId) continue;
      counts.set(photo.albumId, (counts.get(photo.albumId) ?? 0) + 1);
      if (!photo.published) continue;
      publishedById.set(photo.id, { albumId: photo.albumId, imageKey: photo.imageKey });
      if (!firstPublished.has(photo.albumId)) firstPublished.set(photo.albumId, photo.imageKey);
    }
    return albums.map((album) => {
      const chosen = album.coverItemId ? publishedById.get(album.coverItemId) : undefined;
      const coverKey = chosen?.albumId === album.id ? chosen.imageKey : (firstPublished.get(album.id) ?? null);
      return { ...album, photoCount: counts.get(album.id) ?? 0, coverKey };
    });
  }

  async create(dto: CreateGalleryAlbumDto) {
    const name = this.requireName(dto.name);
    const all = await this.albums.find();
    this.assertNameFree(all, name);
    const slug = uniqueGalleryAlbumSlug(name, all.map((a) => a.slug));
    const sortOrder = dto.sortOrder ?? (await nextSortOrder(this.albums, "sortOrder"));
    const album = await this.albums.save(this.albums.create({ name, slug, sortOrder, category: dto.category ?? null }));
    await this.redis.del(GALLERY_CACHE_KEY);
    return { ...album, photoCount: 0 };
  }

  async update(id: string, dto: UpdateGalleryAlbumDto) {
    const existing = await this.albums.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    let renamed = false;
    if (dto.name !== undefined) {
      const name = this.requireName(dto.name);
      if (name !== existing.name) {
        this.assertNameFree(await this.albums.find(), name, id);
        existing.name = name;
        renamed = true;
      }
    }
    if (dto.sortOrder !== undefined) existing.sortOrder = dto.sortOrder;
    if (dto.category !== undefined) existing.category = dto.category;
    if (dto.coverItemId !== undefined) {
      existing.coverItemId = await this.validCover(id, dto.coverItemId);
    }
    // The slug stays: it is the stable key of links and filters.
    const album = await this.albums.save(existing);
    await this.redis.del(GALLERY_CACHE_KEY);
    if (renamed) await this.translations.enqueueStaleDeeplRefresh("gallery_album", id);
    return album;
  }

  /** Photos of the album stay in the gallery, without an album. */
  async remove(id: string) {
    const existing = await this.albums.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    await this.items.update({ albumId: id }, { albumId: null });
    await this.albums.remove(existing);
    await this.translations.deleteForEntity("gallery_album", id);
    await this.redis.del(GALLERY_CACHE_KEY);
    return { ok: true };
  }

  /**
   * Album id for a photo: `albumName` picks the album with that name (ignoring case and extra
   * spaces) or creates it; an empty name means no album. `albumId` must exist. Neither given →
   * `undefined` (keep the current album).
   */
  async resolveForPhoto(input: {
    albumId?: string | null;
    albumName?: string | null;
  }): Promise<string | null | undefined> {
    if (input.albumName !== undefined) {
      const name = cleanName(input.albumName);
      if (!name) return null;
      if (name.length > GALLERY_ALBUM_NAME_MAX) {
        throw new BadRequestException("O nome do álbum pode ter até 80 caracteres.");
      }
      const all = await this.albums.find();
      const match = all.find((a) => galleryAlbumKey(a.name) === galleryAlbumKey(name));
      if (match) return match.id;
      const slug = uniqueGalleryAlbumSlug(name, all.map((a) => a.slug));
      const sortOrder = await nextSortOrder(this.albums, "sortOrder");
      const created = await this.albums.save(this.albums.create({ name, slug, sortOrder }));
      return created.id;
    }
    if (input.albumId !== undefined) {
      if (input.albumId === null || input.albumId === "") return null;
      const found = await this.albums.findOneBy({ id: input.albumId });
      if (!found) throw new BadRequestException(GALLERY_ALBUM_NOT_FOUND);
      return found.id;
    }
    return undefined;
  }

  /** Photos of the album in the site's order (published or not), for the cover picker. */
  async photos(id: string) {
    if (!(await this.albums.existsBy({ id }))) throw new NotFoundException();
    return this.items.find({
      where: { albumId: id },
      select: { id: true, imageKey: true, videoKey: true, alt: true, published: true, sortOrder: true },
      order: { sortOrder: "ASC", id: "ASC" },
    });
  }

  /** Null clears the choice; otherwise the photo must belong to this album. */
  private async validCover(albumId: string, raw: string | null): Promise<string | null> {
    if (raw === null || raw === "") return null;
    const found = await this.items.findOne({ where: { id: raw, albumId }, select: { id: true } });
    if (!found) throw new BadRequestException(GALLERY_ALBUM_COVER_INVALID);
    return found.id;
  }

  private requireName(raw: unknown): string {
    const name = cleanName(raw);
    if (!name) throw new BadRequestException(GALLERY_ALBUM_NAME_REQUIRED);
    return name;
  }

  private assertNameFree(all: GalleryAlbum[], name: string, exceptId?: string) {
    const key = galleryAlbumKey(name);
    if (all.some((a) => a.id !== exceptId && galleryAlbumKey(a.name) === key)) {
      throw new ConflictException(GALLERY_ALBUM_NAME_TAKEN);
    }
  }
}
