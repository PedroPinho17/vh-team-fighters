import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Post } from "@vh/database";
import { RedisService } from "../redis/redis.service";
import { UpsertPostDto } from "./posts.dto";

const CACHE_KEY = "public:posts";

@Injectable()
export class PostsService {
  constructor(
    @InjectRepository(Post)
    private readonly posts: Repository<Post>,
    private readonly redis: RedisService,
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

  async getBySlug(slug: string) {
    const post = await this.posts.findOneBy({ slug, published: true });
    if (!post) throw new NotFoundException();
    return post;
  }

  async listAdmin() {
    return this.posts.find({ order: { updatedAt: "DESC" } });
  }

  async create(dto: UpsertPostDto) {
    const post = await this.posts.save(
      this.posts.create({
        ...dto,
        publishedAt: dto.published
          ? dto.publishedAt
            ? new Date(dto.publishedAt)
            : new Date()
          : null,
      }),
    );
    await this.redis.del(CACHE_KEY);
    return post;
  }

  async update(id: string, dto: UpsertPostDto) {
    const existing = await this.posts.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    const post = await this.posts.save(
      Object.assign(existing, {
        ...dto,
        publishedAt: dto.published
          ? dto.publishedAt
            ? new Date(dto.publishedAt)
            : new Date()
          : null,
      }),
    );
    await this.redis.del(CACHE_KEY);
    return post;
  }

  async remove(id: string) {
    const existing = await this.posts.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    await this.posts.remove(existing);
    await this.redis.del(CACHE_KEY);
    return { ok: true };
  }
}
