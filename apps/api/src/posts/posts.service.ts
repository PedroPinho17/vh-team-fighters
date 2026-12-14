import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Post, SlugRedirect } from "@vh/database";
import { findSlugRedirect, rememberSlugChange } from "../common/slug-redirects";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { isUniqueViolation } from "../common/db-errors";
import { stripUndefined } from "../common/strip-undefined";
import { RedisService } from "../redis/redis.service";
import { UpsertPostDto } from "./posts.dto";
import { parsePagination } from "../billing/pagination";
import { PublicPushService } from "../push/public-push.service";

const CACHE_KEY = "public:posts";

@Injectable()
export class PostsService {
  constructor(
    @InjectRepository(Post)
    private readonly posts: Repository<Post>,
    private readonly redis: RedisService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
    @InjectRepository(SlugRedirect)
    private readonly slugRedirects: Repository<SlugRedirect>,
    @Inject(PublicPushService) private readonly publicPush: PublicPushService,
  ) {}

  async listPublic() {
    const cached = await this.redis.getJson(CACHE_KEY);
    if (cached) return cached;
    const posts = await this.posts.find({
      where: { published: true },
      order: { publishedAt: "DESC" },
    });
    await this.redis.setJson(CACHE_KEY, posts, 120);
    return posts;
  }

  /**
   * Published post by slug. An old slug (changed by an admin) returns the post under its
   * new slug, and the site answers with a permanent redirect to it.
   */
  async getBySlug(slug: string) {
    const post = await this.posts.findOneBy({ slug, published: true });
    if (post) return post;
    const id = await findSlugRedirect(this.slugRedirects, "post", slug);
    const moved = id ? await this.posts.findOneBy({ id, published: true }) : null;
    if (!moved) throw new NotFoundException();
    return moved;
  }

  /** One page of posts, last edited first (`?page=&limit=`, at most 100 per page). */
  async listAdmin(rawPage?: string, rawLimit?: string) {
    const { page, limit, skip } = parsePagination(rawPage, rawLimit);
    const [items, total] = await this.posts.findAndCount({
      order: { updatedAt: "DESC", id: "ASC" },
      skip,
      take: limit,
    });
    return { items, total, page, limit };
  }

  async getAdmin(id: string) {
    const post = await this.posts.findOneBy({ id });
    if (!post) throw new NotFoundException();
    return post;
  }

  async create(dto: UpsertPostDto) {
    const post = await this.saveOrConflict(
      this.posts.create({ ...dto, publishedAt: this.publishedAtFor(dto) }),
    );
    await this.redis.del(CACHE_KEY);
    await this.translations.enqueueStaleDeeplRefresh("post", post.id);
    if (post.published) await this.publicPush.announce("news", post.id);
    return post;
  }

  async update(id: string, dto: UpsertPostDto) {
    const existing = await this.posts.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    const previousSlug = existing.slug;
    const post = await this.saveOrConflict(
      Object.assign(
        existing,
        stripUndefined({ ...dto, publishedAt: this.publishedAtFor(dto) }),
      ),
    );
    await rememberSlugChange(this.slugRedirects, "post", post.id, previousSlug, post.slug);
    await this.redis.del(CACHE_KEY);
    await this.translations.enqueueStaleDeeplRefresh("post", post.id);
    // Announced once ever (first time it is published); see PublicPushProcessor.
    if (post.published) await this.publicPush.announce("news", post.id);
    return post;
  }

  async remove(id: string) {
    const existing = await this.posts.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    await this.posts.remove(existing);
    await this.translations.deleteForEntity("post", id);
    await this.redis.del(CACHE_KEY);
    return { ok: true };
  }

  private publishedAtFor(dto: UpsertPostDto): Date | null {
    if (!dto.published) return null;
    return dto.publishedAt ? new Date(dto.publishedAt) : new Date();
  }

  /** `Post.slug` is unique: map SQLSTATE 23505 to 409 instead of 500. */
  private async saveOrConflict(post: Post): Promise<Post> {
    try {
      return await this.posts.save(post);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException("Slug já existe.");
      }
      throw error;
    }
  }
}
