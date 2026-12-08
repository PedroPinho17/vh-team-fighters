import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { FaqItem } from "@vh/database";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { nextSortOrder } from "../common/next-sort-order";
import { stripUndefined } from "../common/strip-undefined";
import { SiteContentService } from "../site-content/site-content.service";
import { UpsertFaqDto } from "./faq.dto";

@Injectable()
export class FaqService {
  constructor(
    @InjectRepository(FaqItem)
    private readonly faq: Repository<FaqItem>,
    @Inject(SiteContentService) private readonly siteContent: SiteContentService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
  ) {}

  listAdmin() {
    return this.faq.find({ order: { order: "ASC", question: "ASC" } });
  }

  async getAdmin(id: string) {
    const item = await this.faq.findOneBy({ id });
    if (!item) throw new NotFoundException("Pergunta não encontrada");
    return item;
  }

  async create(dto: UpsertFaqDto) {
    const order = dto.order ?? (await nextSortOrder(this.faq, "order"));
    const saved = await this.faq.save(this.faq.create({ ...dto, order }));
    await this.siteContent.invalidatePublic();
    return saved;
  }

  async update(id: string, dto: UpsertFaqDto) {
    const existing = await this.faq.findOneBy({ id });
    if (!existing) throw new NotFoundException("Pergunta não encontrada");
    const saved = await this.faq.save(Object.assign(existing, stripUndefined(dto)));
    await this.siteContent.invalidatePublic();
    await this.translations.enqueueStaleDeeplRefresh("faq_item", saved.id);
    return saved;
  }

  async remove(id: string) {
    const existing = await this.faq.findOneBy({ id });
    if (!existing) throw new NotFoundException("Pergunta não encontrada");
    await this.faq.remove(existing);
    await this.translations.deleteForEntity("faq_item", id);
    await this.siteContent.invalidatePublic();
    return { ok: true };
  }
}
