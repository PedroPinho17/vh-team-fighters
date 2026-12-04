import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { HistoryMilestone, PageContent, SiteSettings } from "@vh/database";
import { RedisService } from "../redis/redis.service";
import { stripUndefined } from "../common/strip-undefined";
import { PUBLIC_HISTORY_CACHE_KEY } from "../common/cache-keys";
import {
  ReorderHistoryDto,
  UpdateHistoryMetaDto,
  UpsertHistoryMilestoneDto,
} from "./history.dto";

const PAGE_KEY = "historia";

export type PublicHistoryPayload = {
  page: PageContent | null;
  foundedYear: number | null;
  founderName: string | null;
  milestones: HistoryMilestone[];
};

@Injectable()
export class HistoryService {
  constructor(
    @InjectRepository(HistoryMilestone)
    private readonly milestones: Repository<HistoryMilestone>,
    @InjectRepository(PageContent)
    private readonly pages: Repository<PageContent>,
    @InjectRepository(SiteSettings)
    private readonly settings: Repository<SiteSettings>,
    private readonly redis: RedisService,
  ) {}

  async invalidatePublicCache() {
    await this.redis.del(PUBLIC_HISTORY_CACHE_KEY);
  }

  async getPublic(): Promise<PublicHistoryPayload> {
    const cached = await this.redis.getJson<PublicHistoryPayload>(PUBLIC_HISTORY_CACHE_KEY);
    if (cached) return cached;

    const [page, settings, milestones] = await Promise.all([
      this.pages.findOneBy({ key: PAGE_KEY }),
      this.settings.find({ order: { createdAt: "ASC" }, take: 1 }),
      this.milestones.find({ order: { sortOrder: "ASC", year: "ASC" } }),
    ]);

    const payload: PublicHistoryPayload = {
      page: page ?? null,
      foundedYear: settings[0]?.historyFoundedYear ?? null,
      founderName: settings[0]?.historyFounderName ?? null,
      milestones,
    };
    await this.redis.setJson(PUBLIC_HISTORY_CACHE_KEY, payload, 120);
    return payload;
  }

  async getAdmin() {
    const [page, settings, milestones] = await Promise.all([
      this.pages.findOneBy({ key: PAGE_KEY }),
      this.settings.find({ order: { createdAt: "ASC" }, take: 1 }),
      this.milestones.find({ order: { sortOrder: "ASC", year: "ASC" } }),
    ]);
    return {
      page: page ?? null,
      foundedYear: settings[0]?.historyFoundedYear ?? null,
      founderName: settings[0]?.historyFounderName ?? null,
      milestones,
    };
  }

  async updateMeta(dto: UpdateHistoryMetaDto) {
    let page = await this.pages.findOneBy({ key: PAGE_KEY });
    if (!page) {
      page = this.pages.create({
        key: PAGE_KEY,
        title: dto.title?.trim() || "História",
        intro: dto.intro ?? null,
        bodyMarkdown: dto.bodyMarkdown ?? null,
        seoTitle: dto.seoTitle ?? null,
        seoDescription: dto.seoDescription ?? null,
      });
    } else {
      Object.assign(
        page,
        stripUndefined({
          title: dto.title?.trim() || page.title,
          intro: dto.intro,
          bodyMarkdown: dto.bodyMarkdown,
          seoTitle: dto.seoTitle,
          seoDescription: dto.seoDescription,
        }),
      );
    }
    await this.pages.save(page);

    const settingsRows = await this.settings.find({ order: { createdAt: "ASC" }, take: 1 });
    if (settingsRows[0]) {
      Object.assign(
        settingsRows[0],
        stripUndefined({
          historyFoundedYear: dto.foundedYear,
          historyFounderName: dto.founderName,
        }),
      );
      await this.settings.save(settingsRows[0]);
    }

    await this.invalidatePublicCache();
    return this.getAdmin();
  }

  async createMilestone(dto: UpsertHistoryMilestoneDto) {
    const max = await this.milestones
      .createQueryBuilder("m")
      .select("MAX(m.sortOrder)", "max")
      .getRawOne<{ max: string | null }>();
    const sortOrder = dto.sortOrder ?? (Number(max?.max ?? -1) + 1);
    const saved = await this.milestones.save(
      this.milestones.create({ ...stripUndefined(dto), sortOrder }),
    );
    await this.invalidatePublicCache();
    return saved;
  }

  async updateMilestone(id: string, dto: UpsertHistoryMilestoneDto) {
    const existing = await this.milestones.findOneBy({ id });
    if (!existing) throw new NotFoundException("Marco histórico não encontrado");
    const saved = await this.milestones.save(Object.assign(existing, stripUndefined(dto)));
    await this.invalidatePublicCache();
    return saved;
  }

  async removeMilestone(id: string) {
    const existing = await this.milestones.findOneBy({ id });
    if (!existing) throw new NotFoundException("Marco histórico não encontrado");
    await this.milestones.remove(existing);
    await this.invalidatePublicCache();
    return { ok: true };
  }

  async reorder(dto: ReorderHistoryDto) {
    const ids = dto.items.map((i) => i.id);
    const rows = await this.milestones.findBy({ id: In(ids) });
    if (rows.length !== ids.length) {
      throw new NotFoundException("Um ou mais marcos não foram encontrados");
    }
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const item of dto.items) {
      const row = byId.get(item.id)!;
      row.sortOrder = item.sortOrder;
    }
    await this.milestones.save([...byId.values()]);
    await this.invalidatePublicCache();
    return this.milestones.find({ order: { sortOrder: "ASC", year: "ASC" } });
  }
}
