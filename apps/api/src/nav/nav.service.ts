import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import type { DataSource } from "typeorm";
import { Repository } from "typeorm";
import {
  DEFAULT_NAV_SEED,
  Event,
  GalleryItem,
  NavItem,
  Person,
  PersonRole,
  Post,
  Sponsor,
  type ModuleFlagKey,
} from "@vh/database";
import { AuditService } from "../billing/audit.service";
import { PUBLIC_NAV_CACHE_KEY } from "../common/cache-keys";
import { isForeignKeyViolation, isUniqueViolation } from "../common/db-errors";
import { cacheDel, cacheGet, cacheSet } from "../common/redis-cache";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { CustomPagesService } from "../custom-pages/custom-pages.service";
import { HistoryService } from "../history/history.service";
import { ModulesService } from "../modules/modules.service";
import { RedisService } from "../redis/redis.service";
import type { CreateNavItemDto, ReorderNavDto, UpdateNavItemDto } from "./nav.dto";
import {
  buildPublicTree,
  buildTreeInternal,
  contentKeyOf,
  filterPublicTree,
  hiddenReasonOf,
  maxDepth,
  wouldCreateCycle,
  type NavContentKey,
  type NavFilterContext,
  type NavHiddenReason,
  type NavRow,
  type PublicNavNode,
} from "./nav.tree";
import { PUBLIC_PERSON_WHERE } from "../people/people.public";

const CACHE_TTL = 120;
/** The public header renders one dropdown level: top-level items and their children. */
export const NAV_MAX_DEPTH = 2;

export const NAV_MESSAGES = {
  notFound: "Item de menu não encontrado.",
  parentNotFound: "O item pai não existe.",
  keyTaken: "Já existe um item de menu com esta chave.",
  cycle: "Um item não pode ficar dentro de si próprio ou dos seus descendentes.",
  tooDeep: "O menu só suporta dois níveis (item e subitens).",
  hasChildren: "Move ou apaga os itens filhos primeiro.",
  unknownItems: "Alguns itens do menu já não existem.",
  emptyUpdate: "Indica pelo menos um campo para atualizar.",
} as const;

export type AdminNavNode = {
  id: string;
  key: string;
  parentId: string | null;
  href: string | null;
  label: string;
  sortOrder: number;
  visible: boolean;
  openInNewTab: boolean;
  createdAt: Date;
  updatedAt: Date;
  /** Set when the item is on but the public site hides it (module off / no content). */
  publicHiddenReason: NavHiddenReason | null;
  children: AdminNavNode[];
};

export type NavActor = { id: string; role?: string | null };

/** Content kinds whose emptiness hides a menu link, and the module that gates each. */
const CONTENT_MODULE: Partial<Record<NavContentKey, ModuleFlagKey>> = {
  sponsors: "sponsors",
  posts: "news",
  events: "events",
  gallery: "gallery",
  history: "history",
};

/** Mirrors historyIsEmpty() in apps/web/src/lib/nav-content.ts. */
export function historyPayloadIsEmpty(
  history:
    | {
        page?: { intro?: string | null; bodyMarkdown?: string | null } | null;
        foundedYear?: number | null;
        founderName?: string | null;
        founder?: { id?: string } | null;
        milestones?: unknown[] | null;
      }
    | null
    | undefined,
): boolean {
  if (!history) return true;
  return !(
    history.milestones?.length ||
    history.page?.intro?.trim() ||
    history.page?.bodyMarkdown?.trim() ||
    history.foundedYear ||
    history.founder?.id ||
    history.founderName?.trim()
  );
}

function toNavRow(item: NavItem): NavRow {
  return {
    id: item.id,
    key: item.key,
    parentId: item.parentId,
    href: item.href,
    label: item.label,
    sortOrder: item.sortOrder,
    visible: item.visible,
    openInNewTab: item.openInNewTab,
  };
}

@Injectable()
export class NavService {
  private readonly logger = new Logger(NavService.name);

  constructor(
    @InjectRepository(NavItem) private readonly items: Repository<NavItem>,
    @InjectRepository(Person) private readonly people: Repository<Person>,
    @InjectRepository(Post) private readonly posts: Repository<Post>,
    @InjectRepository(Event) private readonly events: Repository<Event>,
    @InjectRepository(GalleryItem) private readonly gallery: Repository<GalleryItem>,
    @InjectRepository(Sponsor) private readonly sponsors: Repository<Sponsor>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(HistoryService) private readonly history: HistoryService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
    @Inject(CustomPagesService) private readonly customPages: CustomPagesService,
  ) {}

  // ------------------------------------------------------------------------ public

  /**
   * Visible items as a tree (children nested, sortOrder ASC), without the entries the
   * public site cannot show: module off, or a page with nothing to show. Labels are in
   * Portuguese; PublicLocaleInterceptor translates them (nav_item / label).
   *
   * Never fails: an empty table or an unreadable database serves the built-in default menu.
   */
  async listPublic(): Promise<PublicNavNode[]> {
    const base = await this.loadPublicBase();
    const ctx = await this.loadFilterContext(base);
    return filterPublicTree(base, ctx);
  }

  /** Cached tree of visible rows, or the seed menu (never cached) as a fallback. */
  private async loadPublicBase(): Promise<PublicNavNode[]> {
    const cached = await cacheGet<PublicNavNode[]>(this.redis, this.logger, PUBLIC_NAV_CACHE_KEY);
    if (Array.isArray(cached) && cached.length > 0) return cached;

    try {
      const rows = await this.items.find({ order: { sortOrder: "ASC" } });
      if (rows.length === 0) {
        this.logger.warn("NavItem table is empty; serving the default public menu.");
        return buildPublicTree(DEFAULT_NAV_SEED);
      }
      const tree = buildPublicTree(rows.map(toNavRow));
      await cacheSet(this.redis, this.logger, PUBLIC_NAV_CACHE_KEY, tree, CACHE_TTL);
      return tree;
    } catch (error) {
      this.logger.warn(
        `Could not load the navigation menu, serving the default one: ${String(error)}`,
      );
      return buildPublicTree(DEFAULT_NAV_SEED);
    }
  }

  /**
   * Module flags and content emptiness for the items that need them. Every lookup is
   * fail-open: when it throws, the item stays visible (an API blip must not hide pages).
   */
  private async loadFilterContext(
    nodes: ReadonlyArray<{ key: string; href: string | null; children?: unknown[] }>,
  ): Promise<NavFilterContext> {
    const flat: Array<{ key: string; href: string | null }> = [];
    const collect = (list: ReadonlyArray<{ key: string; href: string | null; children?: unknown[] }>) => {
      for (const node of list) {
        flat.push(node);
        collect((node.children ?? []) as typeof list);
      }
    };
    collect(nodes);

    const ctx: NavFilterContext = { modules: {}, empty: {} };
    try {
      ctx.modules = await this.modules.listPublicEnabledMap();
    } catch (error) {
      this.logger.warn(`Module flags unavailable for the menu, keeping all items: ${String(error)}`);
    }

    try {
      ctx.draftPagePaths = await this.customPages.draftPagePaths();
    } catch (error) {
      this.logger.warn(
        `Custom page drafts unavailable for the menu, keeping all items: ${String(error)}`,
      );
    }

    const needed = new Set<NavContentKey>();
    for (const node of flat) {
      const content = contentKeyOf(node);
      if (!content) continue;
      // A disabled module already hides the item: no need to look at its content.
      const moduleKey = CONTENT_MODULE[content];
      if (moduleKey && ctx.modules[moduleKey] === false) continue;
      needed.add(content);
    }

    await Promise.all(
      [...needed].map(async (content) => {
        try {
          ctx.empty[content] = await this.isContentEmpty(content);
        } catch (error) {
          this.logger.warn(`Could not check "${content}" content for the menu: ${String(error)}`);
        }
      }),
    );
    return ctx;
  }

  private async isContentEmpty(content: NavContentKey): Promise<boolean> {
    switch (content) {
      case "coaches":
        return !(await this.people.exists({ where: { ...PUBLIC_PERSON_WHERE, role: PersonRole.COACH } }));
      case "fighters":
        return !(await this.people.exists({ where: { ...PUBLIC_PERSON_WHERE, role: PersonRole.FIGHTER } }));
      case "sponsors":
        return !(await this.sponsors.exists({ where: { active: true } }));
      case "posts":
        return !(await this.posts.exists({ where: { published: true } }));
      case "events":
        return !(await this.events.exists({ where: { published: true } }));
      case "gallery":
        return !(await this.gallery.exists({ where: { published: true } }));
      case "history":
        return historyPayloadIsEmpty(await this.history.getPublic());
      case "graduacoes": {
        const rows: unknown[] = await this.dataSource.query(
          `SELECT 1
             FROM "MemberGraduation" mg
             INNER JOIN "Member" m ON m.id = mg."memberId"
            WHERE mg."showOnPublicPage" = true
              AND mg."currentRankId" IS NOT NULL
              AND m.status = 'ACTIVE'
            LIMIT 1`,
        );
        return rows.length === 0;
      }
    }
  }

  // ------------------------------------------------------------------------- admin

  /** Full tree (hidden items included) with the reason the public site hides an item. */
  async listAdmin(): Promise<AdminNavNode[]> {
    const rows = await this.items.find({ order: { sortOrder: "ASC" } });
    const ctx = await this.loadFilterContext(rows);
    return buildTreeInternal<NavItem, AdminNavNode>(
      rows,
      (row, children) => ({
      id: row.id,
      key: row.key,
      parentId: row.parentId,
      href: row.href,
      label: row.label,
      sortOrder: row.sortOrder,
      visible: row.visible,
      openInNewTab: row.openInNewTab,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      publicHiddenReason: hiddenReasonOf(row, ctx),
      children,
      }),
      { includeDetachedTopLevel: true },
    );
  }

  async getAdmin(id: string): Promise<NavItem> {
    const row = await this.items.findOneBy({ id });
    if (!row) throw new NotFoundException(NAV_MESSAGES.notFound);
    return row;
  }

  async create(dto: CreateNavItemDto, actor: NavActor): Promise<NavItem> {
    const saved = await this.run(
      () =>
      this.dataSource.transaction(async (manager) => {
        await this.lockTree(manager);
        const repo = manager.getRepository(NavItem);
        const all = await repo.find();
        const parentId = dto.parentId ?? null;
        if (all.some((row) => row.key === dto.key)) throw new ConflictException(NAV_MESSAGES.keyTaken);
        if (parentId && !all.some((row) => row.id === parentId)) {
          throw new BadRequestException(NAV_MESSAGES.parentNotFound);
        }

        const siblings = all.filter((row) => row.parentId === parentId);
        const sortOrder =
          dto.sortOrder ??
          (siblings.length ? Math.max(...siblings.map((row) => row.sortOrder)) + 1 : 1);
        const created = repo.create({
          key: dto.key,
          label: dto.label,
          href: dto.href ?? null,
          parentId,
          sortOrder,
          visible: dto.visible ?? true,
          openInNewTab: dto.openInNewTab ?? false,
        });
        this.assertValidTree([...all, { id: "__new__", parentId }]);
        const row = await repo.save(created);
        await this.audit.record(
          {
            actorUserId: actor.id,
            actorRole: actor.role,
            action: "NAV_ITEM_CREATED",
            entityType: "NavItem",
            entityId: row.id,
            metadata: { key: row.key, label: row.label, parentId: row.parentId },
          },
          manager,
        );
        return row;
      }),
      { foreignKey: { status: "badRequest", message: NAV_MESSAGES.parentNotFound } },
    );
    await this.invalidate();
    return saved;
  }

  async update(id: string, dto: UpdateNavItemDto, actor: NavActor): Promise<NavItem> {
    const changedFields = (Object.keys(dto) as Array<keyof UpdateNavItemDto>).filter(
      (field) => dto[field] !== undefined,
    );
    if (changedFields.length === 0) throw new BadRequestException(NAV_MESSAGES.emptyUpdate);

    const { saved, labelChanged } = await this.run(
      () =>
      this.dataSource.transaction(async (manager) => {
        await this.lockTree(manager);
        const repo = manager.getRepository(NavItem);
        const all = await repo.find();
        const row = all.find((item) => item.id === id);
        if (!row) throw new NotFoundException(NAV_MESSAGES.notFound);

        if (dto.key !== undefined && all.some((item) => item.id !== id && item.key === dto.key)) {
          throw new ConflictException(NAV_MESSAGES.keyTaken);
        }
        if (dto.parentId !== undefined) {
          if (dto.parentId !== null && !all.some((item) => item.id === dto.parentId)) {
            throw new BadRequestException(NAV_MESSAGES.parentNotFound);
          }
        }

        const previousLabel = row.label;
        if (dto.key !== undefined) row.key = dto.key;
        if (dto.label !== undefined) row.label = dto.label;
        if (dto.href !== undefined) row.href = dto.href;
        if (dto.parentId !== undefined) row.parentId = dto.parentId;
        if (dto.sortOrder !== undefined) row.sortOrder = dto.sortOrder;
        if (dto.visible !== undefined) row.visible = dto.visible;
        if (dto.openInNewTab !== undefined) row.openInNewTab = dto.openInNewTab;
        this.assertValidTree(all);

        const result = await repo.save(row);
        await this.audit.record(
          {
            actorUserId: actor.id,
            actorRole: actor.role,
            action: "NAV_ITEM_UPDATED",
            entityType: "NavItem",
            entityId: result.id,
            metadata: { fields: changedFields },
          },
          manager,
        );
        return { saved: result, labelChanged: result.label !== previousLabel };
      }),
      { foreignKey: { status: "badRequest", message: NAV_MESSAGES.parentNotFound } },
    );
    await this.invalidate();
    if (labelChanged) await this.translations.enqueueStaleDeeplRefresh("nav_item", saved.id);
    return saved;
  }

  async remove(id: string, actor: NavActor): Promise<{ ok: true }> {
    await this.run(
      () =>
      this.dataSource.transaction(async (manager) => {
        await this.lockTree(manager);
        const repo = manager.getRepository(NavItem);
        const row = await repo.findOneBy({ id });
        if (!row) throw new NotFoundException(NAV_MESSAGES.notFound);
        if ((await repo.count({ where: { parentId: id } })) > 0) {
          throw new ConflictException(NAV_MESSAGES.hasChildren);
        }
        await repo.remove(row);
        await this.audit.record(
          {
            actorUserId: actor.id,
            actorRole: actor.role,
            action: "NAV_ITEM_DELETED",
            entityType: "NavItem",
            entityId: id,
            metadata: { key: row.key, label: row.label },
          },
          manager,
        );
      }),
      { foreignKey: { status: "conflict", message: NAV_MESSAGES.hasChildren } },
    );
    await this.translations.deleteForEntity("nav_item", id);
    await this.invalidate();
    return { ok: true };
  }

  /** Moves / reorders several items at once; the whole batch is validated as one tree. */
  async reorder(dto: ReorderNavDto, actor: NavActor): Promise<{ ok: true; updated: number }> {
    const updated = await this.run(
      () =>
      this.dataSource.transaction(async (manager) => {
        await this.lockTree(manager);
        const repo = manager.getRepository(NavItem);
        const all = await repo.find();
        const byId = new Map(all.map((row) => [row.id, row]));

        if (dto.items.some((item) => !byId.has(item.id))) {
          throw new BadRequestException(NAV_MESSAGES.unknownItems);
        }
        const changed: NavItem[] = [];
        for (const item of dto.items) {
          const parentId = item.parentId ?? null;
          if (parentId && !byId.has(parentId)) {
            throw new BadRequestException(NAV_MESSAGES.parentNotFound);
          }
          const row = byId.get(item.id) as NavItem;
          if (row.parentId !== parentId || row.sortOrder !== item.sortOrder) {
            row.parentId = parentId;
            row.sortOrder = item.sortOrder;
            changed.push(row);
          }
        }
        this.assertValidTree(all);

        if (changed.length > 0) await repo.save(changed);
        await this.audit.record(
          {
            actorUserId: actor.id,
            actorRole: actor.role,
            action: "NAV_ITEM_REORDERED",
            entityType: "NavItem",
            entityId: null,
            metadata: { count: dto.items.length, changed: changed.length },
          },
          manager,
        );
        return changed.length;
      }),
      { foreignKey: { status: "badRequest", message: NAV_MESSAGES.parentNotFound } },
    );
    await this.invalidate();
    return { ok: true, updated };
  }

  // ---------------------------------------------------------------------- helpers

  /** Rejects cycles and menus deeper than the header supports (validates the whole tree). */
  private assertValidTree(rows: ReadonlyArray<Pick<NavItem, "id" | "parentId">>): void {
    for (const row of rows) {
      if (wouldCreateCycle(rows, row.id, row.parentId)) throw new BadRequestException(NAV_MESSAGES.cycle);
    }
    if (maxDepth(rows) > NAV_MAX_DEPTH) throw new BadRequestException(NAV_MESSAGES.tooDeep);
  }

  /** Serialises nav writes; every create/update/delete/reorder takes this lock first. */
  private async lockTree(manager: { query: (sql: string) => Promise<unknown> }): Promise<void> {
    await manager.query(`SELECT pg_advisory_xact_lock(hashtext('nav_item'))`);
  }

  /** Maps database constraint violations raced past the pre-checks to clean API errors. */
  private async run<T>(
    work: () => Promise<T>,
    options?: { foreignKey?: { status: "badRequest" | "conflict"; message: string } },
  ): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException(NAV_MESSAGES.keyTaken);
      if (isForeignKeyViolation(error) && options?.foreignKey) {
        if (options.foreignKey.status === "badRequest") {
          throw new BadRequestException(options.foreignKey.message);
        }
        throw new ConflictException(options.foreignKey.message);
      }
      throw error;
    }
  }

  /** Called AFTER the transaction commits, a rolled-back write must not drop a valid cache. */
  private async invalidate(): Promise<void> {
    await cacheDel(this.redis, this.logger, PUBLIC_NAV_CACHE_KEY);
  }
}
