import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { type FindOptionsWhere, In, Repository } from "typeorm";
import type { QueryDeepPartialEntity } from "typeorm/query-builder/QueryPartialEntity";
import { AssociationMenuCategory, AssociationMenuItem, SiteSettings } from "@vh/database";
import { slugify } from "@vh/shared";
import { RedisService } from "../redis/redis.service";
import { nextSortOrder } from "../common/next-sort-order";
import { cacheDel, cacheGet, cacheSet } from "../common/redis-cache";
import { PUBLIC_ASSOCIACAO_EMENTA_CACHE_KEY } from "../common/cache-keys";
import type {
  CreateMenuCategoryDto,
  CreateMenuItemDto,
  UpdateMenuCategoryDto,
  UpdateMenuItemDto,
} from "./associacao-menu.dto";

const CACHE_KEY = PUBLIC_ASSOCIACAO_EMENTA_CACHE_KEY;
const CACHE_TTL = 120;
const SLUG_MAX = 80;
const SLUG_FALLBACK = "categoria";

export type PublicMenuItem = {
  id: string;
  name: string;
  description: string | null;
  priceCents: number;
  imageUrl: string | null;
  available: boolean;
  featured: boolean;
};

export type PublicMenuCategory = {
  id: string;
  name: string;
  subtitle: string | null;
  slug: string;
  compact: boolean;
  items: PublicMenuItem[];
};

export type PublicMenu = {
  clubName: string | null;
  associationLogoKey: string | null;
  /** Latest change to any category or dish (ISO), or null for an empty menu. */
  updatedAt: string | null;
  categories: PublicMenuCategory[];
};

/** Trimmed text, or null when blank. */
function cleanOptional(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function requireName(value: string, message: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new BadRequestException(message);
  return trimmed;
}

function bySortOrder<T extends { sortOrder: number; createdAt: Date }>(a: T, b: T): number {
  return a.sortOrder - b.sortOrder || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
}

/** Latest `updatedAt` among the rows, as ISO, or null. */
export function latestUpdate(rows: ReadonlyArray<{ updatedAt: Date | string }>): string | null {
  let latest = 0;
  for (const row of rows) {
    const time = new Date(row.updatedAt).getTime();
    if (Number.isFinite(time) && time > latest) latest = time;
  }
  return latest > 0 ? new Date(latest).toISOString() : null;
}

/** Slug base from a name or an explicit slug, cut to the column size. */
export function menuSlugBase(name: string, explicit?: string | null): string {
  const base = (explicit?.trim() || slugify(name)).slice(0, SLUG_MAX).replace(/-+$/g, "");
  return base || SLUG_FALLBACK;
}

@Injectable()
export class AssociationMenuService {
  private readonly logger = new Logger(AssociationMenuService.name);

  constructor(
    @InjectRepository(AssociationMenuCategory)
    private readonly categories: Repository<AssociationMenuCategory>,
    @InjectRepository(AssociationMenuItem)
    private readonly items: Repository<AssociationMenuItem>,
    @InjectRepository(SiteSettings)
    private readonly settings: Repository<SiteSettings>,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  async getPublic(): Promise<PublicMenu> {
    const cached = await cacheGet<PublicMenu>(this.redis, this.logger, CACHE_KEY);
    if (cached) return cached;

    const [settingsRows, categories, items] = await Promise.all([
      this.settings.find({ order: { createdAt: "ASC" }, take: 1 }),
      this.categories.find({ order: { sortOrder: "ASC", createdAt: "ASC" } }),
      this.items.find({ order: { sortOrder: "ASC", createdAt: "ASC" } }),
    ]);
    const settings = settingsRows[0];
    const payload: PublicMenu = {
      clubName: settings?.clubName ?? null,
      associationLogoKey: settings?.associationLogoKey?.trim() || null,
      updatedAt: latestUpdate([...categories, ...items]),
      categories: [...categories]
        .sort(bySortOrder)
        .map((category) => ({
          id: category.id,
          name: category.name,
          subtitle: category.subtitle,
          slug: category.slug,
          compact: category.compact,
          items: items
            .filter((item) => item.categoryId === category.id)
            .sort(bySortOrder)
            .map((item) => ({
              id: item.id,
              name: item.name,
              description: item.description,
              priceCents: item.priceCents,
              imageUrl: item.imageUrl,
              available: item.available,
              featured: item.featured,
            })),
        }))
        .filter((category) => category.items.length > 0),
    };
    await cacheSet(this.redis, this.logger, CACHE_KEY, payload, CACHE_TTL);
    return payload;
  }

  async listAdmin() {
    const [categories, items] = await Promise.all([
      this.categories.find({ order: { sortOrder: "ASC", createdAt: "ASC" } }),
      this.items.find({ order: { sortOrder: "ASC", createdAt: "ASC" } }),
    ]);
    return { categories, items };
  }

  // ── Categories ────────────────────────────────────────────────────────────

  async createCategory(dto: CreateMenuCategoryDto) {
    const name = requireName(dto.name, "Indica o nome da categoria.");
    const slug = await this.uniqueSlug(menuSlugBase(name, dto.slug));
    const sortOrder = dto.sortOrder ?? (await nextSortOrder(this.categories, "sortOrder"));
    const saved = await this.categories.save(
      this.categories.create({
        name,
        slug,
        subtitle: cleanOptional(dto.subtitle) ?? null,
        compact: dto.compact ?? false,
        sortOrder,
      }),
    );
    await this.invalidate();
    return saved;
  }

  async updateCategory(id: string, dto: UpdateMenuCategoryDto) {
    const category = await this.findCategory(id);
    if (dto.name !== undefined) category.name = requireName(dto.name, "Indica o nome da categoria.");
    const subtitle = cleanOptional(dto.subtitle);
    if (subtitle !== undefined) category.subtitle = subtitle;
    if (dto.compact !== undefined) category.compact = dto.compact;
    if (dto.sortOrder !== undefined) category.sortOrder = dto.sortOrder;
    const saved = await this.categories.save(category);
    await this.invalidate();
    return saved;
  }

  /** Refuses while the category still has dishes, so they are never deleted by accident. */
  async removeCategory(id: string) {
    const category = await this.findCategory(id);
    const count = await this.items.count({ where: { categoryId: id } });
    if (count > 0) {
      throw new BadRequestException(
        `A categoria «${category.name}» ainda tem ${count === 1 ? "1 prato" : `${count} pratos`}. Muda-os de categoria ou apaga-os primeiro.`,
      );
    }
    await this.categories.remove(category);
    await this.invalidate();
    return { ok: true };
  }

  async reorderCategories(ids: string[]) {
    await this.reorder(this.categories, ids, "Há categorias que já não existem. Atualiza a página.");
    return this.listAdmin();
  }

  // ── Dishes ────────────────────────────────────────────────────────────────

  async createItem(dto: CreateMenuItemDto) {
    const name = requireName(dto.name, "Indica o nome do prato.");
    await this.findCategory(dto.categoryId, true);
    const sortOrder = dto.sortOrder ?? (await this.nextItemOrder(dto.categoryId));
    const saved = await this.items.save(
      this.items.create({
        categoryId: dto.categoryId,
        name,
        description: cleanOptional(dto.description) ?? null,
        priceCents: dto.priceCents,
        imageUrl: cleanOptional(dto.imageUrl) ?? null,
        available: dto.available ?? true,
        featured: dto.featured ?? false,
        sortOrder,
      }),
    );
    await this.invalidate();
    return saved;
  }

  async updateItem(id: string, dto: UpdateMenuItemDto) {
    const item = await this.findItem(id);
    if (dto.categoryId !== undefined && dto.categoryId !== item.categoryId) {
      await this.findCategory(dto.categoryId, true);
      item.categoryId = dto.categoryId;
      // Moved: goes to the end of its new category unless an order was given.
      if (dto.sortOrder === undefined) item.sortOrder = await this.nextItemOrder(dto.categoryId);
    }
    if (dto.name !== undefined) item.name = requireName(dto.name, "Indica o nome do prato.");
    const description = cleanOptional(dto.description);
    if (description !== undefined) item.description = description;
    const imageUrl = cleanOptional(dto.imageUrl);
    if (imageUrl !== undefined) item.imageUrl = imageUrl;
    if (dto.priceCents !== undefined) item.priceCents = dto.priceCents;
    if (dto.available !== undefined) item.available = dto.available;
    if (dto.featured !== undefined) item.featured = dto.featured;
    if (dto.sortOrder !== undefined) item.sortOrder = dto.sortOrder;
    const saved = await this.items.save(item);
    await this.invalidate();
    return saved;
  }

  /** One tap at the bar: «Disponível» / «Esgotado». */
  async setAvailability(id: string, available: boolean) {
    const item = await this.findItem(id);
    item.available = available;
    const saved = await this.items.save(item);
    await this.invalidate();
    return saved;
  }

  async reorderItems(ids: string[]) {
    await this.reorder(this.items, ids, "Há pratos que já não existem. Atualiza a página.");
    return this.listAdmin();
  }

  async removeItem(id: string) {
    const item = await this.findItem(id);
    await this.items.remove(item);
    // The public «Atualizada …» line follows the latest change, removals included.
    await this.categories.update({ id: item.categoryId }, { updatedAt: new Date() });
    await this.invalidate();
    return { ok: true };
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private async findCategory(id: string, asInput = false) {
    const category = await this.categories.findOneBy({ id });
    if (!category) {
      if (asInput) throw new BadRequestException("A categoria escolhida já não existe.");
      throw new NotFoundException("Categoria não encontrada");
    }
    return category;
  }

  private async findItem(id: string) {
    const item = await this.items.findOneBy({ id });
    if (!item) throw new NotFoundException("Prato não encontrado");
    return item;
  }

  private async nextItemOrder(categoryId: string): Promise<number> {
    const raw = await this.items
      .createQueryBuilder("i")
      .select("MAX(i.sortOrder)", "max")
      .where("i.categoryId = :categoryId", { categoryId })
      .getRawOne<{ max: string | number | null }>();
    const max = raw?.max == null || raw.max === "" ? 0 : Number(raw.max);
    return (Number.isFinite(max) ? max : 0) + 1;
  }

  private async uniqueSlug(base: string): Promise<string> {
    for (let n = 1; n <= 100; n += 1) {
      const suffix = n === 1 ? "" : `-${n}`;
      const candidate = `${base.slice(0, SLUG_MAX - suffix.length).replace(/-+$/g, "")}${suffix}`;
      if (!(await this.categories.findOneBy({ slug: candidate }))) return candidate;
    }
    throw new BadRequestException("Já existem demasiadas categorias com este nome.");
  }

  /** Saves `sortOrder = position + 1` for every id, in one transaction. */
  private async reorder<E extends AssociationMenuCategory | AssociationMenuItem>(
    repo: Repository<E>,
    ids: string[],
    missingMessage: string,
  ) {
    const unique = [...new Set(ids)];
    if (unique.length !== ids.length) throw new BadRequestException("A lista tem elementos repetidos.");
    const found = await repo.countBy({ id: In(unique) } as FindOptionsWhere<E>);
    if (found !== unique.length) throw new BadRequestException(missingMessage);
    await repo.manager.transaction(async (tx) => {
      for (const [index, id] of unique.entries()) {
        await tx.update(repo.target, { id }, { sortOrder: index + 1 } as unknown as QueryDeepPartialEntity<E>);
      }
    });
    await this.invalidate();
  }

  private async invalidate() {
    await cacheDel(this.redis, this.logger, CACHE_KEY);
  }
}
