import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { CustomPage } from "@vh/database";
import {
  extractCustomPageBlockFields,
  isValidCustomPageSlug,
  normalizePageBlocks,
  slugify,
  validatePageBlocks,
  type CustomPageStatus,
  type PageBlock,
} from "@vh/shared";
import type { SessionUser } from "../auth/auth.guard";
import { AuditService } from "../billing/audit.service";
import {
  PUBLIC_CUSTOM_PAGES_CACHE_KEY,
  PUBLIC_NAV_CACHE_KEY,
} from "../common/cache-keys";
import { isUniqueViolation } from "../common/db-errors";
import { cacheDel, cacheGet, cacheSet } from "../common/redis-cache";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { RedisService } from "../redis/redis.service";
import type { CreateCustomPageDto, UpdateCustomPageDto } from "./custom-pages.dto";

const CACHE_TTL = 120;

export const CUSTOM_PAGE_MESSAGES = {
  notFound: "Página não encontrada.",
  duplicateSlug: "Já existe uma página com este endereço.",
  invalidSlug: "O endereço da página é inválido ou está reservado.",
  invalidBlocks: "Os blocos da página são inválidos.",
} as const;

export type CustomPageListItem = {
  id: string;
  slug: string;
  title: string;
  status: CustomPageStatus;
  publishedAt: Date | null;
  blockCount: number;
  updatedAt: Date;
  createdAt: Date;
};

export type CustomPagePublicListItem = {
  slug: string;
  title: string;
  updatedAt: Date;
};

export type NavPageOption = {
  slug: string;
  title: string;
  status: CustomPageStatus;
};

@Injectable()
export class CustomPagesService {
  private readonly logger = new Logger(CustomPagesService.name);

  constructor(
    @InjectRepository(CustomPage)
    private readonly pages: Repository<CustomPage>,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(ContentTranslationsService)
    private readonly translations: ContentTranslationsService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  async listAdmin(): Promise<CustomPageListItem[]> {
    const rows = await this.pages.find({ order: { updatedAt: "DESC" } });
    return rows.map((row) => this.toListItem(row));
  }

  async getAdmin(id: string): Promise<CustomPage> {
    const row = await this.pages.findOneBy({ id });
    if (!row) throw new NotFoundException(CUSTOM_PAGE_MESSAGES.notFound);
    return row;
  }

  async listNavPageOptions(): Promise<NavPageOption[]> {
    const rows = await this.pages.find({
      select: ["slug", "title", "status"],
      order: { title: "ASC" },
    });
    return rows.map((row) => ({
      slug: row.slug,
      title: row.title,
      status: row.status,
    }));
  }

  async listPublishedPublic(): Promise<CustomPagePublicListItem[]> {
    const cached = await cacheGet<CustomPagePublicListItem[]>(
      this.redis,
      this.logger,
      PUBLIC_CUSTOM_PAGES_CACHE_KEY,
    );
    if (Array.isArray(cached)) return cached;

    const rows = await this.pages.find({
      where: { status: "PUBLISHED" },
      select: ["slug", "title", "updatedAt"],
      order: { title: "ASC" },
    });
    const list = rows.map((row) => ({
      slug: row.slug,
      title: row.title,
      updatedAt: row.updatedAt,
    }));
    await cacheSet(this.redis, this.logger, PUBLIC_CUSTOM_PAGES_CACHE_KEY, list, CACHE_TTL);
    return list;
  }

  async getPublishedBySlug(slug: string): Promise<CustomPage> {
    const cacheKey = `${PUBLIC_CUSTOM_PAGES_CACHE_KEY}:${slug}`;
    const cached = await cacheGet<CustomPage>(this.redis, this.logger, cacheKey);
    if (cached && cached.status === "PUBLISHED") return cached;

    const row = await this.pages.findOneBy({ slug, status: "PUBLISHED" });
    if (!row) throw new NotFoundException(CUSTOM_PAGE_MESSAGES.notFound);
    await cacheSet(this.redis, this.logger, cacheKey, row, CACHE_TTL);
    return row;
  }

  /** Slugs of DRAFT custom pages, used to hide matching public menu items. */
  async draftPagePaths(): Promise<Set<string>> {
    const rows = await this.pages.find({
      where: { status: "DRAFT" },
      select: ["slug"],
    });
    return new Set(rows.map((row) => `/${row.slug}`));
  }

  async create(dto: CreateCustomPageDto, actor: SessionUser): Promise<CustomPage> {
    const slug = this.resolveSlug(dto.slug, dto.title);
    const status: CustomPageStatus = dto.status ?? "DRAFT";
    const blocks = this.resolveBlocks(dto.blocks);
    const publishedAt = status === "PUBLISHED" ? new Date() : null;

    const created = this.pages.create({
      title: dto.title.trim(),
      slug,
      status,
      publishedAt,
      intro: this.nullableText(dto.intro),
      seoTitle: this.nullableText(dto.seoTitle, 160),
      seoDescription: this.nullableText(dto.seoDescription, 320),
      blocks,
    });

    let saved: CustomPage;
    try {
      saved = await this.pages.save(created);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(CUSTOM_PAGE_MESSAGES.duplicateSlug);
      }
      throw error;
    }

    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "CUSTOM_PAGE_CREATED",
      entityType: "CustomPage",
      entityId: saved.id,
      metadata: { slug: saved.slug, status: saved.status, title: saved.title },
    });
    await this.invalidateCaches(saved.slug);
    return saved;
  }

  async update(id: string, dto: UpdateCustomPageDto, actor: SessionUser): Promise<CustomPage> {
    const row = await this.getAdmin(id);
    const previousSlug = row.slug;
    const previousStatus = row.status;
    const previousBlocksJson = JSON.stringify(
      normalizePageBlocks(Array.isArray(row.blocks) ? (row.blocks as PageBlock[]) : []),
    );

    if (dto.title !== undefined) row.title = dto.title.trim();
    if (dto.slug !== undefined && dto.slug !== null && dto.slug !== "") {
      row.slug = this.resolveSlug(dto.slug, row.title);
    }
    if (dto.intro !== undefined) row.intro = this.nullableText(dto.intro);
    if (dto.seoTitle !== undefined) row.seoTitle = this.nullableText(dto.seoTitle, 160);
    if (dto.seoDescription !== undefined) {
      row.seoDescription = this.nullableText(dto.seoDescription, 320);
    }

    let blocksChanged = false;
    if (dto.blocks !== undefined) {
      const nextBlocks = this.resolveBlocks(dto.blocks);
      blocksChanged = JSON.stringify(nextBlocks) !== previousBlocksJson;
      row.blocks = nextBlocks;
    }

    if (dto.status !== undefined) {
      row.status = dto.status;
      if (dto.status === "PUBLISHED" && !row.publishedAt) {
        row.publishedAt = new Date();
      }
    }

    let saved: CustomPage;
    try {
      saved = await this.pages.save(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(CUSTOM_PAGE_MESSAGES.duplicateSlug);
      }
      throw error;
    }

    if (blocksChanged) {
      const activeFields = extractCustomPageBlockFields(
        Array.isArray(saved.blocks) ? (saved.blocks as PageBlock[]) : [],
      ).map((slot) => slot.field);
      await this.translations.deleteOrphanCustomPageBlockFields(saved.id, activeFields);
    }

    const textChanged =
      dto.title !== undefined ||
      dto.intro !== undefined ||
      dto.seoTitle !== undefined ||
      dto.seoDescription !== undefined;
    if (textChanged || blocksChanged) {
      await this.translations.enqueueStaleDeeplRefresh("custom_page", saved.id);
    }

    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "CUSTOM_PAGE_UPDATED",
      entityType: "CustomPage",
      entityId: saved.id,
      metadata: {
        slug: saved.slug,
        status: saved.status,
        previousStatus,
        title: saved.title,
      },
    });
    await this.invalidateCaches(previousSlug, saved.slug);
    return saved;
  }

  async remove(id: string, actor: SessionUser): Promise<{ ok: true }> {
    const row = await this.getAdmin(id);
    await this.pages.remove(row);
    await this.translations.deleteForEntity("custom_page", id);
    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "CUSTOM_PAGE_DELETED",
      entityType: "CustomPage",
      entityId: id,
      metadata: { slug: row.slug, title: row.title },
    });
    await this.invalidateCaches(row.slug);
    return { ok: true };
  }

  private resolveSlug(rawSlug: string | null | undefined, title: string): string {
    const candidate = (rawSlug?.trim() || slugify(title)).toLowerCase();
    if (!isValidCustomPageSlug(candidate)) {
      throw new BadRequestException(CUSTOM_PAGE_MESSAGES.invalidSlug);
    }
    return candidate;
  }

  private resolveBlocks(blocks: PageBlock[] | undefined): PageBlock[] {
    if (blocks === undefined) return [];
    const issues = validatePageBlocks(blocks);
    if (issues.length > 0) {
      throw new BadRequestException(issues[0]?.message ?? CUSTOM_PAGE_MESSAGES.invalidBlocks);
    }
    return normalizePageBlocks(blocks);
  }

  private nullableText(value: string | null | undefined, max?: number): string | null {
    if (value == null) return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    return max ? trimmed.slice(0, max) : trimmed;
  }

  private toListItem(row: CustomPage): CustomPageListItem {
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      status: row.status,
      publishedAt: row.publishedAt,
      blockCount: Array.isArray(row.blocks) ? row.blocks.length : 0,
      updatedAt: row.updatedAt,
      createdAt: row.createdAt,
    };
  }

  private async invalidateCaches(...slugs: Array<string | null | undefined>) {
    const keys = [PUBLIC_CUSTOM_PAGES_CACHE_KEY, PUBLIC_NAV_CACHE_KEY];
    for (const slug of slugs) {
      if (slug) keys.push(`${PUBLIC_CUSTOM_PAGES_CACHE_KEY}:${slug}`);
    }
    await cacheDel(this.redis, this.logger, ...keys);
  }
}
