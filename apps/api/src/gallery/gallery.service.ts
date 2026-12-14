import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { GalleryItem } from "@vh/database";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { RedisService } from "../redis/redis.service";
import { MediaService } from "../media/media.service";
import { nextSortOrder } from "../common/next-sort-order";
import { stripUndefined } from "../common/strip-undefined";
import { UpsertGalleryDto } from "./gallery.dto";
import { parsePagination } from "../billing/pagination";
import { GALLERY_CACHE_KEY, GalleryAlbumsService, albumRef } from "./gallery-albums.service";

const CACHE_KEY = GALLERY_CACHE_KEY;

/** A photo with its album as `{ id, slug, name, sortOrder }` (or null). */
function view(item: GalleryItem) {
  return { ...item, album: albumRef(item.album) };
}

@Injectable()
export class GalleryService {
  constructor(
    @InjectRepository(GalleryItem)
    private readonly items: Repository<GalleryItem>,
    private readonly redis: RedisService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
    @Inject(GalleryAlbumsService) private readonly albums: GalleryAlbumsService,
    @Inject(MediaService) private readonly media: MediaService,
  ) {}

  async listPublic() {
    const cached = await this.redis.getJson(CACHE_KEY);
    if (cached) return cached;
    const items = (
      await this.items.find({
        where: { published: true },
        relations: { album: true },
        order: { sortOrder: "ASC" },
      })
    ).map(view);
    await this.redis.setJson(CACHE_KEY, items, 120);
    return items;
  }

  /**
   * One page of photos in display order (`?page=&limit=`, at most 100 per page), plus the
   * order a new photo gets by default (computed over every photo, not just this page).
   */
  async listAdmin(rawPage?: string, rawLimit?: string) {
    const { page, limit, skip } = parsePagination(rawPage, rawLimit);
    const [[rows, total], nextOrder] = await Promise.all([
      this.items.findAndCount({
        relations: { album: true },
        order: { sortOrder: "ASC", id: "ASC" },
        skip,
        take: limit,
      }),
      nextSortOrder(this.items, "sortOrder"),
    ]);
    return { items: rows.map(view), total, page, limit, nextSortOrder: nextOrder };
  }

  async getAdmin(id: string) {
    const item = await this.items.findOne({ where: { id }, relations: { album: true } });
    if (!item) throw new NotFoundException();
    return view(item);
  }

  async create(dto: UpsertGalleryDto) {
    const { albumName, albumId: albumIdInput, ...rest } = dto;
    // A video must really be the mp4/webm the browser uploaded (checked before anything is saved).
    if (rest.videoKey) await this.media.assertVideoObjectValid(rest.videoKey);
    const albumId = await this.albums.resolveForPhoto({ albumId: albumIdInput, albumName });
    const sortOrder = rest.sortOrder ?? (await nextSortOrder(this.items, "sortOrder"));
    const item = await this.items.save(
      this.items.create({ ...stripUndefined(rest), albumId: albumId ?? null, sortOrder }),
    );
    await this.redis.del(CACHE_KEY);
    return this.getAdmin(item.id);
  }

  async update(id: string, dto: UpsertGalleryDto) {
    const existing = await this.items.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    const { albumName, albumId: albumIdInput, ...rest } = dto;
    const previousVideo = existing.videoKey;
    const videoChanged = rest.videoKey !== undefined && (rest.videoKey ?? null) !== previousVideo;
    if (videoChanged && rest.videoKey) await this.media.assertVideoObjectValid(rest.videoKey);
    const albumId = await this.albums.resolveForPhoto({ albumId: albumIdInput, albumName });
    const item = await this.items.save(
      Object.assign(existing, stripUndefined({ ...rest, albumId })),
    );
    await this.redis.del(CACHE_KEY);
    // The replaced (or removed) video is not used anywhere else: free the storage.
    if (videoChanged) await this.media.tryDeleteVideo(previousVideo);
    await this.translations.enqueueStaleDeeplRefresh("gallery_item", item.id);
    return this.getAdmin(item.id);
  }

  async remove(id: string) {
    const existing = await this.items.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    const videoKey = existing.videoKey;
    await this.items.remove(existing);
    await this.media.tryDeleteVideo(videoKey);
    await this.translations.deleteForEntity("gallery_item", id);
    await this.redis.del(CACHE_KEY);
    return { ok: true };
  }
}
